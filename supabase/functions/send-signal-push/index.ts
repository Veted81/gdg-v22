import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface SignalPayload {
  type: "INSERT";
  table: "signals";
  schema: "public";
  record: {
    id: string;
    event_id: string;
    sender_id: string;
    recipient_ids: string[];
    type: string;
    status: string;
    created_at: string;
  };
}

interface DirectPayload {
  signal_id: string;
}

type RequestPayload = SignalPayload | DirectPayload;

function isWebhookPayload(payload: RequestPayload): payload is SignalPayload {
  return "type" in payload && payload.type === "INSERT";
}

async function sendExpoPushNotifications(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, unknown>
): Promise<{ success: boolean; results?: unknown[]; error?: string }> {
  const EXPO_ACCESS_TOKEN = Deno.env.get("EXPO_ACCESS_TOKEN");

  if (!EXPO_ACCESS_TOKEN) {
    console.error("EXPO_ACCESS_TOKEN not configured");
    return { success: false, error: "EXPO_ACCESS_TOKEN not configured" };
  }

  const messages = tokens.map((token) => ({
    to: token,
    title,
    body,
    data,
    sound: "default",
    priority: "high",
  }));

  try {
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${EXPO_ACCESS_TOKEN}`,
        Accept: "application/json",
      },
      body: JSON.stringify(messages),
    });

    const result = await response.json();
    console.log("Expo push response:", JSON.stringify(result));

    return { success: true, results: result.data };
  } catch (error) {
    console.error("Error sending push notifications:", error);
    return { success: false, error: String(error) };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const payload: RequestPayload = await req.json();
    console.log("Received payload:", JSON.stringify(payload));

    let signalId: string;
    let signalRecord: {
      id: string;
      event_id: string;
      sender_id: string;
      recipient_ids: string[];
      type: string;
    };

    if (isWebhookPayload(payload)) {
      signalId = payload.record.id;
      signalRecord = payload.record;
    } else {
      signalId = payload.signal_id;
      const { data: signal, error: signalError } = await supabase
        .from("signals")
        .select("*")
        .eq("id", signalId)
        .single();

      if (signalError || !signal) {
        throw new Error(`Signal not found: ${signalId}`);
      }
      signalRecord = signal;
    }

    await supabase
      .from("signals")
      .update({ status: "processing" })
      .eq("id", signalId);

    const { data: event, error: eventError } = await supabase
      .from("events")
      .select("title, event_date, event_time, link_code")
      .eq("id", signalRecord.event_id)
      .single();

    if (eventError || !event) {
      throw new Error(`Event not found: ${signalRecord.event_id}`);
    }

    const { data: senderProfile } = await supabase
      .from("profiles")
      .select("username, display_name")
      .eq("id", signalRecord.sender_id)
      .single();

    const senderName = senderProfile?.username
      ? `@${senderProfile.username}`
      : senderProfile?.display_name || "Someone";

    const { data: devices, error: devicesError } = await supabase
      .from("devices")
      .select("expo_push_token")
      .in("user_id", signalRecord.recipient_ids)
      .eq("is_active", true);

    if (devicesError) {
      console.error("Error fetching devices:", devicesError);
      throw new Error("Failed to fetch recipient devices");
    }

    const tokens = devices
      ?.map((d) => d.expo_push_token)
      .filter((t): t is string => !!t) || [];

    console.log(`Found ${tokens.length} tokens for ${signalRecord.recipient_ids.length} recipients`);

    if (tokens.length === 0) {
      await supabase
        .from("signals")
        .update({ status: "sent" })
        .eq("id", signalId);

      return new Response(
        JSON.stringify({
          success: true,
          message: "No active devices found for recipients",
          tokens_count: 0,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const title = `New signal from ${senderName}`;
    const body = `${event.title} - ${event.event_date}`;
    const data = {
      eventCode: event.link_code,
      eventId: signalRecord.event_id,
      type: signalRecord.type,
    };

    const pushResult = await sendExpoPushNotifications(tokens, title, body, data);

    await supabase
      .from("signals")
      .update({ status: pushResult.success ? "sent" : "failed" })
      .eq("id", signalId);

    return new Response(
      JSON.stringify({
        success: pushResult.success,
        message: pushResult.success
          ? `Push notifications sent to ${tokens.length} devices`
          : pushResult.error,
        tokens_count: tokens.length,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error processing signal:", error);

    return new Response(
      JSON.stringify({
        success: false,
        error: String(error),
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
