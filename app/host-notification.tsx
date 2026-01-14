import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';

type HostNotification = {
  id: string;
  event_id: string;
  type: string;
  emoji: string | null;
  message: string | null;
  created_at: string;
  event_title: string;
  event_emoji: string;
  event_date: string;
  event_time: string | null;
  host_name: string;
  target_user_id: string | null; // Quem gerou a notificação (guest)
};

export default function HostNotificationScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams();
  const type = params.type as string;
  const eventId = params.eventId as string;
  
  const [notification, setNotification] = useState<HostNotification | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchNotification();
  }, []);

  const fetchNotification = async () => {
    console.log('📬 fetchNotification - eventId:', eventId, 'type:', type);
    
    if (!eventId) {
      setLoading(false);
      return;
    }
    
    try {
      // Buscar notificação onde EU sou o HOST
      const { data: notifData, error: notifError } = await supabase
        .from('host_notifications')
        .select('*')
        .eq('event_id', eventId)
        .eq('host_id', user?.id) // EU sou o host
        .or(`type.eq.${type},notification_type.eq.${type}`)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      console.log('📬 notifData:', notifData, 'error:', notifError);

      if (!notifData) {
        setLoading(false);
        return;
      }

      // Buscar evento
      const { data: eventData } = await supabase
        .from('events')
        .select('title, emoji_type, event_date, event_time, created_by')
        .eq('id', eventId)
        .single();

      // Buscar nome de quem aceitou (target_user_id)
      let guestName = 'Convidado';
      if (notifData.target_user_id) {
        const { data: guestData } = await supabase
          .from('profiles')
          .select('username, display_name')
          .eq('id', notifData.target_user_id)
          .single();
        guestName = guestData?.display_name || guestData?.username || 'Convidado';
      }

      setNotification({
        id: notifData.id,
        event_id: notifData.event_id,
        type: notifData.type || notifData.notification_type,
        emoji: notifData.emoji,
        message: notifData.message,
        created_at: notifData.created_at,
        event_title: eventData?.title || 'Evento',
        event_emoji: eventData?.emoji_type || '📅',
        event_date: eventData?.event_date || '',
        event_time: eventData?.event_time || null,
        host_name: guestName, // Aqui mostra quem ACEITOU, não o host
        target_user_id: notifData.target_user_id || null,
      });
    } catch (err) {
      console.error('Erro:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOk = async () => {
    if (notification) {
      // Enviar ACK para o guest (se houver target_user_id)
      if (notification.target_user_id && user) {
        console.log('📤 Enviando ACK para guest:', notification.target_user_id);
        await supabase.from('quick_messages').insert({
          event_id: notification.event_id,
          sender_id: user.id,
          recipient_id: notification.target_user_id,
          message_type: 'ack_response',
          message_emoji: '👍',
          message_text: 'OK!',
          read: false,
        });
      }
      
      // Deletar notificação para que não apareça mais no semáforo
      await supabase
        .from('host_notifications')
        .delete()
        .eq('id', notification.id);
    }
    router.replace('/');
  };

  const getTypeColor = () => {
    if (type === 'green' || type === 'acknowledged') return '#4CAF50';
    if (type === 'yellow') return '#FFC107';
    if (type === 'red') return '#F44336';
    return '#FFF';
  };

  const getTypeTitle = () => {
    // HOST vendo respostas dos guests
    if (type === 'green') return '✅ Aceitou o convite!';
    if (type === 'yellow') return '⏰ Está pensando...';
    if (type === 'red') return '❌ Não pode ir';
    if (type === 'acknowledged') return '👍 Confirmado!';
    return 'Notificação';
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  if (!notification) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backButtonText}>←</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Notificação</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Notificação não encontrada</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Resposta Recebida</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        <View style={[styles.card, { borderColor: getTypeColor() }]}>
          <Text style={[styles.typeTitle, { color: getTypeColor() }]}>
            {getTypeTitle()}
          </Text>
          
          <View style={styles.eventInfo}>
            <Text style={styles.eventEmoji}>{notification.event_emoji}</Text>
            <View>
              <Text style={styles.eventTitle}>{notification.event_title}</Text>
              <Text style={styles.eventDate}>
                📅 {notification.event_date} {notification.event_time && `🕐 ${notification.event_time}`}
              </Text>
            </View>
          </View>

          <Text style={styles.hostName}>👤 {notification.host_name}</Text>

          {notification.emoji && (
            <Text style={styles.notifEmoji}>{notification.emoji}</Text>
          )}

          {notification.message && (
            <View style={styles.messageBox}>
              <Text style={styles.messageText}>"{notification.message}"</Text>
            </View>
          )}

          <Pressable style={[styles.okButton, { backgroundColor: getTypeColor() }]} onPress={handleOk}>
            <Text style={styles.okButtonText}>OK</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0D0D0D' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: '#1A1A1A',
  },
  backButton: { padding: 8 },
  backButtonText: { fontSize: 28, color: '#FFF', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, color: '#FFF', fontWeight: 'bold' },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#1A1A2E',
    borderRadius: 20,
    padding: 24,
    borderWidth: 3,
  },
  typeTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  eventInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    backgroundColor: '#2A2A3E',
    padding: 12,
    borderRadius: 12,
  },
  eventEmoji: { fontSize: 40 },
  eventTitle: { fontSize: 18, fontWeight: 'bold', color: '#FFF' },
  eventDate: { fontSize: 14, color: '#AAA', marginTop: 4 },
  hostName: {
    fontSize: 14,
    color: '#888',
    marginBottom: 20,
  },
  notifEmoji: {
    fontSize: 60,
    textAlign: 'center',
    marginBottom: 16,
  },
  messageBox: {
    backgroundColor: '#2A2A3E',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  messageText: {
    fontSize: 16,
    color: '#FFF',
    fontStyle: 'italic',
    textAlign: 'center',
  },
  okButton: {
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  okButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#888',
  },
});
