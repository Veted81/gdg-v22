import { View, Text, Pressable, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSound } from '@/contexts/SoundContext';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView, Swipeable } from 'react-native-gesture-handler';

type ResponseDetail = {
  id: string;
  signal: 'green' | 'yellow' | 'red';
  reason: string | null;
  event_title: string;
  event_id: string;
  event_emoji: string;
  event_date: string;
  event_time: string | null;
  event_location: string | null;
  sender_name: string;
  sender_id: string;
  acknowledged: boolean;
  created_at: string;
};

export default function ResponsesScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const params = useLocalSearchParams();
  const filter = params.filter as string | undefined;
  
  const [responses, setResponses] = useState<ResponseDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchResponses();
  }, []);

  const fetchResponses = async () => {
    if (!user) return;
    try {
      // Buscar APENAS eventos não cancelados
      const { data: myEvents } = await supabase
        .from('events')
        .select('id, title, emoji_type, event_date, event_time, location, cancelled')
        .eq('created_by', user.id)
        .or('cancelled.eq.false,cancelled.is.null');

      if (!myEvents || myEvents.length === 0) {
        setResponses([]);
        setLoading(false);
        return;
      }

      const eventIds = myEvents.map(e => e.id);

      // Buscar respostas EXCLUINDO pending (convites ainda não respondidos)
      const { data: responsesData } = await supabase
        .from('responses')
        .select('id, signal, reason, event_id, user_id, created_at, read')
        .in('event_id', eventIds)
        .neq('signal', 'pending');

      if (!responsesData || responsesData.length === 0) {
        setResponses([]);
        setLoading(false);
        return;
      }

      const responsesWithDetails = await Promise.all(responsesData.map(async (response) => {
        const event = myEvents.find(e => e.id === response.event_id);
        
        // Buscar perfil do usuário que respondeu
        let senderName = 'Usuário';
        if (response.user_id) {
          const { data: userData, error: userError } = await supabase
            .from('profiles')
            .select('username, display_name')
            .eq('id', response.user_id)
            .single();
          
          console.log('👤 Profile resposta:', response.user_id, '→', userData, 'Erro:', userError);
          
          if (userData) {
            senderName = userData.display_name || userData.username || 'Usuário';
          }
        }

        return {
          id: response.id,
          signal: response.signal as 'green' | 'yellow' | 'red',
          reason: response.reason,
          event_id: response.event_id,
          event_title: event?.title || 'Evento',
          event_emoji: event?.emoji_type || '📅',
          event_date: event?.event_date || '',
          event_time: event?.event_time || null,
          event_location: event?.location || null,
          sender_name: senderName,
          sender_id: response.user_id,
          acknowledged: response.read === true,
          created_at: response.created_at,
        };
      }));

      // Ordenar: categoria do filtro primeiro
      const sorted = sortByFilter(responsesWithDetails, filter);
      const alreadyAcked = new Set(sorted.filter(r => r.acknowledged).map(r => r.id));
      setAcknowledgedIds(alreadyAcked);
      setResponses(sorted);
    } catch (err) {
      console.error('Erro ao buscar respostas:', err);
    } finally {
      setLoading(false);
    }
  };

  const sortByFilter = (data: ResponseDetail[], filterType?: string) => {
    // Ordenar: não lidas primeiro, depois por mais recentes
    const sortByPriority = (items: ResponseDetail[]) => {
      return [...items].sort((a, b) => {
        // Não lidas primeiro
        if (!a.acknowledged && b.acknowledged) return -1;
        if (a.acknowledged && !b.acknowledged) return 1;
        // Mais recentes primeiro
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    };
    
    if (!filterType) return sortByPriority(data);
    
    // Filtro especial para messages (só vermelhas com texto personalizado)
    if (filterType === "messages") {
      const predefined = ["work", "family", "health", "traffic", "tired", "money"];
      const filtered = data.filter(r =>
        r.signal === "red" &&
        r.reason &&
        !predefined.includes(r.reason)
      );
      return sortByPriority(filtered);
    }
    
    const signalMap: { [key: string]: string } = {
      "green": "green",
      "yellow": "yellow",
      "red": "red",
    };
    
    const targetSignal = signalMap[filterType];
    if (!targetSignal) return sortByPriority(data);
    
    // Filtrar pelo sinal - mostrar TODAS (lidas e não lidas)
    const filtered = data.filter(r => r.signal === targetSignal);
    return sortByPriority(filtered);
  };
  const deleteResponse = async (responseId: string) => {
    try {
      await supabase.from('responses').delete().eq('id', responseId);
      setResponses(responses.filter(r => r.id !== responseId));
    } catch (err) {
      console.error('Erro ao deletar:', err);
    }
  };

  const acknowledgeResponse = async (responseId: string, senderId: string, eventId: string) => {
    try {
      // Marca como lido no banco (tick azul - igual WhatsApp)
      const { error } = await supabase
        .from('responses')
        .update({ read: true })
        .eq('id', responseId);
      
      if (error) {
        console.error('Erro ao marcar como lido:', error);
        return;
      }
      
      // ENVIAR ACK para quem respondeu (vibração vai para o OUTRO celular)
      console.log('📤 Enviando ACK para quem respondeu:', senderId);
      await supabase.from('quick_messages').insert({
        event_id: eventId,
        sender_id: user?.id,
        recipient_id: senderId,
        message_type: 'ack_response',
        message_emoji: '👍',
        message_text: 'Resposta recebida!',
        read: false,
      });
      
      console.log('✅ Resposta marcada como lida (tick azul)');
      
      // Atualiza estado local após sucesso no banco
      const newAcknowledgedIds = new Set([...acknowledgedIds, responseId]);
      setAcknowledgedIds(newAcknowledgedIds);
      
      // Também atualiza a lista de responses para refletir a mudança
      const updatedResponses = responses.map(r => 
        r.id === responseId ? { ...r, acknowledged: true } : r
      );
      setResponses(updatedResponses);
      
      console.log(`OK enviado para resposta ${responseId}`);
      
      // NAVEGAÇÃO AUTOMÁTICA: Se todas as respostas estão acknowledged, volta para Home
      const allAcknowledged = updatedResponses.every(r => 
        newAcknowledgedIds.has(r.id) || r.acknowledged
      );
      
      if (allAcknowledged) {
        // Pequeno delay para o usuário ver o feedback visual
        setTimeout(() => {
          router.replace('/');
        }, 500);
      }
    } catch (err) {
      console.error('Erro:', err);
    }
  };

  const getCardColor = (signal: string) => {
    if (signal === 'green') return '#2E7D32';
    if (signal === 'yellow') return '#F9A825';
    return '#C62828';
  };

  const getEmoji = (signal: string, reason: string | null) => {
    if (signal === 'green') return '👍';
    if (signal === 'yellow') { if (reason) { const emojis = ['🚗','💼','👨‍👩‍👧','🤒','😴','💰','🌧️','📅','🚧','🏠','📱','🍽️','🚿','🐕']; for (const e of emojis) { if (reason.includes(e)) return e; } } return '🤔'; }
    if (reason) {
      const emojiMap: { [key: string]: string } = {
        'work': '💼',
        'family': '👨‍👩‍👧',
        'health': '🏥',
        'traffic': '🚗',
        'tired': '😴',
        'money': '💰',
      };
      if (emojiMap[reason]) return emojiMap[reason];
      return null;
    }
    return '👎';
  };

  const getReasonText = (reason: string | null) => {
    if (!reason) return null;
    const predefined = ['work', 'family', 'health', 'traffic', 'tired', 'money'];
    if (predefined.includes(reason)) return null;
    return reason;
  };

  const renderRightActions = (responseId: string) => (
    <Pressable
      onPress={() => deleteResponse(responseId)}
      style={styles.swipeDelete}
    >
      <Text style={styles.swipeDeleteText}>🗑️</Text>
    </Pressable>
  );

  const renderResponse = ({ item }: { item: ResponseDetail }) => {
    const isAcknowledged = acknowledgedIds.has(item.id);
    
    return (
      <Swipeable renderRightActions={() => renderRightActions(item.id)}>
        <View style={[styles.card, { backgroundColor: getCardColor(item.signal) }]}>
          <Pressable onPress={() => deleteResponse(item.id)} style={styles.deleteButton}>
            <Text style={styles.deleteButtonText}>✕</Text>
          </Pressable>
          
          <View style={styles.cardHeader}>
            <Text style={styles.cardEmoji}>{item.event_emoji}</Text>
            <Text style={styles.cardTitle}>{item.event_title}</Text>
          </View>
          
          <View style={styles.eventDetails}>
            <View style={styles.detailRow}>
              <Text style={styles.detailIcon}>📅</Text>
              <Text style={styles.detailText}>{item.event_date}</Text>
              {item.event_time && (
                <>
                  <Text style={styles.detailIcon}> 🕐</Text>
                  <Text style={styles.detailText}>{item.event_time}</Text>
                </>
              )}
            </View>
            {item.event_location ? (
              <View style={styles.detailRow}>
                <Text style={styles.detailIcon}>📍</Text>
                <Text style={styles.detailText}>{item.event_location}</Text>
              </View>
            ) : null}
          </View>
          
          <View style={styles.cardBody}>
            <Text style={styles.cardName}>{item.sender_name}</Text>
            {getEmoji(item.signal, item.reason) && (
              <Text style={styles.responseEmoji}>{getEmoji(item.signal, item.reason)}</Text>
            )}
          </View>
          
          {getReasonText(item.reason) && (
            <Text style={styles.reasonText}>"{getReasonText(item.reason)}"</Text>
          )}
          
          {/* Botão OK com ticks azuis */}
          <Pressable
            style={[
              styles.okButton,
              isAcknowledged && styles.okButtonAcknowledged
            ]}
            onPress={() => acknowledgeResponse(item.id, item.sender_id, item.event_id)}
            disabled={isAcknowledged}
          >
            {isAcknowledged ? (
              <View style={styles.tickContainer}>
                <Text style={styles.blueTicks}>✓✓</Text>
              </View>
            ) : (
              <Text style={styles.okButtonText}>OK</Text>
            )}
          </Pressable>
        </View>
      </Swipeable>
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
    <GestureHandlerRootView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </Pressable>
        
        <Text style={styles.headerTitle}>{t('responses')}</Text>
        
        <Pressable onPress={() => router.back()} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </Pressable>
      </View>

      {responses.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>{t('noResponsesYet')}</Text>
        </View>
      ) : (
        <FlatList
          data={responses}
          renderItem={renderResponse}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}
    </GestureHandlerRootView>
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
    backgroundColor: '#1A1A1A'
  },
  backButton: { padding: 8 },
  backButtonText: { fontSize: 28, color: '#FFF', fontWeight: 'bold' },
  headerTitle: { fontSize: 20, color: '#FFF', fontWeight: 'bold' },
  closeButton: { padding: 8 },
  closeButtonText: { fontSize: 24, color: '#FFF', fontWeight: 'bold' },
  listContent: { padding: 16 },
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    position: 'relative'
  },
  deleteButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 14,
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10
  },
  deleteButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  cardEmoji: { fontSize: 24 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: '#FFF', flex: 1 },
  eventDetails: { backgroundColor: 'rgba(0,0,0,0.15)', borderRadius: 8, padding: 10, marginBottom: 10, gap: 4 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailIcon: { fontSize: 12 },
  detailText: { fontSize: 13, color: 'rgba(255,255,255,0.9)', marginRight: 10 },
  cardBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardName: { fontSize: 16, color: 'rgba(255,255,255,0.9)' },
  responseEmoji: { fontSize: 32 },
  reasonText: {
    fontSize: 14,
    color: '#FFF',
    marginTop: 10,
    fontStyle: 'italic',
    backgroundColor: 'rgba(0,0,0,0.2)',
    padding: 10,
    borderRadius: 8,
  },
  okButton: {
    marginTop: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
    alignSelf: 'flex-end',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  okButtonAcknowledged: {
    backgroundColor: 'rgba(255,255,255,0.4)',
    borderColor: '#FFF',
  },
  okButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  okButtonTextAcknowledged: {
    color: '#FFF',
  },
  tickContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  blueTicks: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: 'bold',
  },
  swipeDelete: {
    backgroundColor: '#F44336',
    justifyContent: 'center',
    alignItems: 'center',
    width: 80,
    marginBottom: 12,
    borderRadius: 16,
  },
  swipeDeleteText: { fontSize: 28 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 18, color: '#666' },
});
