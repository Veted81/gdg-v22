import { View, Text, Pressable, FlatList, ActivityIndicator, StyleSheet, Modal, TextInput, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';

type MyEvent = {
  id: string;
  title: string;
  emoji_type: string;
  event_date: string;
  event_time: string | null;
  location: string | null;
};

const CANCEL_EMOJIS = [
  { key: 'sick', emoji: '😷' },
  { key: 'emergency', emoji: '🚨' },
  { key: 'work', emoji: '💼' },
  { key: 'family', emoji: '👨‍👩‍👧' },
  { key: 'weather', emoji: '🌧️' },
  { key: 'travel', emoji: '✈️' },
  { key: 'money', emoji: '💰' },
  { key: 'other', emoji: '📋' },
];

export default function CancelEventScreen() {
  const { user } = useAuth();
  const [events, setEvents] = useState<MyEvent[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [customMessage, setCustomMessage] = useState('');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    fetchMyEvents();
  }, []);

  const fetchMyEvents = async () => {
    if (!user) return;
    try {
      const today = new Date().toISOString().split('T')[0];
      const { data } = await supabase
        .from('events')
        .select('id, title, emoji_type, event_date, event_time, location')
        .eq('created_by', user.id)
        .or('cancelled.eq.false,cancelled.is.null')
        .gte('event_date', today)
        .order('event_date', { ascending: true })
        .order('event_time', { ascending: true });

      setEvents(data || []);
    } catch (err) {
      console.error('Erro:', err);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelection = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === events.length) {
      // Desmarcar todos
      setSelectedIds(new Set());
    } else {
      // Marcar todos
      setSelectedIds(new Set(events.map(e => e.id)));
    }
  };

  const handleCancelPress = () => {
    if (selectedIds.size === 0) return;
    setSelectedReason(null);
    setCustomMessage('');
    setModalVisible(true);
  };

  const handleConfirmCancel = async () => {
    if (selectedIds.size === 0 || !user) return;
    setCancelling(true);

    try {
      const idsArray = Array.from(selectedIds);
      
      const { error } = await supabase
        .from('events')
        .update({
          cancelled: true,
          cancel_reason: selectedReason,
          cancel_message: customMessage.trim() || null,
          cancelled_at: new Date().toISOString(),
        })
        .in('id', idsArray);

      if (error) throw error;

      await supabase
        .from('responses')
        .update({ read: false })
        .in('event_id', idsArray);

      setModalVisible(false);
      // Usar replace para forçar recarregar dados na home
      router.replace('/');
    } catch (err) {
      console.error('Erro ao cancelar:', err);
    } finally {
      setCancelling(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    if (date.getTime() === today.getTime()) return 'Hoje';
    
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (date.getTime() === tomorrow.getTime()) return 'Amanhã';
    
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };

  const selectedEvents = events.filter(e => selectedIds.has(e.id));
  const allSelected = events.length > 0 && selectedIds.size === events.length;

  const renderEvent = ({ item }: { item: MyEvent }) => {
    const isSelected = selectedIds.has(item.id);
    
    return (
      <Pressable 
        style={[styles.eventCard, isSelected && styles.eventCardSelected]} 
        onPress={() => toggleSelection(item.id)}
      >
        <View style={styles.checkbox}>
          {isSelected ? (
            <Text style={styles.checkboxChecked}>✓</Text>
          ) : (
            <View style={styles.checkboxEmpty} />
          )}
        </View>
        
        <Text style={styles.eventEmoji}>{item.emoji_type}</Text>
        
        <View style={styles.eventInfo}>
          <Text style={styles.eventTitle}>{item.title}</Text>
          <View style={styles.eventDetails}>
            <Text style={styles.eventDate}>📅 {formatDate(item.event_date)}</Text>
            {item.event_time && <Text style={styles.eventTime}>🕐 {item.event_time}</Text>}
          </View>
          {item.location && <Text style={styles.eventLocation}>📍 {item.location}</Text>}
        </View>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F44336" />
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
          <Text style={styles.headerEmoji}>🔴</Text>
          <Text style={styles.headerTitle}>Cancelar Eventos</Text>
        </View>
        
        <View style={{ width: 40 }} />
      </View>

      {events.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyEmoji}>✨</Text>
          <Text style={styles.emptyText}>Nenhum evento para cancelar</Text>
        </View>
      ) : (
        <>
          {/* Botão Selecionar Todos */}
          <Pressable style={styles.selectAllButton} onPress={toggleSelectAll}>
            <View style={styles.checkbox}>
              {allSelected ? (
                <Text style={styles.checkboxChecked}>✓</Text>
              ) : (
                <View style={styles.checkboxEmpty} />
              )}
            </View>
            <Text style={styles.selectAllText}>
              {allSelected ? 'Desmarcar todos' : 'Selecionar todos'} ({events.length})
            </Text>
          </Pressable>

          <FlatList
            data={events}
            renderItem={renderEvent}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
          />
          
          <View style={styles.footer}>
            <Pressable 
              style={[
                styles.cancelSelectedButton,
                selectedIds.size === 0 && styles.cancelSelectedButtonDisabled
              ]}
              onPress={handleCancelPress}
              disabled={selectedIds.size === 0}
            >
              <Text style={styles.cancelSelectedButtonText}>
                CANCELAR SELECIONADOS ({selectedIds.size})
              </Text>
            </Pressable>
          </View>
        </>
      )}

      {/* Modal de confirmação */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalWarning}>⚠️</Text>
              <Text style={styles.modalTitle}>
                Cancelar {selectedIds.size} evento{selectedIds.size > 1 ? 's' : ''}?
              </Text>
            </View>

            <ScrollView style={styles.selectedListScroll}>
              <View style={styles.selectedList}>
                {selectedEvents.map(event => (
                  <Text key={event.id} style={styles.selectedItem}>
                    • {event.emoji_type} {event.title}
                  </Text>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.modalSubtitle}>Motivo (opcional):</Text>
            
            <View style={styles.emojiGrid}>
              {CANCEL_EMOJIS.map((item) => (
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
              placeholder="Mensagem para os convidados (opcional)"
              placeholderTextColor="#666"
              value={customMessage}
              onChangeText={setCustomMessage}
              multiline
              maxLength={200}
            />

            <View style={styles.modalButtons}>
              <Pressable 
                style={styles.backModalButton}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.backModalButtonText}>Voltar</Text>
              </Pressable>
              
              <Pressable 
                style={styles.confirmButton}
                onPress={handleConfirmCancel}
                disabled={cancelling}
              >
                <Text style={styles.confirmButtonText}>
                  {cancelling ? '...' : 'Confirmar'}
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
  headerEmoji: { fontSize: 24 },
  headerTitle: { fontSize: 20, color: '#F44336', fontWeight: 'bold' },
  selectAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingHorizontal: 20,
    backgroundColor: '#1A1A2E',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  selectAllText: {
    fontSize: 16,
    color: '#FFF',
    marginLeft: 12,
    fontWeight: '600',
  },
  listContent: { padding: 16, paddingBottom: 100 },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A2E',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  eventCardSelected: {
    borderColor: '#F44336',
    backgroundColor: '#2A1A1E',
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#F44336',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxEmpty: {
    width: 20,
    height: 20,
  },
  checkboxChecked: {
    fontSize: 18,
    color: '#F44336',
    fontWeight: 'bold',
  },
  eventEmoji: { fontSize: 36, marginRight: 12 },
  eventInfo: { flex: 1 },
  eventTitle: { fontSize: 16, fontWeight: 'bold', color: '#FFF' },
  eventDetails: { flexDirection: 'row', gap: 12, marginTop: 4 },
  eventDate: { fontSize: 13, color: '#AAA' },
  eventTime: { fontSize: 13, color: '#AAA' },
  eventLocation: { fontSize: 12, color: '#888', marginTop: 4 },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    paddingBottom: 40,
    backgroundColor: '#0D0D0D',
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  cancelSelectedButton: {
    backgroundColor: '#F44336',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelSelectedButtonDisabled: {
    backgroundColor: '#444',
  },
  cancelSelectedButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 18, color: '#666' },
  // Modal styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#1A1A2E',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    maxHeight: '85%',
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  modalWarning: { fontSize: 28 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#F44336' },
  selectedListScroll: { maxHeight: 150, marginBottom: 16 },
  selectedList: { 
    backgroundColor: '#2A2A3E', 
    borderRadius: 12, 
    padding: 16,
  },
  selectedItem: { fontSize: 14, color: '#FFF', marginBottom: 6 },
  modalSubtitle: { fontSize: 14, color: '#888', marginBottom: 12 },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
  emojiButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#2A2A3E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiButtonSelected: { backgroundColor: '#4A4A6E', borderWidth: 2, borderColor: '#F44336' },
  emojiText: { fontSize: 22 },
  textInput: {
    backgroundColor: '#2A2A3E',
    borderRadius: 12,
    padding: 14,
    color: '#FFF',
    fontSize: 15,
    minHeight: 60,
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  modalButtons: { flexDirection: 'row', gap: 12 },
  backModalButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#333',
    alignItems: 'center',
  },
  backModalButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  confirmButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#F44336',
    alignItems: 'center',
  },
  confirmButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});
