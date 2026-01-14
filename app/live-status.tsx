import { View, Text, Pressable, FlatList, ActivityIndicator, StyleSheet, Animated, Easing, Modal, TextInput, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useEffect, useState, useRef } from 'react';

type TodayEvent = {
  id: string;
  title: string;
  emoji_type: string;
  event_date: string;
  event_time: string | null;
  location: string | null;
  cancelled: boolean;
  responses?: {
    signal: string;
    user_name: string;
  }[];
};

const NOTIFICATION_EMOJIS = [
  '✅', '👍', '🎉', '⏰', '☀️', '🌧️', '🚗', '📍', '🔔', '❤️', '🙏', '💪'
];

const DELAY_OPTIONS = [
  { label: '15 min', value: '15m' },
  { label: '30 min', value: '30m' },
  { label: '1 hora', value: '1h' },
  { label: '2 horas', value: '2h' },
  { label: 'Amanhã', value: '1d' },
];

export default function LiveStatusScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [events, setEvents] = useState<TodayEvent[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<TodayEvent | null>(null);
  const [selectedLight, setSelectedLight] = useState<'green' | 'yellow' | 'red' | null>(null);
  const [selectedEmoji, setSelectedEmoji] = useState<string | null>(null);
  const [selectedDelay, setSelectedDelay] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  
  // Animação de rotação
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const rotate = Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 4000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    rotate.start();
    return () => rotate.stop();
  }, []);

  const rotateInterpolate = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  useEffect(() => {
    fetchTodayEvents();
  }, []);

  const fetchTodayEvents = async () => {
    if (!user) return;
    try {
      const today = new Date().toISOString().split('T')[0];
      
      // Buscar eventos do anfitrião (de hoje em diante, não cancelados)
      const { data: myEvents } = await supabase
        .from('events')
        .select('id, title, emoji_type, event_date, event_time, location, cancelled')
        .eq('created_by', user.id)
        .gte('event_date', today)
        .or('cancelled.eq.false,cancelled.is.null')
        .or('hidden_by_host.eq.false,hidden_by_host.is.null')
        .order('event_date', { ascending: true })
        .order('event_time', { ascending: true });

      if (myEvents && myEvents.length > 0) {
        // Buscar respostas para cada evento
        const eventsWithResponses = await Promise.all(myEvents.map(async (event) => {
          const { data: responses } = await supabase
            .from('responses')
            .select('signal, user_id')
            .eq('event_id', event.id)
            .neq('signal', 'pending');
          
          // Buscar nomes dos usuários
          const responsesWithNames = await Promise.all((responses || []).map(async (r) => {
            let userName = 'Usuário';
            
            if (r.user_id) {
              const { data: profile, error } = await supabase
                .from('profiles')
                .select('username, display_name')
                .eq('id', r.user_id)
                .single();
              
              console.log('👤 live-status profile:', r.user_id, '→', profile, 'Erro:', error);
              
              if (profile) {
                // Priorizar display_name, depois username
                userName = profile.display_name || profile.username || 'Usuário';
              }
            }
            
            return {
              signal: r.signal,
              user_name: userName,
            };
          }));
          
          return {
            ...event,
            responses: responsesWithNames,
          };
        }));
        
        setEvents(eventsWithResponses);
      } else {
        setEvents([]);
      }
    } catch (err) {
      console.error('Erro:', err);
    } finally {
      setLoading(false);
    }
  };

  const removeEventFromList = async (eventId: string) => {
    try {
      await supabase
        .from('events')
        .update({ hidden_by_host: true })
        .eq('id', eventId);
      
      setEvents(prev => prev.filter(e => e.id !== eventId));
    } catch (err) {
      console.error('Erro ao remover evento:', err);
      setEvents(prev => prev.filter(e => e.id !== eventId));
    }
  };

  const handleLightPress = async (event: TodayEvent, light: 'green' | 'yellow' | 'red') => {
    // LUZ VERDE: Enviar 👍 para CADA convidado e voltar para home
    if (light === 'green') {
      try {
        // Buscar todos os guests deste evento
        const { data: responses } = await supabase
          .from('responses')
          .select('user_id')
          .eq('event_id', event.id)
          .neq('user_id', user?.id);
        
        if (responses && responses.length > 0) {
          // Criar notificação para CADA guest
          const notifications = responses.map(r => ({
            event_id: event.id,
            host_id: user?.id,
            type: 'green',
            emoji: '👍',
            target_user_id: r.user_id,
            message: null,
            created_at: new Date().toISOString(),
          }));
          
          console.log('📤 Enviando confirmação verde para', notifications.length, 'guests');
          
          const { data: insertedData, error: notifError } = await supabase
            .from('host_notifications')
            .insert(notifications)
            .select();
          
          if (notifError) {
            console.log('❌ Erro:', notifError);
          } else {
            console.log('✅ Confirmações enviadas:', insertedData);
          }
        }
        
        // Voltar para home automaticamente
        router.replace('/');
        
      } catch (err) {
        console.error('Erro:', err);
      }
      return;
    }
    
    // LUZ AMARELA E VERMELHA: Abrir modal
    setSelectedEvent(event);
    setSelectedLight(light);
    setSelectedEmoji(null);
    setSelectedDelay(null);
    setMessage('');
    setModalVisible(true);
  };

  const getLightTitle = () => {
    if (selectedLight === 'green') return '✅ Confirmar Evento';
    if (selectedLight === 'yellow') return '⏰ Avisar Atraso';
    if (selectedLight === 'red') return '❌ Cancelar Evento';
    return '';
  };

  const getLightColor = () => {
    if (selectedLight === 'green') return '#4CAF50';
    if (selectedLight === 'yellow') return '#FFC107';
    if (selectedLight === 'red') return '#F44336';
    return '#FFF';
  };

  const handleSendNotification = async () => {
    if (!selectedEvent || !selectedLight || !user) return;
    
    setSending(true);
    
    try {
      const notifData = {
        event_id: selectedEvent.id,
        host_id: user.id,
        type: selectedLight,
        emoji: selectedEmoji || (selectedLight === 'green' ? '👍' : selectedLight === 'yellow' ? '⏰' : '❌'),
        message: selectedDelay ? `Atraso: ${selectedDelay} - ${message.trim() || ''}` : message.trim() || null,
        created_at: new Date().toISOString(),
      };
      
      console.log('📤 Enviando notificação:', notifData);
      
      // Criar notificação no banco
      const { data: insertedData, error: notifError } = await supabase
        .from('host_notifications')
        .insert(notifData)
        .select();
      
      if (notifError) {
        console.log('❌ Erro ao criar notificação:', notifError);
      } else {
        console.log('✅ Notificação criada:', insertedData);
      }

      // Se for cancelamento, marcar evento como cancelado
      if (selectedLight === 'red') {
        await supabase
          .from('events')
          .update({ 
            cancelled: true,
            cancel_reason: selectedEmoji,
            cancel_message: message.trim() || null,
            cancelled_at: new Date().toISOString(),
          })
          .eq('id', selectedEvent.id);
        
        // Remover da lista local
        setEvents(prev => prev.filter(e => e.id !== selectedEvent.id));
      }

      // Fechar modal e voltar para home
      setModalVisible(false);
      setSelectedEvent(null);
      setSelectedLight(null);
      
      // Voltar para home
      router.replace('/');
      
    } catch (err) {
      console.error('Erro:', err);
    } finally {
      setSending(false);
    }
  };

  const renderEventCard = ({ item }: { item: TodayEvent }) => {
    const greenResponses = item.responses?.filter(r => r.signal === 'green') || [];
    const yellowResponses = item.responses?.filter(r => r.signal === 'yellow') || [];
    const redResponses = item.responses?.filter(r => r.signal === 'red') || [];
    
    return (
      <View style={[styles.eventCard, item.cancelled && styles.eventCardCancelled]}>
        <View style={styles.eventHeader}>
          <Text style={styles.eventEmoji}>{item.emoji_type}</Text>
          <View style={styles.eventInfo}>
            <Text style={[styles.eventTitle, item.cancelled && styles.eventTitleCancelled]}>{item.title}</Text>
            <Text style={styles.eventDate}>📅 {item.event_date}</Text>
            {item.event_time && (
              <Text style={styles.eventTime}>🕐 {item.event_time}</Text>
            )}
            {item.location && (
              <Text style={styles.eventLocation}>📍 {item.location}</Text>
            )}
            {item.cancelled && (
              <Text style={styles.cancelledLabel}>❌ Cancelado</Text>
            )}
          </View>
          {item.cancelled && (
            <Pressable 
              style={styles.removeButton}
              onPress={() => removeEventFromList(item.id)}
            >
              <Text style={styles.removeButtonText}>✕</Text>
            </Pressable>
          )}
        </View>
        
        {/* Mostrar quem respondeu */}
        {!item.cancelled && item.responses && item.responses.length > 0 && (
          <View style={styles.respondersContainer}>
            {greenResponses.length > 0 && (
              <View style={styles.responderRow}>
                <Text style={[styles.responderSignal, { color: '#4CAF50' }]}>GO:</Text>
                <Text style={styles.responderNames}>{greenResponses.map(r => r.user_name).join(', ')}</Text>
              </View>
            )}
            {yellowResponses.length > 0 && (
              <View style={styles.responderRow}>
                <Text style={[styles.responderSignal, { color: '#FFC107' }]}>MAYBE:</Text>
                <Text style={styles.responderNames}>{yellowResponses.map(r => r.user_name).join(', ')}</Text>
              </View>
            )}
            {redResponses.length > 0 && (
              <View style={styles.responderRow}>
                <Text style={[styles.responderSignal, { color: '#F44336' }]}>NO GO:</Text>
                <Text style={styles.responderNames}>{redResponses.map(r => r.user_name).join(', ')}</Text>
              </View>
            )}
          </View>
        )}
        
        {/* Semáforo clicável para eventos não cancelados */}
        {!item.cancelled && (
          <View style={styles.cardSemaphore}>
            <Pressable 
              style={styles.lightButton}
              onPress={() => handleLightPress(item, 'green')}
            >
              <View style={[styles.cardLight, { backgroundColor: '#4CAF50' }]} />
            </Pressable>
            <Pressable 
              style={styles.lightButton}
              onPress={() => handleLightPress(item, 'yellow')}
            >
              <View style={[styles.cardLight, { backgroundColor: '#FFC107' }]} />
            </Pressable>
            <Pressable 
              style={styles.lightButton}
              onPress={() => handleLightPress(item, 'red')}
            >
              <View style={[styles.cardLight, { backgroundColor: '#F44336' }]} />
            </Pressable>
          </View>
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

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </Pressable>
        
        <View style={styles.headerCenter}>
          <Animated.Text style={[styles.headerEmoji, { transform: [{ rotate: rotateInterpolate }] }]}>
            📡
          </Animated.Text>
          <Text style={styles.headerTitle}>d-day</Text>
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
          renderItem={renderEventCard}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <Text style={styles.sectionTitle}>Seus eventos</Text>
          }
        />
      )}

      {/* Modal para enviar notificação */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={[styles.modalHeader, { borderBottomColor: getLightColor() }]}>
              <Text style={[styles.modalTitle, { color: getLightColor() }]}>
                {getLightTitle()}
              </Text>
              {selectedEvent && (
                <Text style={styles.modalEventName}>
                  {selectedEvent.emoji_type} {selectedEvent.title}
                </Text>
              )}
            </View>

            {/* Opções de tempo para luz amarela (atraso) */}
            {selectedLight === 'yellow' && (
              <>
                <Text style={styles.modalSubtitle}>Tempo de atraso:</Text>
                <View style={styles.delayOptionsRow}>
                  {DELAY_OPTIONS.map((option) => (
                    <Pressable
                      key={option.value}
                      style={[
                        styles.delayButton,
                        selectedDelay === option.value && styles.delayButtonSelected
                      ]}
                      onPress={() => setSelectedDelay(selectedDelay === option.value ? null : option.value)}
                    >
                      <Text style={[
                        styles.delayButtonText,
                        selectedDelay === option.value && styles.delayButtonTextSelected
                      ]}>{option.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            <Text style={styles.modalSubtitle}>Emoji (opcional):</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.emojiScroll}>
              <View style={styles.emojiRow}>
                {NOTIFICATION_EMOJIS.map((emoji) => (
                  <Pressable
                    key={emoji}
                    style={[
                      styles.emojiButton,
                      selectedEmoji === emoji && styles.emojiButtonSelected
                    ]}
                    onPress={() => setSelectedEmoji(selectedEmoji === emoji ? null : emoji)}
                  >
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.modalSubtitle}>Mensagem (opcional):</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Escreva uma mensagem para os convidados..."
              placeholderTextColor="#666"
              value={message}
              onChangeText={setMessage}
              multiline
              maxLength={200}
            />

            <View style={styles.modalButtons}>
              <Pressable 
                style={styles.cancelButton}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Voltar</Text>
              </Pressable>
              
              <Pressable 
                style={[styles.sendButton, { backgroundColor: getLightColor() }]}
                onPress={handleSendNotification}
                disabled={sending}
              >
                <Text style={styles.sendButtonText}>
                  {sending ? '...' : 'ENVIAR'}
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
  headerCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerEmoji: { fontSize: 28 },
  headerTitle: { fontSize: 20, color: '#4CAF50', fontWeight: 'bold' },
  listContent: { padding: 16 },
  sectionTitle: {
    fontSize: 16,
    color: '#888',
    marginBottom: 16,
    textAlign: 'center',
  },
  eventCard: {
    backgroundColor: '#1A1A2E',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50',
  },
  eventCardCancelled: {
    borderLeftColor: '#F44336',
    opacity: 0.7,
  },
  eventHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  eventEmoji: { fontSize: 40 },
  eventInfo: { flex: 1 },
  eventTitle: { fontSize: 18, fontWeight: 'bold', color: '#FFF' },
  eventTitleCancelled: { textDecorationLine: 'line-through', color: '#888' },
  eventDate: { fontSize: 14, color: '#4CAF50', marginTop: 4 },
  eventTime: { fontSize: 14, color: '#AAA', marginTop: 2 },
  eventLocation: { fontSize: 12, color: '#888', marginTop: 2 },
  cancelledLabel: { fontSize: 14, color: '#F44336', marginTop: 4, fontWeight: 'bold' },
  removeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(244, 67, 54, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButtonText: { fontSize: 18, color: '#F44336', fontWeight: 'bold' },
  cardSemaphore: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  lightButton: {
    padding: 5,
  },
  cardLight: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 18, color: '#666' },
  // Modal styles
  modalOverlay: { 
    flex: 1, 
    backgroundColor: 'rgba(0,0,0,0.85)', 
    justifyContent: 'flex-end' 
  },
  modalContent: {
    backgroundColor: '#1A1A2E',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
  },
  modalHeader: { 
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 2,
  },
  modalTitle: { 
    fontSize: 22, 
    fontWeight: 'bold',
    marginBottom: 8,
  },
  modalEventName: {
    fontSize: 16,
    color: '#AAA',
  },
  modalSubtitle: { 
    fontSize: 14, 
    color: '#888', 
    marginBottom: 12,
    marginTop: 8,
  },
  emojiScroll: {
    marginBottom: 16,
  },
  emojiRow: { 
    flexDirection: 'row', 
    gap: 10,
  },
  emojiButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#2A2A3E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiButtonSelected: { 
    backgroundColor: '#4A4A6E', 
    borderWidth: 2, 
    borderColor: '#4CAF50' 
  },
  emojiText: { fontSize: 24 },
  textInput: {
    backgroundColor: '#2A2A3E',
    borderRadius: 12,
    padding: 14,
    color: '#FFF',
    fontSize: 15,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  modalButtons: { 
    flexDirection: 'row', 
    gap: 12 
  },
  cancelButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#333',
    alignItems: 'center',
  },
  cancelButtonText: { 
    color: '#FFF', 
    fontSize: 16, 
    fontWeight: 'bold' 
  },
  sendButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  sendButtonText: { 
    color: '#FFF', 
    fontSize: 16, 
    fontWeight: 'bold' 
  },
  // Responders styles
  respondersContainer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  responderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  responderSignal: {
    fontSize: 12,
    fontWeight: 'bold',
    width: 60,
  },
  responderNames: {
    fontSize: 12,
    color: '#AAA',
    flex: 1,
  },
  // Delay options styles
  delayOptionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  delayButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#2A2A3E',
    borderWidth: 1,
    borderColor: '#444',
  },
  delayButtonSelected: {
    backgroundColor: '#FFC107',
    borderColor: '#FFC107',
  },
  delayButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  delayButtonTextSelected: {
    color: '#000',
  },
});
