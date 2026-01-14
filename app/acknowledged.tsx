import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';

type EventDetail = {
  id: string;
  title: string;
  emoji_type: string;
  event_date: string;
  event_time: string | null;
  host_name: string;
  notif_id: string;
};

export default function AcknowledgedScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams();
  const eventId = params.eventId as string;
  const notifId = params.notifId as string;
  
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEvent();
  }, []);

  const fetchEvent = async () => {
    console.log('📬 acknowledged fetchEvent - eventId:', eventId, 'notifId:', notifId, 'user:', user?.id);
    
    if (!eventId || !user) {
      setLoading(false);
      return;
    }
    
    try {
      // Buscar evento
      const { data: eventData, error: eventError } = await supabase
        .from('events')
        .select('id, title, emoji_type, event_date, event_time, created_by')
        .eq('id', eventId)
        .single();

      console.log('📬 eventData:', eventData, 'error:', eventError);

      if (!eventData) {
        setLoading(false);
        return;
      }

      // Buscar nome do host
      const { data: hostData } = await supabase
        .from('profiles')
        .select('username, display_name')
        .eq('id', eventData.created_by)
        .single();

      setEvent({
        id: eventData.id,
        title: eventData.title,
        emoji_type: eventData.emoji_type,
        event_date: eventData.event_date,
        event_time: eventData.event_time,
        host_name: hostData?.display_name || hostData?.username || 'Anfitrião',
        notif_id: notifId || '',
      });
    } catch (err) {
      console.error('Erro:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const [year, month, day] = dateStr.split('-');
    const days = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
    const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    return `${days[date.getDay()]}, ${day}/${month}`;
  };

  const handleOk = async () => {
    console.log('👍 handleOk - notif_id:', event?.notif_id);
    
    // SEM SOM - OK é silencioso
    
    // DELETAR notificação green (cada guest tem sua própria)
    if (event?.notif_id) {
      const { error } = await supabase
        .from('host_notifications')
        .delete()
        .eq('id', event.notif_id);
      
      console.log('👍 Delete result - error:', error);
    }
    
    // Voltar para home
    router.replace('/');
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  if (!event) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </Pressable>
        </View>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Evento não encontrado</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </Pressable>
      </View>

      <View style={styles.content}>
        {/* Card do evento */}
        <View style={styles.card}>
          <Text style={styles.eventEmoji}>{event.emoji_type}</Text>
          <Text style={styles.eventTitle}>{event.title}</Text>
          
          <Text style={styles.hostLabel}>ENVIADO POR</Text>
          <Text style={styles.hostName}>{event.host_name}</Text>
          
          <View style={styles.dateContainer}>
            <Text style={styles.dateIcon}>📅</Text>
            <Text style={styles.dateText}>
              {formatDate(event.event_date)} às {event.event_time || '00:00'}
            </Text>
          </View>

          {/* Dedo em riste (👍) */}
          <View style={styles.thumbContainer}>
            <Text style={styles.thumbEmoji}>👍</Text>
            <Text style={styles.thumbText}>Evento confirmado!</Text>
          </View>
        </View>

        {/* Botão OK */}
        <Pressable style={styles.okButton} onPress={handleOk}>
          <Text style={styles.okButtonText}>OK</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0D0D0D' },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  closeButton: { padding: 8 },
  closeButtonText: { fontSize: 24, color: '#FFF' },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    backgroundColor: '#1A1A2E',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    maxWidth: 350,
  },
  eventEmoji: { fontSize: 64, marginBottom: 16 },
  eventTitle: { fontSize: 28, fontWeight: 'bold', color: '#FFF', marginBottom: 24, textAlign: 'center' },
  hostLabel: { fontSize: 12, color: '#888', letterSpacing: 1 },
  hostName: { fontSize: 18, color: '#4CAF50', fontWeight: '600', marginBottom: 20 },
  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A3E',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginBottom: 24,
  },
  dateIcon: { fontSize: 16, marginRight: 8 },
  dateText: { fontSize: 14, color: '#FFF' },
  thumbContainer: {
    alignItems: 'center',
    backgroundColor: '#4CAF50',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 16,
    width: '100%',
  },
  thumbEmoji: { fontSize: 48, marginBottom: 8 },
  thumbText: { fontSize: 16, color: '#FFF', fontWeight: '600' },
  okButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 80,
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 32,
  },
  okButtonText: { fontSize: 20, fontWeight: 'bold', color: '#FFF' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 16, color: '#888' },
});
