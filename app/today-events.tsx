import { View, Text, Pressable, FlatList, ActivityIndicator, StyleSheet, Modal, TextInput, Animated } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useEffect, useState, useRef } from 'react';

type TodayEvent = {
  id: string;
  title: string;
  emoji_type: string;
  event_time: string | null;
  location: string | null;
  creator_name: string;
  my_signal: string;
  cancelled?: boolean;
  is_host?: boolean;
};

const REASON_EMOJIS = [
  { key: 'traffic', emoji: '🚗' },
  { key: 'work', emoji: '💼' },
  { key: 'family', emoji: '👨‍👩‍👧' },
  { key: 'health', emoji: '🤒' },
  { key: 'tired', emoji: '😴' },
  { key: 'money', emoji: '💰' },
  { key: 'weather', emoji: '🌧️' },
  { key: 'meeting', emoji: '📅' },
  { key: 'jam', emoji: '🚧' },
  { key: 'home', emoji: '🏠' },
  { key: 'phone', emoji: '📱' },
  { key: 'food', emoji: '🍽️' },
  { key: 'shower', emoji: '🚿' },
  { key: 'pet', emoji: '🐕' },
];

const DELAY_OPTIONS = [
  { key: '5', label: '5 min' },
  { key: '10', label: '10 min' },
  { key: '15', label: '15 min' },
  { key: '30', label: '30 min' },
  { key: '60', label: '1 hora' },
  { key: '90', label: '+1 hora' },
];

export default function TodayEventsScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [events, setEvents] = useState<TodayEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<TodayEvent | null>(null);
  const [selectedSignal, setSelectedSignal] = useState<string | null>(null);
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [selectedDelay, setSelectedDelay] = useState<string | null>(null);
  const [customMessage, setCustomMessage] = useState('');
  const [sending, setSending] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.5, duration: 1500, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  useEffect(() => {
    fetchTodayEvents();
  }, []);

  const fetchTodayEvents = async () => {
    if (!user) return;
    try {
      const today = new Date().toISOString().split('T')[0];
      const allEvents: TodayEvent[] = [];

      // 1. Buscar eventos onde sou GUEST e aceitei/estou pensando
      const { data: myResponses } = await supabase
        .from('responses')
        .select('event_id, signal')
        .eq('user_id', user.id)
        .in('signal', ['green', 'yellow', 'pending']);

      if (myResponses && myResponses.length > 0) {
        const eventIds = myResponses.map(r => r.event_id);
        const signalMap = Object.fromEntries(myResponses.map(r => [r.event_id, r.signal]));

        // Buscar eventos de hoje onde sou GUEST (incluindo cancelados!)
        const { data: guestEvents } = await supabase
          .from('events')
          .select('id, title, emoji_type, event_time, location, created_by, cancelled')
          .eq('event_date', today)
          .in('id', eventIds)
          .neq('created_by', user.id)
          .order('event_time', { ascending: true });

        if (guestEvents && guestEvents.length > 0) {
          for (const event of guestEvents) {
            let creatorName = 'Anfitrião';
            
            if (event.created_by) {
              const { data: profile } = await supabase
                .from('profiles')
                .select('display_name, username')
                .eq('id', event.created_by)
                .single();
              
              if (profile) {
                creatorName = profile.display_name || profile.username || 'Anfitrião';
              }
            }

            allEvents.push({
              id: event.id,
              title: event.title,
              emoji_type: event.emoji_type,
              event_time: event.event_time,
              location: event.location,
              creator_name: creatorName,
              my_signal: signalMap[event.id] || 'green',
              cancelled: event.cancelled || false,
              is_host: false,
            });
          }
        }
      }

      // 2. Buscar eventos onde sou HOST
      const { data: hostEvents } = await supabase
        .from('events')
        .select('id, title, emoji_type, event_time, location')
        .eq('event_date', today)
        .eq('created_by', user.id)
        .or('cancelled.eq.false,cancelled.is.null')
        .order('event_time', { ascending: true });

      if (hostEvents && hostEvents.length > 0) {
        for (const event of hostEvents) {
          allEvents.push({
            id: event.id,
            title: event.title,
            emoji_type: event.emoji_type,
            event_time: event.event_time,
            location: event.location,
            creator_name: 'Você (Host)',
            my_signal: 'green', // Host sempre está "confirmado"
            cancelled: false,
            is_host: true,
          });
        }
      }

      console.log('📅 Today events carregados:', allEvents.length);
      setEvents(allEvents);
    } catch (err) {
      console.error('Erro:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSignalPress = (event: TodayEvent, signal: string) => {
    if (signal === 'green') {
      updateSignal(event.id, 'green', null, null, null);
    } else {
      setSelectedEvent(event);
      setSelectedSignal(signal);
      setSelectedReason(null);
      setSelectedDelay(null);
      setCustomMessage('');
      setModalVisible(true);
    }
  };

  const updateSignal = async (
    eventId: string, 
    signal: string, 
    reason: string | null, 
    message: string | null,
    delay: string | null
  ) => {
    if (!user) return;
    setSending(true);

    try {
      // Monta a razão combinando delay + emoji + mensagem
      let finalReason = '';
      if (delay) finalReason += `+${delay}min `;
      if (reason) {
        const emoji = REASON_EMOJIS.find(e => e.key === reason)?.emoji || '';
        finalReason += emoji + ' ';
      }
      if (message) finalReason += message;
      
      finalReason = finalReason.trim() || null;

      const { error } = await supabase
        .from('responses')
        .update({
          signal,
          reason: finalReason,
          read: false,
          updated_at: new Date().toISOString(),
        })
        .eq('event_id', eventId)
        .eq('user_id', user.id);

      if (error) throw error;

      // Se mudou para vermelho, REMOVE da lista (não está mais confirmado)
      if (signal === 'red') {
        setEvents(prev => prev.filter(e => e.id !== eventId));
      } else {
        setEvents(prev => prev.map(e => 
          e.id === eventId ? { ...e, my_signal: signal } : e
        ));
      }

      setModalVisible(false);
      
      // Volta para home para sincronizar tudo
      router.replace('/');
    } catch (err) {
      console.error('Erro ao atualizar:', err);
    } finally {
      setSending(false);
    }
  };

  const handleSend = () => {
    if (selectedEvent && selectedSignal) {
      updateSignal(
        selectedEvent.id,
        selectedSignal,
        selectedReason,
        customMessage.trim() || null,
        selectedDelay
      );
    }
  };

  const getSignalColor = (signal: string) => {
    switch (signal) {
      case 'green': return '#4CAF50';
      case 'yellow': return '#FFC107';
      case 'red': return '#F44336';
      default: return '#4CAF50';
    }
  };

  // Handler para dar OK em evento cancelado (remove da lista)
  const handleCancelledOk = async (eventId: string) => {
    if (!user) return;
    try {
      // Atualiza response para red (não vou mais)
      await supabase
        .from('responses')
        .update({ signal: 'red', read: true })
        .eq('event_id', eventId)
        .eq('user_id', user.id);
      
      // Remove da lista
      setEvents(prev => prev.filter(e => e.id !== eventId));
    } catch (err) {
      console.error('Erro ao dar OK:', err);
    }
  };

  const renderEvent = ({ item }: { item: TodayEvent }) => {
    // Se evento foi cancelado, mostrar card especial
    if (item.cancelled) {
      return (
        <View style={[styles.card, { borderLeftColor: '#F44336', opacity: 0.8 }]}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardEmoji}>{item.emoji_type}</Text>
            <View style={styles.cardInfo}>
              <Text style={[styles.cardTitle, { textDecorationLine: 'line-through' }]}>{item.title}</Text>
              <Text style={styles.cardCreator}>by @{item.creator_name}</Text>
            </View>
          </View>
          
          <View style={styles.cancelledBanner}>
            <Text style={styles.cancelledText}>❌ CANCELADO PELO ANFITRIÃO</Text>
          </View>
          
          <Pressable style={styles.okButton} onPress={() => handleCancelledOk(item.id)}>
            <Text style={styles.okButtonText}>OK, ENTENDI</Text>
          </Pressable>
        </View>
      );
    }

    // Card normal
    return (
      <View style={[styles.card, { borderLeftColor: getSignalColor(item.my_signal) }]}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardEmoji}>{item.emoji_type}</Text>
          <View style={styles.cardInfo}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardCreator}>by @{item.creator_name}</Text>
          </View>
        </View>
        
        <View style={styles.cardDetails}>
          {item.event_time && (
            <View style={styles.detailRow}>
              <Text style={styles.detailIcon}>🕐</Text>
              <Text style={styles.detailText}>{item.event_time}</Text>
            </View>
          )}
          {item.location && (
            <View style={styles.detailRow}>
              <Text style={styles.detailIcon}>📍</Text>
              <Text style={styles.detailText}>{item.location}</Text>
            </View>
          )}
        </View>

        {!item.is_host && (
          <View style={styles.signalRow}>
            <Text style={styles.signalLabel}>Atualizar:</Text>
            <View style={styles.signalButtons}>
              <Pressable 
                style={[styles.signalButton, item.my_signal === 'green' && styles.signalButtonActive]}
                onPress={() => handleSignalPress(item, 'green')}
              >
                <View style={[styles.signalLight, { backgroundColor: '#4CAF50' }]} />
              </Pressable>
              
              <Pressable 
                style={[styles.signalButton, item.my_signal === 'yellow' && styles.signalButtonActive]}
                onPress={() => handleSignalPress(item, 'yellow')}
              >
                <View style={[styles.signalLight, { backgroundColor: '#FFC107' }]} />
              </Pressable>
              
              <Pressable 
                style={[styles.signalButton, item.my_signal === 'red' && styles.signalButtonActive]}
                onPress={() => handleSignalPress(item, 'red')}
              >
                <View style={[styles.signalLight, { backgroundColor: '#F44336' }]} />
              </Pressable>
            </View>
          </View>
        )}
        
        {item.is_host && (
          <Pressable 
            style={styles.cancelEventButton}
            onPress={() => router.push('/cancel-event')}
          >
            <Text style={styles.cancelEventButtonText}>❌ Cancelar Evento</Text>
          </Pressable>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  const todayDate = new Date().getDate();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </Pressable>
        
        <View style={styles.headerCenter}>
          <Animated.View style={{ opacity: pulseAnim }}>
            <Text style={styles.headerEmoji}>📅</Text>
            <Text style={styles.headerDate}>{todayDate}</Text>
          </Animated.View>
          <Text style={styles.headerTitle}>Hoje</Text>
        </View>
        
        <View style={{ width: 40 }} />
      </View>

      {events.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyEmoji}>🤷🏻‍♂️</Text>
          <Text style={styles.emptyText}>Sem eventos!</Text>
        </View>
      ) : (
        <FlatList
          data={events}
          renderItem={renderEvent}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* Modal para amarelo/vermelho */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={[styles.modalIndicator, { 
                backgroundColor: selectedSignal === 'yellow' ? '#FFC107' : '#F44336' 
              }]} />
              <Text style={styles.modalTitle}>
                {selectedSignal === 'yellow' ? 'Vou atrasar' : 'Não vou mais'}
              </Text>
            </View>

            {/* Tempo de atraso - só para amarelo */}
            {selectedSignal === 'yellow' && (
              <>
                <Text style={styles.modalSubtitle}>Quanto tempo?</Text>
                <View style={styles.delayGrid}>
                  {DELAY_OPTIONS.map((item) => (
                    <Pressable
                      key={item.key}
                      style={[
                        styles.delayButton,
                        selectedDelay === item.key && styles.delayButtonSelected
                      ]}
                      onPress={() => setSelectedDelay(
                        selectedDelay === item.key ? null : item.key
                      )}
                    >
                      <Text style={[
                        styles.delayText,
                        selectedDelay === item.key && styles.delayTextSelected
                      ]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            <Text style={styles.modalSubtitle}>Motivo (opcional):</Text>
            
            <View style={styles.emojiGrid}>
              {REASON_EMOJIS.map((item) => (
                <Pressable
                  key={item.key}
                  style={[
                    styles.emojiButton,
                    selectedReason === item.key && styles.emojiButtonSelected
                  ]}
                  onPress={() => setSelectedReason(
                    selectedReason === item.key ? null : item.key
                  )}
                >
                  <Text style={styles.emojiText}>{item.emoji}</Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              style={styles.textInput}
              placeholder="Mensagem personalizada (opcional)"
              placeholderTextColor="#666"
              value={customMessage}
              onChangeText={setCustomMessage}
              multiline
              maxLength={200}
            />

            <View style={styles.modalButtons}>
              <Pressable 
                style={styles.cancelButton}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancelar</Text>
              </Pressable>
              
              <Pressable 
                style={[styles.sendButton, { 
                  backgroundColor: selectedSignal === 'yellow' ? '#FFC107' : '#F44336' 
                }]}
                onPress={handleSend}
                disabled={sending}
              >
                <Text style={[styles.sendButtonText, selectedSignal === 'yellow' && { color: '#000' }]}>
                  {sending ? '...' : 'Enviar'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerEmoji: { fontSize: 28 },
  headerDate: {
    position: 'absolute',
    top: 6,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFF',
  },
  headerTitle: { fontSize: 20, color: '#FFF', fontWeight: 'bold', marginLeft: 8 },
  listContent: { padding: 16 },
  card: {
    backgroundColor: '#1A1A2E',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  cardEmoji: { fontSize: 40 },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: '#FFF' },
  cardCreator: { fontSize: 14, color: '#4CAF50', marginTop: 2 },
  cardDetails: { gap: 8, marginBottom: 12 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailIcon: { fontSize: 16 },
  detailText: { fontSize: 14, color: '#AAA' },
  signalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  signalLabel: { fontSize: 14, color: '#888' },
  signalButtons: { flexDirection: 'row', gap: 12 },
  signalButton: { padding: 8, borderRadius: 20 },
  signalButtonActive: { backgroundColor: 'rgba(255,255,255,0.15)' },
  signalLight: { width: 28, height: 28, borderRadius: 14 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyEmoji: { fontSize: 60, marginBottom: 12 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 18, color: '#666' },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#1A1A2E',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  modalIndicator: { width: 24, height: 24, borderRadius: 12 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#FFF' },
  modalSubtitle: { fontSize: 14, color: '#888', marginBottom: 12 },
  // Delay options
  delayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  delayButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#2A2A3E',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  delayButtonSelected: {
    backgroundColor: '#FFC107',
    borderColor: '#FFF',
  },
  delayText: { fontSize: 14, color: '#FFF', fontWeight: '600' },
  delayTextSelected: { color: '#000' },
  // Emoji grid
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
  emojiButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#2A2A3E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiButtonSelected: { backgroundColor: '#4A4A6E', borderWidth: 2, borderColor: '#FFF' },
  emojiText: { fontSize: 22 },
  textInput: {
    backgroundColor: '#2A2A3E',
    borderRadius: 12,
    padding: 16,
    color: '#FFF',
    fontSize: 16,
    minHeight: 70,
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  modalButtons: { flexDirection: 'row', gap: 12 },
  cancelButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#333',
    alignItems: 'center',
  },
  cancelButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  sendButton: { flex: 1, padding: 16, borderRadius: 12, alignItems: 'center' },
  sendButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  // Evento cancelado
  cancelledBanner: {
    backgroundColor: '#F44336',
    padding: 12,
    borderRadius: 8,
    marginVertical: 12,
    alignItems: 'center',
  },
  cancelledText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  okButton: {
    backgroundColor: '#333',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  okButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  cancelEventButton: {
    backgroundColor: 'rgba(244, 67, 54, 0.2)',
    padding: 12,
    borderRadius: 8,
    marginTop: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F44336',
  },
  cancelEventButtonText: {
    color: '#F44336',
    fontSize: 14,
    fontWeight: 'bold',
  },
});
