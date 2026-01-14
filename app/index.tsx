import { View, Text, Pressable, ActivityIndicator, StyleSheet, Alert, Modal, ScrollView } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSound } from '@/contexts/SoundContext';
import { router, useLocalSearchParams, useRootNavigationState } from 'expo-router';
import { useTheme } from "@/contexts/ThemeContext";
import { TrafficLightLogo } from '@/components/TrafficLightLogo';
import { supabase } from '@/lib/supabase';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { incrementBadge, clearBadge, vibratePhone, sendLocalNotification } from '@/lib/notifications';

type QuickMessage = {
  id: string;
  event_id: string;
  sender_id: string;
  message_type: string;
  message_emoji: string;
  message_text: string;
  sender_name?: string;
  event_title?: string;
};

export default function HomeScreen() {
  const { user, profile, loading, needsUsername } = useAuth();
  const { t, getSlogan } = useLanguage();
  const { colors } = useTheme();
  const { playSound } = useSound();
  const [pendingCount, setPendingCount] = useState(0);
  const [greenCount, setGreenCount] = useState(0);
  const [yellowCount, setYellowCount] = useState(0);
  const [redCount, setRedCount] = useState(0);
  const [messageCount, setMessageCount] = useState(0);
  const [quickMessageCount, setQuickMessageCount] = useState(0);
  
  // CORREÇÃO CALENDÁRIO: Separar contagens
  const [guestTodayCount, setGuestTodayCount] = useState(0); // Eventos como CONVIDADO → PISCA
  const [hostTodayCount, setHostTodayCount] = useState(0);   // Eventos como HOST → ACESO FIXO
  const [totalTodayCount, setTotalTodayCount] = useState(0); // Total para o badge
  
  const [antennaOn, setAntennaOn] = useState(false); // Antena acesa (tem evento criado OU aceitei convite)
  const [myEventsCount, setMyEventsCount] = useState(0);
  const [showQuickMessages, setShowQuickMessages] = useState(false);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [activeEventTitle, setActiveEventTitle] = useState<string>('');
  const [receivedQuickMessages, setReceivedQuickMessages] = useState<QuickMessage[]>([]);
  const [showContactSelector, setShowContactSelector] = useState(false);
  const [pendingCallMessage, setPendingCallMessage] = useState<{type: string, emoji: string, text: string} | null>(null);
  const [myContacts, setMyContacts] = useState<{id: string, name: string, username?: string}[]>([]);
  const [callAckVisible, setCallAckVisible] = useState(false); // 👍 ao lado da caixa de correio
  const [showGreenThumb, setShowGreenThumb] = useState(false); // 👍 fora da luz verde (resposta recebida)
  
  // Convites médicos pendentes (para mostrar cruz no semáforo)
  const [medicalPending, setMedicalPending] = useState<{count: number, context: string | null}>({count: 0, context: null});
  
  const [hostGreenNotif, setHostGreenNotif] = useState<{emoji: string, eventId: string, type: string, count?: number, notifIds?: {id: string, eventId: string}[]} | null>(null);
  const [hostYellowNotif, setHostYellowNotif] = useState<{emoji: string, eventId: string, count?: number} | null>(null);
  const [hostRedNotif, setHostRedNotif] = useState<{emoji: string, eventId: string} | null>(null);
  const [cancelledForMeCount, setCancelledForMeCount] = useState(0);
  const [ackCount, setAckCount] = useState(0); // ACKs recebidos (alguém viu minha mensagem)
  
  // Ref para evitar múltiplos sons
  const lastSoundTime = useRef<number>(0);
  
  // Verificar se navegação está pronta
  const rootNavigationState = useRootNavigationState();
  const navigationReady = rootNavigationState?.key != null;
  
  useEffect(() => {
    if (!navigationReady) return; // Aguardar navegação estar pronta
    
    if (!loading && !user) {
      router.replace('/login');
    }
    if (!loading && user && !profile) {
      console.log('⚠️ Usuário sem perfil, fazendo logout...');
      supabase.auth.signOut();
    }
  }, [user, profile, loading, navigationReady]);

  // REALTIME: Escutar quick_messages - Som toca APENAS no RECEPTOR
  useEffect(() => {
    if (!user) return;

    console.log('📡 Iniciando listener quick_messages para:', user.id);

    const channel = supabase
      .channel('quick-messages-receiver-' + user.id)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'quick_messages',
        },
        async (payload) => {
          console.log('📩 Quick message INSERT detectado:', payload.new);
          const msg = payload.new as any;
          
          // Converter para string para garantir comparação correta
          const myId = String(user.id);
          const recipientId = String(msg.recipient_id);
          const senderId = String(msg.sender_id);
          
          console.log('📩 Comparando - myId:', myId, 'recipientId:', recipientId, 'senderId:', senderId);
          
          // VERIFICAÇÃO 1: Só processar se EU sou o RECEPTOR
          if (recipientId !== myId) {
            console.log('📩 Ignorando - não sou o receptor');
            return;
          }
          
          // VERIFICAÇÃO 2: Nunca tocar som se EU sou o remetente
          if (senderId === myId) {
            console.log('📩 Ignorando - sou o remetente');
            return;
          }
          
          console.log('📩 Processando mensagem para mim!');
          
          // Evitar múltiplos sons em sequência rápida
          const now = Date.now();
          if (now - lastSoundTime.current < 1000) {
            return;
          }
          lastSoundTime.current = now;
          
          // Se é um ACK (host clicou OK), TOCAR SOM no receptor (guest)
          if (msg.message_type === 'ack_quick' || msg.message_type === 'ack_decline' || msg.message_type === 'ack_response') {
            console.log('🔔 [ACK] Recebi OK! Tocando ding no receptor');
            playSound('chime'); // DING no guest que recebe o ACK
            
            setAckCount(prev => prev + 1);
            
            // Se for ACK de mensagem de ligação, mostrar 👍
            if (msg.message_text?.includes('📞') || msg.message_text?.includes('📱') || 
                msg.original_type === 'call_me' || msg.original_type === 'can_i_call') {
              setCallAckVisible(true);
              // Esconder após 5 segundos
              setTimeout(() => setCallAckVisible(false), 5000);
            }
            
            // Mostrar 👍 visual
            setShowGreenThumb(true);
            setTimeout(() => setShowGreenThumb(false), 5000);
            
            // Marcar como lido automaticamente após 3 segundos
            setTimeout(async () => {
              await supabase
                .from('quick_messages')
                .update({ read: true })
                .eq('id', msg.id);
            }, 3000);
            return;
          }
          
          // Não tocar som para replies de chat (só para mensagens iniciais)
          // Isso mantém o chat silencioso durante conversa
          if (msg.message_type === 'reply' || msg.message_type === 'decline_chat') {
            console.log('🔔 [QM] Reply/decline recebido - som silenciado');
            // Ainda incrementa badge mas sem som
            incrementBadge();
            
            // Buscar detalhes para notificação
            const { data: sender } = await supabase
              .from('profiles')
              .select('username, display_name')
              .eq('id', msg.sender_id)
              .single();
            
            const newMsg: QuickMessage = {
              id: msg.id,
              event_id: msg.event_id,
              sender_id: msg.sender_id,
              message_type: msg.message_type,
              message_emoji: msg.message_emoji,
              message_text: msg.message_text,
              sender_name: sender?.display_name || sender?.username || 'Alguém',
              event_title: 'Chat',
            };
            
            setReceivedQuickMessages(prev => [newMsg, ...prev]);
            setQuickMessageCount(prev => prev + 1);
            return;
          }
          
          console.log('🔔 [QM] Nova mensagem recebida! Som tocando...');
          playSound('chime');
          
          // Vibrar e incrementar badge
          vibratePhone();
          incrementBadge();
          
          // Buscar detalhes
          const { data: sender } = await supabase
            .from('profiles')
            .select('username, display_name')
            .eq('id', msg.sender_id)
            .single();
          
          const { data: event } = await supabase
            .from('events')
            .select('title, emoji_type')
            .eq('id', msg.event_id)
            .single();
          
          const newMsg: QuickMessage = {
            id: msg.id,
            event_id: msg.event_id,
            sender_id: msg.sender_id,
            message_type: msg.message_type,
            message_emoji: msg.message_emoji,
            message_text: msg.message_text,
            sender_name: sender?.display_name || sender?.username || 'Alguém',
            event_title: event ? `${event.emoji_type} ${event.title}` : 'Evento',
          };
          
          setReceivedQuickMessages(prev => [newMsg, ...prev]);
          setQuickMessageCount(prev => prev + 1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, playSound]);

  // REALTIME: Escutar novas responses (convites) - Som toca APENAS no RECEPTOR
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  
  useEffect(() => {
    if (!user) return;

    console.log('📡 Iniciando listener de convites para:', user.id);

    const channel = supabase
      .channel('responses-receiver-' + user.id + '-' + Date.now())
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'responses',
          filter: `user_id=eq.${user.id}`,
        },
        async (payload) => {
          const response = payload.new as any;
          
          console.log('📩 INSERT response para MIM:', { 
            user_id: response.user_id, 
            signal: response.signal
          });
          
          // Se é convite pendente para MIM
          if (response.signal === 'pending') {
            console.log('🔔 Novo convite! Atualizando badge...');
            // DING + Vibrar para novo convite
            playSound('chime');
            vibratePhone();
            incrementBadge();
            
            // Enviar notificação local
            sendLocalNotification(
              '🟡 Novo Convite!',
              'Alguém te convidou para um evento',
              'new-event'
            );
            
            // ATUALIZAR BADGE DIRETAMENTE (sem depender de useEffect)
            const today = new Date().toISOString().split('T')[0];
            const { data: pendingInvites } = await supabase
              .from('responses')
              .select('id, event_id')
              .eq('user_id', user.id)
              .eq('signal', 'pending');
            
            console.log('🟡 LISTENER - Pending invites:', pendingInvites?.length || 0);
            
            if (pendingInvites && pendingInvites.length > 0) {
              const eventIds = pendingInvites.map(r => r.event_id);
              const { data: validEvents } = await supabase
                .from('events')
                .select('id')
                .in('id', eventIds)
                .gte('event_date', today)
                .or('cancelled.eq.false,cancelled.is.null');
              
              console.log('🟡 LISTENER - Valid events:', validEvents?.length || 0);
              setPendingCount(validEvents?.length || 0);
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'responses',
        },
        async (payload) => {
          const response = payload.new as any;
          const oldResponse = payload.old as any;
          
          // IMPORTANTE: Ignorar se EU sou quem respondeu (sou o convidado)
          if (response.user_id === user.id) {
            console.log('📩 Ignorando - sou eu quem respondeu');
            return;
          }
          
          // IMPORTANTE: Se old não tem signal ou signal não mudou, ignorar
          // Isso acontece quando apenas 'read' ou 'updated_at' muda (ex: cancelar evento)
          if (!oldResponse?.signal || oldResponse.signal === response.signal) {
            console.log('📩 Ignorando - signal não mudou ou old não disponível');
            return;
          }
          
          // Se alguém respondeu GREEN a um dos MEUS eventos, mostrar 👍
          if (response.signal === 'green') {
            // Verificar se o evento é meu (sou o HOST) e NÃO está cancelado
            const { data: event } = await supabase
              .from('events')
              .select('created_by, cancelled')
              .eq('id', response.event_id)
              .single();
            
            // Ignorar se evento foi cancelado
            if (event?.cancelled) {
              console.log('📩 Ignorando - evento cancelado');
              return;
            }
            
            if (event && event.created_by === user.id) {
              console.log('🎉 Alguém aceitou meu convite! Vibrando no HOST');
              vibratePhone(); // VIBRAÇÃO no host (não ding)
              setShowGreenThumb(true);
              // Esconder após 10 segundos
              setTimeout(() => setShowGreenThumb(false), 10000);
              // Recarregar dados
              loadAllData();
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, loadAllData, playSound]);

  // Carregar evento ativo (para enviar mensagens rápidas)
  const loadActiveEvent = useCallback(async () => {
    if (!user) return;
    
    const today = new Date().toISOString().split('T')[0];
    
    // Primeiro: eventos onde sou HOST hoje
    const { data: myHostEvents } = await supabase
      .from('events')
      .select('id, title, emoji_type')
      .eq('created_by', user.id)
      .eq('event_date', today)
      .or('cancelled.eq.false,cancelled.is.null')
      .limit(1);
    
    if (myHostEvents && myHostEvents.length > 0) {
      setActiveEventId(myHostEvents[0].id);
      setActiveEventTitle(`${myHostEvents[0].emoji_type} ${myHostEvents[0].title}`);
      return;
    }
    
    // Segundo: eventos onde sou CONVIDADO e aceitei hoje
    const { data: myResponses } = await supabase
      .from('responses')
      .select('event_id, events!inner(id, title, emoji_type, event_date, cancelled)')
      .eq('user_id', user.id)
      .eq('signal', 'green');
    
    if (myResponses && myResponses.length > 0) {
      const todayEvent = myResponses.find((r: any) => 
        r.events?.event_date === today && !r.events?.cancelled
      );
      if (todayEvent) {
        const evt = (todayEvent as any).events;
        setActiveEventId(evt.id);
        setActiveEventTitle(`${evt.emoji_type} ${evt.title}`);
        return;
      }
    }
    
    setActiveEventId(null);
    setActiveEventTitle('');
  }, [user]);

  useEffect(() => {
    loadActiveEvent();
  }, [loadActiveEvent]);

  // Carregar quick messages não lidas
  useEffect(() => {
    if (!user) return;
    
    const loadUnreadQuickMessages = async () => {
      try {
        // Mensagens normais (não ACKs)
        const { data: messages, error } = await supabase
          .from('quick_messages')
          .select('id, event_id, sender_id, message_type, message_emoji, message_text')
          .eq('recipient_id', user.id)
          .eq('read', false)
          .not('message_type', 'like', 'ack_%')
          .order('created_at', { ascending: false });
        
        if (messages && messages.length > 0) {
          const enriched = await Promise.all(messages.map(async (msg) => {
            const { data: sender } = await supabase
              .from('profiles')
              .select('username, display_name')
              .eq('id', msg.sender_id)
              .single();
            
            const { data: event } = await supabase
              .from('events')
              .select('title, emoji_type')
              .eq('id', msg.event_id)
              .single();
            
            return {
              ...msg,
              sender_name: sender?.display_name || sender?.username || 'Alguém',
              event_title: event ? `${event.emoji_type} ${event.title}` : 'Evento',
            };
          }));
          
          setReceivedQuickMessages(enriched);
          setQuickMessageCount(enriched.length);
        } else {
          setReceivedQuickMessages([]);
          setQuickMessageCount(0);
        }
        
        // Contar ACKs não lidos separadamente
        const { data: acks } = await supabase
          .from('quick_messages')
          .select('id')
          .eq('recipient_id', user.id)
          .eq('read', false)
          .like('message_type', 'ack_%');
        
        setAckCount(acks?.length || 0);
        
      } catch (err) {
        console.error('Erro ao carregar quick messages:', err);
      }
    };
    
    loadUnreadQuickMessages();
    
    const interval = setInterval(loadUnreadQuickMessages, 15000);
    return () => clearInterval(interval);
  }, [user]);

  // Carregar dados principais
  const loadAllData = useCallback(async () => {
    if (!user) return;
    
    try {
      const today = new Date().toISOString().split('T')[0];
      
      // =============================================
      // 1. CONVITES PENDENTES (Badge amarelo do semáforo)
      // =============================================
      const { data: pendingInvites, error: pendingError } = await supabase
        .from('responses')
        .select('id, event_id')
        .eq('user_id', user.id)
        .eq('signal', 'pending');
      
      console.log('🟡 BADGE DEBUG - User:', user.id);
      console.log('🟡 BADGE DEBUG - Pending invites:', pendingInvites?.length || 0, pendingError);
      
      if (pendingInvites && pendingInvites.length > 0) {
        const eventIds = pendingInvites.map(r => r.event_id);
        const { data: validEvents } = await supabase
          .from('events')
          .select('id, cancelled, medical_context')
          .in('id', eventIds)
          .gte('event_date', today);
        
        // Filtrar apenas eventos não cancelados
        const validNonCancelled = (validEvents || []).filter(e => !e.cancelled);
        
        console.log('🟡 BADGE DEBUG - Valid events:', validNonCancelled.length);
        
        // Separar convites médicos
        const medicalEvents = validNonCancelled.filter(e => e.medical_context);
        const nonMedicalEvents = validNonCancelled.filter(e => !e.medical_context);
        
        // Se tem convite médico, usar contagem médica
        if (medicalEvents.length > 0) {
          // Pegar o contexto mais urgente (emergency > appointment > visit)
          const urgencyOrder = ['emergency', 'appointment', 'visit'];
          const mostUrgent = medicalEvents.sort((a, b) => 
            urgencyOrder.indexOf(a.medical_context) - urgencyOrder.indexOf(b.medical_context)
          )[0];
          setMedicalPending({ count: medicalEvents.length, context: mostUrgent.medical_context });
          setPendingCount(nonMedicalEvents.length); // Apenas não-médicos no amarelo
          console.log('🟡 BADGE DEBUG - setPendingCount (medical):', nonMedicalEvents.length);
        } else {
          setMedicalPending({ count: 0, context: null });
          setPendingCount(validNonCancelled.length);
          console.log('🟡 BADGE DEBUG - setPendingCount:', validNonCancelled.length);
        }
      } else {
        setPendingCount(0);
        setMedicalPending({ count: 0, context: null });
        console.log('🟡 BADGE DEBUG - setPendingCount: 0 (no pending invites)');
      }
      
      // =============================================
      // 2. MEUS EVENTOS COMO HOST (eventos que EU criei)
      // =============================================
      
      // Buscar TODOS os eventos futuros que criei
      const { data: allMyEvents } = await supabase
        .from('events')
        .select('id, cancelled')
        .eq('created_by', user.id)
        .gte('event_date', today); // Apenas eventos de hoje ou futuro
      
      const allValidEvents = (allMyEvents || []).filter(e => !e.cancelled);
      // NÃO setar antennaOn aqui - será setado depois com lógica completa
      
      // Buscar eventos futuros (para contagem)
      const { data: myHostEvents } = await supabase
        .from('events')
        .select('id, event_date, event_time, cancelled')
        .eq('created_by', user.id)
        .gte('event_date', today);
      
      // Filtrar apenas eventos não cancelados
      const validHostEvents = (myHostEvents || []).filter(e => !e.cancelled);
      const myHostEventsToday = validHostEvents.filter(e => e.event_date === today);
      
      setMyEventsCount(validHostEvents.length);
      setHostTodayCount(myHostEventsToday.length);
      
      // Buscar respostas dos meus eventos como HOST
      if (validHostEvents.length > 0) {
        const hostEventIds = validHostEvents.map(e => e.id);
        
        const { data: responses } = await supabase
          .from('responses')
          .select('signal, reason, read, event_id')
          .in('event_id', hostEventIds)
          .neq('signal', 'pending');
        
        if (responses && responses.length > 0) {
          setGreenCount(responses.filter(r => r.signal === 'green' && r.read !== true).length);
          setYellowCount(responses.filter(r => r.signal === 'yellow' && r.read !== true).length);
          setRedCount(responses.filter(r => r.signal === 'red' && r.read !== true).length);
          setMessageCount(responses.filter(r => 
            r.signal === "red" && 
            r.reason && 
            !["work", "family", "health", "traffic", "tired", "money"].includes(r.reason) && 
            r.read !== true
          ).length);
        } else {
          setGreenCount(0);
          setYellowCount(0);
          setRedCount(0);
          setMessageCount(0);
        }
      } else {
        setGreenCount(0);
        setYellowCount(0);
        setRedCount(0);
        setMessageCount(0);
      }
      
      // =============================================
      // 3. EVENTOS COMO CONVIDADO (onde EU aceitei)
      // =============================================
      const { data: myGuestResponses } = await supabase
        .from('responses')
        .select('event_id')
        .eq('user_id', user.id)
        .eq('signal', 'green');
      
      let guestEventsToday = 0;
      let guestEventsFuture = 0; // Para antena acesa
      
      if (myGuestResponses && myGuestResponses.length > 0) {
        const guestEventIds = myGuestResponses.map(r => r.event_id);
        
        // Buscar eventos de HOJE onde sou GUEST (não sou o criador)
        const { data: todayGuestEvents } = await supabase
          .from('events')
          .select('id, cancelled, created_by')
          .eq('event_date', today)
          .in('id', guestEventIds)
          .neq('created_by', user.id);
        
        const validGuestEventsToday = (todayGuestEvents || []).filter(e => !e.cancelled);
        guestEventsToday = validGuestEventsToday.length;
        
        // Buscar eventos FUTUROS onde sou GUEST (para antennaOn)
        const { data: futureGuestEvents } = await supabase
          .from('events')
          .select('id, cancelled, created_by')
          .gte('event_date', today)
          .in('id', guestEventIds)
          .neq('created_by', user.id);
        
        const validGuestEventsFuture = (futureGuestEvents || []).filter(e => !e.cancelled);
        guestEventsFuture = validGuestEventsFuture.length;
      }
      
      setGuestTodayCount(guestEventsToday);
      setTotalTodayCount(guestEventsToday + myHostEventsToday.length);
      
      // =============================================
      // 4. ANTENA - Estados corretos
      // =============================================
      // APAGADA = sem eventos futuros criados E não aceitei nenhum convite
      // ACESA = tenho evento criado OU aceitei convite (qualquer dia)
      // GIRANDO = evento HOJE + (alguém confirmou se host OU eu confirmei se guest)
      
      // =============================================
      // 4. ANTENA - SIMPLIFICADO: apenas 2 estados
      // =============================================
      // APAGADA = sem eventos futuros criados E não aceitei nenhum convite
      // ACESA = tenho evento criado OU aceitei convite (qualquer dia)
      
      const hasMyEvents = validHostEvents.length > 0;
      const hasAcceptedInvites = guestEventsFuture > 0;
      
      console.log('📡 ANTENA DEBUG:', {
        hasMyEvents,
        validHostEventsCount: validHostEvents.length,
        hasAcceptedInvites,
        guestEventsFuture
      });
      
      setAntennaOn(hasMyEvents || hasAcceptedInvites);
      
      // =============================================
      // 5. HOST NOTIFICATIONS - SEPARAR LÓGICA HOST vs GUEST
      // =============================================
      // HOST vê: notificações onde host_id = eu (alguém respondeu ao meu evento)
      // GUEST vê: notificações onde target_user_id = eu E é confirmação do host
      
      // 5A. COMO HOST: Ver quem aceitou/rejeitou MEUS eventos
      if (validHostEvents.length > 0) {
        const myHostEventIds = validHostEvents.map(e => e.id);
        
        try {
          const { data: hostNotifs } = await supabase
            .from('host_notifications')
            .select('id, event_id, type, emoji, target_user_id, host_id')
            .in('event_id', myHostEventIds)
            .eq('host_id', user.id) // Notificações dos MEUS eventos
            .order('created_at', { ascending: false });
          
          if (hostNotifs && hostNotifs.length > 0) {
            const greenNotifs = hostNotifs.filter(n => n.type === 'green');
            const yellowNotifs = hostNotifs.filter(n => n.type === 'yellow');
            const redNotifs = hostNotifs.filter(n => n.type === 'red');
            
            console.log('📬 HOST notifs:', { green: greenNotifs.length, yellow: yellowNotifs.length, red: redNotifs.length });
            
            if (greenNotifs.length > 0) {
              setHostGreenNotif({ 
                emoji: '👍', 
                eventId: greenNotifs[0].event_id, 
                type: 'green',
                count: greenNotifs.length,
                notifIds: greenNotifs.map(n => ({ id: n.id, eventId: n.event_id }))
              });
            } else {
              setHostGreenNotif(null);
            }
            
            setHostYellowNotif(yellowNotifs.length > 0 ? { 
              emoji: yellowNotifs[0].emoji || '⏰', 
              eventId: yellowNotifs[0].event_id, 
              count: yellowNotifs.length 
            } : null);
            
            setHostRedNotif(redNotifs.length > 0 ? { 
              emoji: redNotifs[0].emoji || '❌', 
              eventId: redNotifs[0].event_id 
            } : null);
          } else {
            setHostGreenNotif(null);
            setHostYellowNotif(null);
            setHostRedNotif(null);
          }
        } catch (err) {
          console.log('Erro ao buscar host notifs:', err);
          setHostGreenNotif(null);
          setHostYellowNotif(null);
          setHostRedNotif(null);
        }
      } else {
        setHostGreenNotif(null);
        setHostYellowNotif(null);
        setHostRedNotif(null);
      }
      
      // 5B. COMO GUEST: Ver confirmações do host para mim (👍 do host)
      // Isso é tratado pelo acknowledged.tsx quando o host envia ACK
      
      // =============================================
      // 6. EVENTOS CANCELADOS onde sou convidado
      // =============================================
      const { data: myAcceptedResponses } = await supabase
        .from('responses')
        .select('event_id')
        .eq('user_id', user.id)
        .in('signal', ['green', 'yellow', 'pending']);
      
      if (myAcceptedResponses && myAcceptedResponses.length > 0) {
        const acceptedEventIds = myAcceptedResponses.map(r => r.event_id);
        
        const { data: cancelledEvents } = await supabase
          .from('events')
          .select('id')
          .eq('cancelled', true)
          .in('id', acceptedEventIds)
          .neq('created_by', user.id);
        
        setCancelledForMeCount(cancelledEvents?.length || 0);
      } else {
        setCancelledForMeCount(0);
      }
      
    } catch (err) {
      console.log('❌ Erro ao carregar dados:', err);
    }
  }, [user]);

  // Carregar dados ao montar, a cada 15 segundos, ou quando refreshTrigger muda
  useEffect(() => {
    if (!user) return;
    
    console.log('🔄 Carregando dados... (trigger:', refreshTrigger, ')');
    loadAllData();
    const interval = setInterval(loadAllData, 15000);
    return () => clearInterval(interval);
  }, [user, loadAllData, refreshTrigger]);

  // Recarregar ao voltar para a tela
  useFocusEffect(
    useCallback(() => {
      if (user) {
        loadAllData();
        loadActiveEvent();
        // Limpar badge quando abrir o app
        clearBadge();
      }
    }, [user, loadAllData, loadActiveEvent])
  );

  // Carregar contatos para mensagens diretas (todos os usuários GDG)
  const loadContacts = useCallback(async () => {
    if (!user) return;
    
    // Carregar TODOS os usuários GDG (não apenas contatos salvos)
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, username, display_name')
      .neq('id', user.id);
    
    if (profiles) {
      const contacts = profiles.map((p: any) => ({
        id: p.id,
        name: p.display_name || p.username || 'Usuário GDG',
        username: p.username
      }));
      setMyContacts(contacts);
    }
  }, [user]);

  useEffect(() => {
    if (user) loadContacts();
  }, [user, loadContacts]);

  // Enviar quick message
  const sendQuickMessage = async (msgType: string, emoji: string, text: string, directRecipientId?: string) => {
    if (!user) return;
    
    // Sempre abre seletor de contato para escolher destinatário
    if (!directRecipientId) {
      // Recarregar contatos frescos antes de abrir
      await loadContacts();
      setShowContactSelector(true);
      setPendingCallMessage({ type: msgType, emoji, text });
      setShowQuickMessages(false);
      return;
    }
    
    try {
      // Envio direto para contato selecionado
      // Para mensagens sem evento (como "quero conversar"), event_id pode ser null
      const messageData: any = {
        sender_id: user.id,
        recipient_id: directRecipientId,
        message_type: msgType,
        message_emoji: emoji,
        message_text: text,
      };
      
      // Só adiciona event_id se existir
      if (activeEventId) {
        messageData.event_id = activeEventId;
      }
      
      console.log('📤 Enviando quick message:', messageData);
      
      const { error } = await supabase.from('quick_messages').insert(messageData);
      
      if (!error) {
        Alert.alert('✅', t('sent') || 'Enviado!');
      } else {
        console.error('❌ Erro ao enviar:', error);
        Alert.alert('❌', 'Erro ao enviar: ' + error.message);
      }
    } catch (err) {
      console.error('Erro ao enviar mensagem:', err);
      Alert.alert('❌', 'Erro ao enviar');
    }
  };

  // Marcar quick message como lida
  const markQuickMessageAsRead = async (msgId: string) => {
    try {
      await supabase
        .from('quick_messages')
        .update({ read: true })
        .eq('id', msgId);
      
      setReceivedQuickMessages(prev => prev.filter(m => m.id !== msgId));
      setQuickMessageCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Erro ao marcar como lida:', err);
    }
  };

  if (loading) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#4CAF50" /></View>;
  }
  if (needsUsername) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#4CAF50" /></View>;
  }

  const handleYellowPress = () => { router.push('/respond'); };
  
  const handleRedPress = async () => { 
    if (cancelledForMeCount > 0) {
      const { data: myResponses } = await supabase
        .from('responses')
        .select('id, event_id')
        .eq('user_id', user?.id);
      
      if (myResponses && myResponses.length > 0) {
        const myEventIds = myResponses.map(r => r.event_id);
        
        const { data: cancelledEvents } = await supabase
          .from('events')
          .select('id, title, emoji_type, event_date, cancel_reason, cancel_message')
          .eq('cancelled', true)
          .in('id', myEventIds);
        
        if (cancelledEvents && cancelledEvents.length > 0) {
          const eventsList = cancelledEvents.map(e => 
            `${e.emoji_type} ${e.title} (${e.event_date})${e.cancel_message ? `\n   "${e.cancel_message}"` : ''}`
          ).join('\n\n');
          
          Alert.alert(
            '❌ Eventos Cancelados',
            `Os seguintes eventos foram cancelados:\n\n${eventsList}`,
            [
              {
                text: 'OK, entendi',
                onPress: async () => {
                  const cancelledIds = cancelledEvents.map(e => e.id);
                  await supabase
                    .from('responses')
                    .delete()
                    .eq('user_id', user?.id)
                    .in('event_id', cancelledIds);
                  
                  setCancelledForMeCount(0);
                }
              }
            ]
          );
          return;
        }
      }
    }
    
    if (myEventsCount > 0) {
      router.push('/cancel-event');
    } else {
      Alert.alert(
        '🔴 Sem eventos',
        'Você não tem eventos cancelados nem eventos para cancelar.',
        [{ text: 'OK' }]
      );
    }
  };
  
  const handleGreenPress = () => router.push({ pathname: '/responses', params: { filter: 'green' } });
  const handleYellowLetterPress = () => router.push({ pathname: '/responses', params: { filter: 'yellow' } });
  const handleRedLetterPress = () => router.push({ pathname: '/responses', params: { filter: 'red' } });
  const handleMailboxPress = () => router.push('/messages');
  const handleTodayEventsPress = () => router.push('/today-events');

  const showGreenBadge = greenCount > 0;
  const showYellowBadge = yellowCount > 0;
  const showRedBadge = redCount > 0;
  const totalMailboxCount = messageCount + quickMessageCount;
  const hasTodayEvents = hostTodayCount > 0;
  const todayDate = new Date().getDate();
  const showAckBadge = ackCount > 0; // Mostrar badge de ACKs

  // Função para limpar ACKs quando clicados
  const handleAckPress = async () => {
    try {
      await supabase
        .from('quick_messages')
        .update({ read: true })
        .eq('recipient_id', user?.id)
        .like('message_type', 'ack_%');
      setAckCount(0);
    } catch (err) {
      console.error('Erro ao limpar ACKs:', err);
    }
  };

  // CALENDÁRIO SIMPLIFICADO:
  // - Sempre visível
  // - Opacidade 1 se tem evento hoje, 0.5 se não
  const calendarOpacity = totalTodayCount > 0 ? 1 : 0.5;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable onPress={() => router.push('/profile')}>
            <Text style={styles.headerIcon}>👤</Text>
          </Pressable>
          {/* ANTENA SIMPLIFICADA: não clicável, apenas indicador visual */}
          <View style={styles.ddayContainer}>
            <Text style={[styles.ddayEmoji, { opacity: antennaOn ? 1 : 0.3 }]}>📡</Text>
            <Text style={[styles.ddayLabel, { color: antennaOn ? '#FFC107' : '#666' }]}>d-day</Text>
          </View>
        </View>
        
        <View style={styles.headerRight}>
          <Pressable onPress={handleTodayEventsPress}>
            <View style={[styles.calendarIcon, { opacity: calendarOpacity }]}>
              <View style={styles.calendarTop} />
              <View style={styles.calendarBody}>
                <Text style={styles.calendarDate}>{todayDate}</Text>
              </View>
              {totalTodayCount > 0 && (
                <View style={styles.calendarBadge}>
                  <Text style={styles.calendarBadgeText}>{totalTodayCount}</Text>
                </View>
              )}
            </View>
          </Pressable>
          <Pressable onPress={() => router.push('/settings')}>
            <Text style={styles.headerIcon}>⚙️</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.gdgContainer}>
        {/* G Verde */}
        <View style={styles.gdgLetter}>
          <Pressable onPress={handleGreenPress}>
            <Text style={[styles.gdgText, { color: '#4CAF50' }]}>G</Text>
          </Pressable>
          {showGreenBadge && <View style={[styles.gdgBadge, { backgroundColor: '#4CAF50' }]}><Text style={styles.gdgBadgeText}>{greenCount}</Text></View>}
        </View>
        
        {/* D Amarelo */}
        <View style={styles.gdgLetter}>
          <Pressable onPress={handleYellowLetterPress}>
            <Text style={[styles.gdgText, { color: '#FFC107' }]}>D</Text>
          </Pressable>
          {showYellowBadge && <View style={[styles.gdgBadge, { backgroundColor: '#FFC107' }]}><Text style={[styles.gdgBadgeText, { color: '#000' }]}>{yellowCount}</Text></View>}
        </View>
        
        {/* G Vermelho */}
        <View style={styles.gdgLetter}>
          <Pressable onPress={handleRedLetterPress}>
            <Text style={[styles.gdgText, { color: '#F44336' }]}>G</Text>
          </Pressable>
          {showRedBadge && <View style={[styles.gdgBadge, { backgroundColor: '#F44336' }]}><Text style={styles.gdgBadgeText}>{redCount}</Text></View>}
        </View>
      </View>

      <Text style={styles.username}>@{profile?.username || 'user'}</Text>

      <View style={styles.mainContent}>
        <TrafficLightLogo 
          size="normal" 
          pendingCount={pendingCount} 
          cancelledCount={cancelledForMeCount}
          greenEmoji={hostGreenNotif?.emoji || null}
          greenConfirmCount={hostGreenNotif?.count || 0}
          medicalPending={medicalPending}
          showGreenThumb={showGreenThumb}
          onGreenPress={() => {
            if (hostGreenNotif && hostGreenNotif.type === 'green' && hostGreenNotif.notifIds && hostGreenNotif.notifIds.length > 0) {
              const first = hostGreenNotif.notifIds[0];
              router.push({ pathname: '/acknowledged', params: { eventId: first.eventId, notifId: first.id } });
            } else {
              router.push('/respond');
            }
          }}
          onYellowPress={handleYellowPress} 
          onRedPress={handleRedPress}
        />
        <Pressable style={styles.createButton} onPress={() => router.push('/create')}>
          <Text style={styles.createButtonText}>{t('createEvent')}</Text>
        </Pressable>
        
        {/* SLOGAN como botão para mensagens rápidas */}
        <View style={styles.sloganSection}>
          <Pressable 
            style={styles.sloganButton} 
            onPress={() => {
              playSound('tap');
              setShowQuickMessages(true);
            }}
          >
            <Text style={styles.sloganButtonText}>
              {(() => {
                const slogan = getSlogan();
                // Parse slogan baseado no idioma
                if (slogan === 'Vou Não Vou') {
                  return (
                    <>
                      <Text style={{ color: '#4CAF50' }}>Vou </Text>
                      <Text style={{ color: '#FFC107' }}>Não </Text>
                      <Text style={{ color: '#F44336' }}>Vou</Text>
                    </>
                  );
                } else if (slogan === 'Voy No Voy') {
                  return (
                    <>
                      <Text style={{ color: '#4CAF50' }}>Voy </Text>
                      <Text style={{ color: '#FFC107' }}>No </Text>
                      <Text style={{ color: '#F44336' }}>Voy</Text>
                    </>
                  );
                } else {
                  // Default: Go Don't Go
                  return (
                    <>
                      <Text style={{ color: '#4CAF50' }}>Go </Text>
                      <Text style={{ color: '#FFC107' }}>Don't </Text>
                      <Text style={{ color: '#F44336' }}>Go</Text>
                    </>
                  );
                }
              })()}
            </Text>
          </Pressable>
          <Text style={styles.sloganHint}>↑ {t('quickMessages') || 'Mensagens Rápidas'}</Text>
        </View>

        {/* Caixa de correio sempre visível */}
        <View style={styles.mailboxSection}>
          <Pressable onPress={handleMailboxPress} style={styles.mailboxContainer}>
            <Text style={styles.mailboxIcon}>📬</Text>
            {totalMailboxCount > 0 && (
              <View style={styles.mailboxBadge}>
                <Text style={styles.mailboxBadgeText}>{totalMailboxCount}</Text>
              </View>
            )}
          </Pressable>
          {(showAckBadge || callAckVisible) && (
            <Pressable onPress={handleAckPress} style={styles.ackContainer}>
              <Text style={[styles.mailboxIcon, callAckVisible && { fontSize: 32 }]}>👍</Text>
              {ackCount > 0 && (
                <View style={[styles.mailboxBadge, { backgroundColor: callAckVisible ? '#FF9800' : '#4CAF50' }]}>
                  <Text style={styles.mailboxBadgeText}>{ackCount}</Text>
                </View>
              )}
              {callAckVisible && (
                <Text style={styles.callAckLabel}>📞</Text>
              )}
            </Pressable>
          )}
        </View>
      </View>

      {/* Modal Quick Messages */}
      <Modal visible={showQuickMessages} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setShowQuickMessages(false)}>
          <Pressable style={styles.quickMessagesModal} onPress={e => e.stopPropagation()}>
            <Text style={styles.quickMessagesTitle}>{t('quickMessages')}</Text>
            
            {receivedQuickMessages.length > 0 && (
              <>
                <Text style={styles.inboxTitle}>📥 {t('receivedMessages') || 'Recebidas'}</Text>
                <ScrollView style={styles.inboxScroll} nestedScrollEnabled>
                  {receivedQuickMessages.map((msg) => (
                    <View key={msg.id} style={styles.inboxItem}>
                      <Text style={styles.inboxEmoji}>{msg.message_emoji}</Text>
                      <View style={styles.inboxContent}>
                        <Text style={styles.inboxSender}>{msg.sender_name}</Text>
                        <Text style={styles.inboxText}>{msg.message_text}</Text>
                        <Text style={styles.inboxEvent}>{msg.event_title}</Text>
                      </View>
                      <Pressable 
                        style={styles.inboxOkButton}
                        onPress={() => markQuickMessageAsRead(msg.id)}
                      >
                        <Text style={styles.inboxOkText}>OK</Text>
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
                <View style={styles.divider} />
              </>
            )}
            
            <Text style={styles.quickMessageSubtitle}>{t('selectMessageToSend') || 'Selecione uma mensagem para enviar'}</Text>
            
            {[
              { emoji: '⏰', key: 'msgRunningLate', type: 'running_late' },
              { emoji: '📍', key: 'msgWhereIsIt', type: 'where_is_it' },
              { emoji: '🚗', key: 'msgOnMyWay', type: 'on_my_way' },
              { emoji: '✅', key: 'msgArrived', type: 'arrived' },
              { emoji: '❓', key: 'msgStillHappening', type: 'still_happening' },
              { emoji: '😔', key: 'msgCantMakeIt', type: 'cant_make_it' },
              { emoji: '📞', key: 'msgCallMe', type: 'call_me' },
              { emoji: '📱', key: 'msgCanICall', type: 'can_i_call' },
              { emoji: '✏️', key: 'msgWantToTalk', type: 'want_to_talk' },
            ].map((msg) => (
              <Pressable 
                key={msg.key}
                style={styles.quickMessageItem}
                onPress={() => sendQuickMessage(msg.type, msg.emoji, t(msg.key))}
              >
                <Text style={styles.quickMessageEmoji}>{msg.emoji}</Text>
                <Text style={styles.quickMessageText}>{t(msg.key)}</Text>
              </Pressable>
            ))}
            
            <Pressable style={styles.quickMessagesClose} onPress={() => setShowQuickMessages(false)}>
              <Text style={styles.quickMessagesCloseText}>{t('cancel')}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal de seleção de contato para mensagens de ligação */}
      <Modal visible={showContactSelector} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => {
          setShowContactSelector(false);
          setPendingCallMessage(null);
        }}>
          <Pressable style={styles.contactSelectorModal} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.quickMessagesTitle}>Selecione o contato</Text>
            <Text style={styles.quickMessageSubtitle}>
              {pendingCallMessage?.emoji} {pendingCallMessage?.text}
            </Text>
            
            <ScrollView style={styles.contactSelectorScroll}>
              {myContacts.length === 0 ? (
                <View style={styles.noContactsContainer}>
                  <Text style={styles.noContactsEmoji}>📱</Text>
                  <Text style={styles.noContactsText}>Nenhum contato cadastrado</Text>
                  <Pressable 
                    style={styles.addContactButton}
                    onPress={() => {
                      setShowContactSelector(false);
                      setPendingCallMessage(null);
                      router.push('/profile');
                    }}
                  >
                    <Text style={styles.addContactButtonText}>+ Adicionar Contatos</Text>
                  </Pressable>
                </View>
              ) : (
                myContacts.map((contact) => (
                  <Pressable
                    key={contact.id}
                    style={styles.contactSelectorItem}
                    onPress={() => {
                      if (pendingCallMessage) {
                        sendQuickMessage(
                          pendingCallMessage.type,
                          pendingCallMessage.emoji,
                          pendingCallMessage.text,
                          contact.id
                        );
                      }
                      setShowContactSelector(false);
                      setPendingCallMessage(null);
                    }}
                  >
                    <View style={styles.contactSelectorInfo}>
                      <Text style={styles.contactSelectorName}>{contact.name}</Text>
                      {contact.username && (
                        <Text style={styles.contactSelectorUsername}>@{contact.username}</Text>
                      )}
                    </View>
                    <Text style={styles.contactSelectorBadge}>GDG</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
            
            <Pressable style={styles.quickMessagesClose} onPress={() => {
              setShowContactSelector(false);
              setPendingCallMessage(null);
            }}>
              <Text style={styles.quickMessagesCloseText}>{t('cancel')}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <View style={styles.legendContainer}>
        <View style={styles.legendItem}>
          <Text style={[styles.legendLetter, { color: '#4CAF50' }]}>G</Text>
          <Text style={styles.legendText}>{t('accepted')}</Text>
          <Text style={styles.legendEmoji}>😊</Text>
        </View>
        <View style={styles.legendItem}>
          <Text style={[styles.legendLetter, { color: '#FFC107' }]}>D</Text>
          <Text style={styles.legendText}>{t('thinking')}</Text>
          <Text style={styles.legendEmoji}>🤔</Text>
        </View>
        <View style={styles.legendItem}>
          <Text style={[styles.legendLetter, { color: '#F44336' }]}>G</Text>
          <Text style={styles.legendText}>{t('declined')}</Text>
          <Text style={styles.legendEmoji}>😢</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0D0D0D' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 5 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerIcon: { fontSize: 28, color: '#FFF' },
  calendarIcon: { alignItems: 'center', position: 'relative' },
  calendarTop: { width: 30, height: 8, backgroundColor: '#F44336', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  calendarBody: { width: 30, height: 22, backgroundColor: '#FFF', borderBottomLeftRadius: 3, borderBottomRightRadius: 3, justifyContent: 'center', alignItems: 'center' },
  calendarDate: { fontSize: 14, fontWeight: 'bold', color: '#000' },
  calendarBadge: { position: 'absolute', top: -5, right: -8, backgroundColor: '#4CAF50', borderRadius: 9, minWidth: 18, height: 18, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  calendarBadgeText: { color: '#FFF', fontSize: 10, fontWeight: 'bold' },
  ddayContainer: { alignItems: 'center', position: 'relative' },
  ddayEmoji: { fontSize: 24 },
  ddayLabel: { fontSize: 8, fontWeight: 'bold', marginTop: -2 },
  gdgContainer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 24, marginTop: 5 },
  gdgLetter: { alignItems: 'center' },
  gdgText: { fontSize: 64, fontWeight: 'bold' },
  gdgBadge: { borderRadius: 12, minWidth: 24, height: 24, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, marginTop: 2 },
  gdgBadgeText: { color: '#FFF', fontSize: 14, fontWeight: 'bold' },
  username: { fontSize: 18, color: '#888', textAlign: 'center', marginTop: 4, marginBottom: 8 },
  mainContent: { alignItems: 'center', gap: 15 },
  createButton: { backgroundColor: '#4CAF50', paddingVertical: 16, paddingHorizontal: 40, borderRadius: 12, alignItems: 'center', marginTop: 10 },
  createButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold', letterSpacing: 2 },
  // Novos estilos para slogan como botão
  sloganSection: { alignItems: 'center', marginTop: 15 },
  sloganButton: { backgroundColor: '#1A1A1A', borderWidth: 2, borderColor: '#333', paddingVertical: 14, paddingHorizontal: 30, borderRadius: 12, alignItems: 'center' },
  sloganButtonText: { fontSize: 20, fontWeight: 'bold' },
  sloganHint: { fontSize: 12, color: '#666', marginTop: 6 },
  // Caixa de correio sempre visível
  mailboxSection: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20, marginTop: 15 },
  mailboxContainer: { position: 'relative' },
  ackContainer: { position: 'relative' },
  mailboxIcon: { fontSize: 28 },
  mailboxBadge: { position: 'absolute', top: -4, right: -8, backgroundColor: '#F44336', borderRadius: 10, minWidth: 18, height: 18, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  mailboxBadgeText: { color: '#FFF', fontSize: 10, fontWeight: 'bold' },
  callAckLabel: { position: 'absolute', bottom: -8, right: -8, fontSize: 12 },
  legendContainer: { position: 'absolute', bottom: 90, left: 20, gap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  legendLetter: { fontSize: 14, fontWeight: 'bold', width: 18 },
  legendText: { fontSize: 12, color: '#FFF', width: 70 },
  legendEmoji: { fontSize: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center' },
  quickMessagesModal: { backgroundColor: '#1A1A1A', borderRadius: 20, padding: 20, width: '85%', maxWidth: 350, maxHeight: '80%' },
  quickMessagesTitle: { fontSize: 20, fontWeight: 'bold', color: '#FFF', textAlign: 'center', marginBottom: 15 },
  inboxTitle: { fontSize: 14, color: '#4CAF50', fontWeight: 'bold', marginBottom: 8 },
  inboxScroll: { maxHeight: 150, marginBottom: 10 },
  inboxItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#2A2A2A', borderRadius: 10, padding: 10, marginBottom: 8 },
  inboxEmoji: { fontSize: 24, marginRight: 10 },
  inboxContent: { flex: 1 },
  inboxSender: { fontSize: 12, color: '#4CAF50', fontWeight: 'bold' },
  inboxText: { fontSize: 14, color: '#FFF' },
  inboxEvent: { fontSize: 11, color: '#888', marginTop: 2 },
  inboxOkButton: { backgroundColor: '#4CAF50', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  inboxOkText: { color: '#FFF', fontWeight: 'bold', fontSize: 12 },
  divider: { height: 1, backgroundColor: '#333', marginVertical: 10 },
  quickMessageItem: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: '#2A2A2A', borderRadius: 12, marginBottom: 8, gap: 12 },
  quickMessageEmoji: { fontSize: 24 },
  quickMessageText: { fontSize: 15, color: '#FFF', flex: 1 },
  quickMessagesClose: { marginTop: 10, padding: 14, alignItems: 'center' },
  quickMessagesCloseText: { fontSize: 16, color: '#888' },
  quickMessageSubtitle: { fontSize: 14, color: '#888', textAlign: 'center', marginBottom: 15 },
  contactSelectorScroll: { maxHeight: 300 },
  contactSelectorItem: { flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: '#2A2A2A', borderRadius: 12, marginBottom: 8 },
  contactSelectorInfo: { flex: 1 },
  contactSelectorName: { fontSize: 16, color: '#FFF' },
  contactSelectorUsername: { fontSize: 13, color: '#4CAF50', marginTop: 2 },
  contactSelectorBadge: { fontSize: 10, color: '#4CAF50', backgroundColor: 'rgba(76,175,80,0.2)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, fontWeight: 'bold' },
  noContactsText: { fontSize: 14, color: '#888', textAlign: 'center', marginBottom: 16 },
  noContactsContainer: { alignItems: 'center', padding: 20 },
  noContactsEmoji: { fontSize: 48, marginBottom: 12 },
  addContactButton: { backgroundColor: '#4CAF50', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8 },
  addContactButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 14 },
  contactSelectorModal: { backgroundColor: '#1A1A2E', borderRadius: 16, padding: 20, width: '85%', maxHeight: '60%' },
});
