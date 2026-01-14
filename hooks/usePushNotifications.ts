import { useState, useEffect, useRef, useCallback } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

const PUSH_TOKEN_KEY = '@gdg_push_token';
const DEVICE_ID_KEY = '@gdg_device_id';

function generateDeviceId(): string {
  return `${Platform.OS}-${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
}

async function getOrCreateDeviceId(): Promise<string> {
  let deviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = generateDeviceId();
    await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  return deviceId;
}

async function savePushTokenToSupabase(userId: string, token: string, deviceId: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('devices').upsert({ user_id: userId, expo_push_token: token, device_id: deviceId, platform: Platform.OS, is_active: true, updated_at: new Date().toISOString() }, { onConflict: 'expo_push_token' });
    if (error) return false;
    await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
    return true;
  } catch { return false; }
}

async function deactivateDeviceToken(token: string): Promise<void> {
  try { await supabase.from('devices').update({ is_active: false, updated_at: new Date().toISOString() }).eq('expo_push_token', token); } catch {}
}

export type NotificationData = { eventCode?: string; type?: 'response' | 'invitation' | 'reminder'; [key: string]: unknown; };
type PermissionStatus = 'granted' | 'denied' | 'undetermined';
type UsePushNotificationsOptions = { userId: string | null; onNotificationReceived?: (notification: unknown) => void; onNotificationResponse?: (response: unknown) => void; };

export function usePushNotifications({ userId, onNotificationReceived, onNotificationResponse }: UsePushNotificationsOptions) {
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const notificationListener = useRef<{ remove: () => void } | null>(null);
  const responseListener = useRef<{ remove: () => void } | null>(null);
  const notificationsModule = useRef<typeof import('expo-notifications') | null>(null);

  const loadNotificationsModule = useCallback(async () => {
    if (Platform.OS === 'web') return null;
    if (notificationsModule.current) return notificationsModule.current;
    try {
      const module = await import('expo-notifications');
      notificationsModule.current = module;
      module.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: true }) });
      return module;
    } catch { return null; }
  }, []);

  const registerForPushNotificationsAsync = useCallback(async (): Promise<string | null> => {
    if (Platform.OS === 'web') return null;
    try {
      const Notifications = await loadNotificationsModule();
      if (!Notifications) return null;
      let Device: typeof import('expo-device') | null = null;
      try { Device = await import('expo-device'); } catch { return null; }
      if (!Device.isDevice) return null;
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') return null;
      const tokenData = await Notifications.getExpoPushTokenAsync({ projectId: process.env.EXPO_PUBLIC_PROJECT_ID });
      return tokenData.data;
    } catch {
      // Silently ignore push token errors - Firebase not configured
      return null;
    }
  }, [loadNotificationsModule]);

  const registerPushToken = useCallback(async () => {
    if (!userId || isRegistering || Platform.OS === 'web') return;
    setIsRegistering(true);
    try {
      const cachedToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
      const newToken = await registerForPushNotificationsAsync();
      if (newToken) {
        const deviceId = await getOrCreateDeviceId();
        if (newToken !== cachedToken && cachedToken) await deactivateDeviceToken(cachedToken);
        const saved = await savePushTokenToSupabase(userId, newToken, deviceId);
        if (saved) setExpoPushToken(newToken);
      } else if (cachedToken) setExpoPushToken(cachedToken);
    } catch {} finally { setIsRegistering(false); }
  }, [userId, isRegistering, registerForPushNotificationsAsync]);

  const checkPermissions = useCallback(async () => {
    if (Platform.OS === 'web') { setPermissionStatus('undetermined'); return; }
    try {
      const Notifications = await loadNotificationsModule();
      if (!Notifications) { setPermissionStatus('undetermined'); return; }
      const { status } = await Notifications.getPermissionsAsync();
      setPermissionStatus(status as PermissionStatus);
    } catch { setPermissionStatus('undetermined'); }
  }, [loadNotificationsModule]);

  const requestPermissions = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') return false;
    try {
      const Notifications = await loadNotificationsModule();
      if (!Notifications) return false;
      const { status } = await Notifications.requestPermissionsAsync();
      setPermissionStatus(status as PermissionStatus);
      if (status === 'granted' && userId) await registerPushToken();
      return status === 'granted';
    } catch { return false; }
  }, [userId, registerPushToken, loadNotificationsModule]);

  useEffect(() => { checkPermissions(); }, [checkPermissions]);
  useEffect(() => { if (userId && permissionStatus === 'granted') registerPushToken(); }, [userId, permissionStatus, registerPushToken]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let mounted = true;
    const setupListeners = async () => {
      try {
        const Notifications = await loadNotificationsModule();
        if (!Notifications || !mounted) return;
        notificationListener.current = Notifications.addNotificationReceivedListener((notification) => { onNotificationReceived?.(notification); });
        responseListener.current = Notifications.addNotificationResponseReceivedListener((response) => { onNotificationResponse?.(response); });
      } catch {}
    };
    setupListeners();
    return () => { mounted = false; notificationListener.current?.remove(); responseListener.current?.remove(); };
  }, [onNotificationReceived, onNotificationResponse, loadNotificationsModule]);

  const unregisterPushToken = useCallback(async () => {
    if (expoPushToken) { await deactivateDeviceToken(expoPushToken); await AsyncStorage.removeItem(PUSH_TOKEN_KEY); setExpoPushToken(null); }
  }, [expoPushToken]);

  return { expoPushToken, permissionStatus, isRegistering, requestPermissions, registerPushToken, unregisterPushToken };
}
