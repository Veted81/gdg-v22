import { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList, ActivityIndicator, Modal, TextInput, KeyboardAvoidingView, Platform, Alert, ScrollView } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { ArrowLeft, Send, X } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

type Message = {
  id: string;
  event_id: string;
  event_title: string;
  event_emoji: string;
  reason: string;
  sender_id: string;
  sender_name: string;
  created_at: string;
  type: 'decline' | 'quick';
  message_type?: string; // Para identificar "want_to_talk"
};

export default function MessagesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialCount, setInitialCount] = useState(0);
  
  // Estados para resposta/chat
  const [showReplyModal, setShowReplyModal] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [sending, setSending] = useState(false);

  // Abrir modal de resposta
  const openReplyModal = (message: Message) => {
    setReplyingTo(message);
    setReplyText('');
    setShowReplyModal(true);
  };

  // Enviar resposta
  // Estado para histórico de chat
  const [chatHistory, setChatHistory] = useState<{id: string, text: string, fromMe: boolean, time: string}[]>([]);
  const [showDeclineOptions, setShowDeclineOptions] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);

  // Auto-scroll quando novas mensagens chegam
  useEffect(() => {
    if (chatHistory.length > 0 && scrollViewRef.current) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [chatHistory]);

  // Emojis para recusar conversa
  const DECLINE_EMOJIS = [
    { emoji: '🙏', text: 'Agora não posso' },
    { emoji: '⏰', text: 'Depois conversamos' },
    { emoji: '📵', text: 'Estou ocupado' },
    { emoji: '😴', text: 'Vou descansar' },
    { emoji: '🏃', text: 'Estou correndo' },
  ];

  const sendReply = async () => {
    if (!replyingTo || !replyText.trim() || !user) return;
    
    setSending(true);
    try {
      const messageData: any = {
        sender_id: user.id,
        recipient_id: replyingTo.sender_id,
        message_type: 'reply',
        message_emoji: '💬',
        message_text: replyText.trim(),
        read: false,
      };
      if (replyingTo.event_id) messageData.event_id = replyingTo.event_id;
      
      const { error } = await supabase.from('quick_messages').insert(messageData);
      
      if (!error) {
        // Marcar mensagem original como lida (só na primeira vez)
        if (replyingTo.type === 'quick' && chatHistory.length === 0) {
          await supabase
            .from('quick_messages')
            .update({ read: true })
            .eq('id', replyingTo.id);
          
          // Remover da lista de mensagens pendentes
          setMessages(prev => prev.filter(m => m.id !== replyingTo.id));
        }
        
        // Adicionar ao histórico do chat (NÃO FECHAR)
        setChatHistory(prev => [...prev, {
          id: Date.now().toString(),
          text: replyText.trim(),
          fromMe: true,
          time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        }]);
        
        // Limpar campo de texto mas MANTER CHAT ABERTO
        setReplyText('');
      } else {
        Alert.alert('❌', 'Erro ao enviar');
      }
    } catch (err) {
      console.error('Erro ao enviar resposta:', err);
      Alert.alert('❌', 'Erro ao enviar');
    } finally {
      setSending(false);
    }
  };

  // Recusar conversa com emoji
  const declineChat = async (emoji: string, text: string) => {
    if (!replyingTo || !user) return;
    
    try {
      const messageData: any = {
        sender_id: user.id,
        recipient_id: replyingTo.sender_id,
        message_type: 'decline_chat',
        message_emoji: emoji,
        message_text: text,
        read: false,
      };
      if (replyingTo.event_id) messageData.event_id = replyingTo.event_id;
      
      await supabase.from('quick_messages').insert(messageData);
      
      // Marcar original como lida
      if (replyingTo.type === 'quick') {
        await supabase
          .from('quick_messages')
          .update({ read: true })
          .eq('id', replyingTo.id);
      }
      
      // Remover e fechar
      setMessages(prev => prev.filter(m => m.id !== replyingTo.id));
      closeChat();
      
      // Se era a última, voltar
      if (messages.length <= 1) {
        router.replace('/');
      }
    } catch (err) {
      console.error('Erro ao recusar:', err);
    }
  };

  // Fechar chat e limpar estados
  const closeChat = () => {
    setShowReplyModal(false);
    setReplyingTo(null);
    setReplyText('');
    setChatHistory([]);
    setShowDeclineOptions(false);
  };

  // REALTIME: Escutar mensagens enquanto chat está aberto
  useEffect(() => {
    if (!showReplyModal || !replyingTo || !user) return;
    
    console.log('📡 Chat aberto - iniciando listener para:', replyingTo.sender_id);
    
    const channel = supabase
      .channel('chat-messages-' + replyingTo.sender_id)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'quick_messages',
          filter: `recipient_id=eq.${user.id}`,
        },
        async (payload) => {
          const msg = payload.new as any;
          
          // Só processar se for do usuário com quem estou conversando
          if (msg.sender_id !== replyingTo.sender_id) {
            console.log('📩 Mensagem de outro usuário, ignorando');
            return;
          }
          
          // Ignorar ACKs
          if (msg.message_type?.startsWith('ack_')) {
            console.log('📩 ACK recebido, ignorando no chat');
            return;
          }
          
          console.log('📩 Nova mensagem no chat:', msg.message_text);
          
          // Adicionar ao histórico do chat
          setChatHistory(prev => [...prev, {
            id: msg.id,
            text: msg.message_text || msg.message_emoji || '💬',
            fromMe: false,
            time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
          }]);
          
          // Marcar como lida automaticamente (já estou no chat)
          await supabase
            .from('quick_messages')
            .update({ read: true })
            .eq('id', msg.id);
        }
      )
      .subscribe();
    
    return () => {
      console.log('📡 Fechando listener do chat');
      supabase.removeChannel(channel);
    };
  }, [showReplyModal, replyingTo, user]);

  // CORREÇÃO: OK envia notificação de volta para o remetente
  // Para "want_to_talk", abre chat direto
  const handleOkPress = async (messageId: string, type: 'decline' | 'quick', senderId: string, eventId: string, messageType?: string) => {
    try {
      // Se é "quero conversar", abrir chat direto ao invés de só dar OK
      if (messageType === 'want_to_talk') {
        // Encontrar a mensagem para abrir chat
        const msg = messages.find(m => m.id === messageId);
        if (msg) {
          openReplyModal(msg);
          return; // Não faz mais nada, deixa o usuário responder
        }
      }
      
      if (type === 'decline') {
        // Marcar resposta como lida
        await supabase
          .from('responses')
          .update({ read: true })
          .eq('id', messageId);
        
        // ENVIAR ACK de volta para quem recusou (o senderId aqui é quem recusou)
        console.log('📤 Enviando ACK de volta para:', senderId);
        const ackData: any = {
          sender_id: user?.id,
          recipient_id: senderId,
          message_type: 'ack_decline',
          message_emoji: '👍',
          message_text: 'OK, entendido!',
          read: false,
        };
        if (eventId) ackData.event_id = eventId;
        await supabase.from('quick_messages').insert(ackData);
        
      } else {
        // Buscar quem enviou a quick message antes de marcar como lida
        const { data: qm } = await supabase
          .from('quick_messages')
          .select('sender_id, event_id')
          .eq('id', messageId)
          .single();
        
        // Marcar quick message como lida
        await supabase
          .from('quick_messages')
          .update({ read: true })
          .eq('id', messageId);
        
        // ENVIAR ACK de volta para o remetente original
        if (qm) {
          console.log('📤 Enviando ACK de volta para:', qm.sender_id);
          const ackData: any = {
            sender_id: user?.id,
            recipient_id: qm.sender_id,
            message_type: 'ack_quick',
            message_emoji: '👍',
            message_text: 'OK, entendido!',
            read: false,
          };
          if (qm.event_id) ackData.event_id = qm.event_id;
          await supabase.from('quick_messages').insert(ackData);
        }
      }
      
      // Remover da lista local
      const updatedMessages = messages.filter(m => m.id !== messageId);
      setMessages(updatedMessages);
      
      // CORREÇÃO: Se era a última mensagem (ou única), voltar para home automaticamente
      if (updatedMessages.length === 0) {
        console.log('📬 Última mensagem lida, voltando para home...');
        router.replace('/');
      }
    } catch (err) {
      console.error('Erro ao marcar como lida:', err);
    }
  };

  const fetchMessages = useCallback(async () => {
    if (!user) return;
    
    try {
      const allMessages: Message[] = [];
      
      // 1. Buscar mensagens de RECUSA (alguém disse não ao meu evento)
      const { data: myEvents } = await supabase
        .from('events')
        .select('id, title, emoji_type')
        .eq('created_by', user.id);

      if (myEvents && myEvents.length > 0) {
        const eventIds = myEvents.map(e => e.id);

        // Buscar respostas com motivo escrito e não lidas
        const { data: responses } = await supabase
          .from('responses')
          .select('id, event_id, reason, user_id, created_at, read')
          .in('event_id', eventIds)
          .eq('signal', 'red')
          .not('reason', 'is', null)
          .order('created_at', { ascending: false });

        if (responses && responses.length > 0) {
          // Filtrar apenas mensagens escritas (não os motivos predefinidos) e não lidas
          const predefinidos = ['work', 'family', 'health', 'traffic', 'tired', 'money', 'other', 'none'];
          const mensagensEscritas = responses.filter(r => 
            r.reason && 
            !predefinidos.includes(r.reason) &&
            r.read !== true
          );

          // Buscar nome dos remetentes
          for (const response of mensagensEscritas) {
            const event = myEvents.find(e => e.id === response.event_id);
            
            const { data: profile } = await supabase
              .from('profiles')
              .select('display_name, username')
              .eq('id', response.user_id)
              .single();

            allMessages.push({
              id: response.id,
              event_id: response.event_id,
              event_title: event?.title || 'Evento',
              event_emoji: event?.emoji_type || '📅',
              reason: response.reason,
              sender_id: response.user_id,
              sender_name: profile?.display_name || profile?.username || 'Alguém',
              created_at: response.created_at,
              type: 'decline',
            });
          }
        }
      }

      // 2. Buscar QUICK MESSAGES recebidas (não lidas, excluindo ACKs)
      const { data: quickMessages } = await supabase
        .from('quick_messages')
        .select('id, event_id, sender_id, message_emoji, message_text, message_type, created_at')
        .eq('recipient_id', user.id)
        .eq('read', false)
        .not('message_type', 'like', 'ack_%')
        .order('created_at', { ascending: false });

      if (quickMessages && quickMessages.length > 0) {
        for (const qm of quickMessages) {
          const { data: sender } = await supabase
            .from('profiles')
            .select('display_name, username')
            .eq('id', qm.sender_id)
            .single();

          // Buscar evento apenas se tiver event_id
          let eventTitle = 'Mensagem Direta';
          let eventEmoji = '💬';
          
          if (qm.event_id) {
            const { data: event } = await supabase
              .from('events')
              .select('title, emoji_type')
              .eq('id', qm.event_id)
              .single();
            
            if (event) {
              eventTitle = event.title;
              eventEmoji = event.emoji_type;
            }
          }

          allMessages.push({
            id: qm.id,
            event_id: qm.event_id,
            event_title: eventTitle,
            event_emoji: eventEmoji,
            reason: `${qm.message_emoji} ${qm.message_text}`,
            sender_id: qm.sender_id,
            sender_name: sender?.display_name || sender?.username || 'Alguém',
            created_at: qm.created_at,
            type: 'quick',
            message_type: qm.message_type,
          });
        }
      }

      // Ordenar por data (mais recentes primeiro)
      allMessages.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      setMessages(allMessages);
      setInitialCount(allMessages.length);
      
      console.log('📬 Mensagens carregadas:', allMessages.length);

    } catch (err) {
      console.error('Erro ao buscar mensagens:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      fetchMessages();
    }, [fetchMessages])
  );

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  const renderMessage = ({ item }: { item: Message }) => {
    // Determinar ícone: ✏️ para "want_to_talk", 📬 para outras quick, 🚫 para decline
    const getIcon = () => {
      if (item.message_type === 'want_to_talk') return '✏️';
      if (item.type === 'quick') return '📬';
      return '🚫';
    };
    
    // Quick messages podem ser respondidas
    const canReply = item.type === 'quick';
    
    return (
      <View style={styles.messageCard}>
        <View style={styles.messageHeader}>
          <Text style={styles.eventEmoji}>{item.event_emoji}</Text>
          <View style={styles.messageInfo}>
            <Text style={styles.eventTitle}>{item.event_title}</Text>
            <Text style={[styles.senderName, { color: item.type === 'quick' ? '#4CAF50' : '#F44336' }]}>
              {getIcon()} {item.sender_name}
            </Text>
          </View>
        </View>
        <Text style={styles.messageText}>{item.reason}</Text>
        <View style={styles.messageFooter}>
          <Text style={styles.messageDate}>{formatDate(item.created_at)}</Text>
          <View style={styles.buttonRow}>
            {canReply && (
              <Pressable 
                onPress={() => openReplyModal(item)} 
                style={styles.replyButton}
              >
                <Text style={styles.replyButtonText}>💬 Responder</Text>
              </Pressable>
            )}
            <Pressable 
              onPress={() => handleOkPress(item.id, item.type, item.sender_id, item.event_id, item.message_type)} 
              style={[styles.okButton, item.message_type === 'want_to_talk' && styles.chatButton]}
            >
              <Text style={styles.okButtonText}>
                {item.message_type === 'want_to_talk' ? '💬 Conversar' : 'OK ✓'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Modal de Chat */}
      <Modal visible={showReplyModal} transparent animationType="slide">
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.chatModalOverlay}
        >
          <View style={styles.chatModal}>
            {/* Header do Chat */}
            <View style={styles.chatHeader}>
              <Pressable onPress={closeChat} style={styles.chatBackButton}>
                <ArrowLeft size={24} color="#FFF" />
              </Pressable>
              <View style={styles.chatHeaderInfo}>
                <Text style={styles.chatHeaderName}>{replyingTo?.sender_name}</Text>
                <Text style={styles.chatHeaderStatus}>💬 Chat</Text>
              </View>
              <Pressable onPress={() => setShowDeclineOptions(!showDeclineOptions)} style={styles.chatDeclineButton}>
                <Text style={styles.chatDeclineIcon}>✋</Text>
              </Pressable>
            </View>
            
            {/* Opções de Recusar */}
            {showDeclineOptions && (
              <View style={styles.declineOptions}>
                <Text style={styles.declineTitle}>Não pode conversar agora?</Text>
                <View style={styles.declineEmojis}>
                  {DECLINE_EMOJIS.map((item, index) => (
                    <Pressable 
                      key={index}
                      style={styles.declineEmojiButton}
                      onPress={() => declineChat(item.emoji, item.text)}
                    >
                      <Text style={styles.declineEmoji}>{item.emoji}</Text>
                      <Text style={styles.declineEmojiText}>{item.text}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            
            {/* Área de Mensagens */}
            <ScrollView 
              ref={scrollViewRef}
              style={styles.chatMessages} 
              contentContainerStyle={styles.chatMessagesContent}
              onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
            >
              {/* Mensagem Original */}
              {replyingTo && (
                <View style={styles.chatBubbleReceived}>
                  <Text style={styles.chatBubbleText}>{replyingTo.reason}</Text>
                  <Text style={styles.chatBubbleTime}>{formatDate(replyingTo.created_at)}</Text>
                </View>
              )}
              
              {/* Histórico do Chat */}
              {chatHistory.map((msg) => (
                <View 
                  key={msg.id} 
                  style={msg.fromMe ? styles.chatBubbleSent : styles.chatBubbleReceived}
                >
                  <Text style={styles.chatBubbleText}>{msg.text}</Text>
                  <Text style={styles.chatBubbleTime}>{msg.time}</Text>
                </View>
              ))}
            </ScrollView>
            
            {/* Input de Mensagem */}
            <View style={styles.chatInputContainer}>
              <TextInput
                style={styles.chatInput}
                placeholder="Digite sua mensagem..."
                placeholderTextColor="#666"
                value={replyText}
                onChangeText={setReplyText}
                multiline
                maxLength={500}
              />
              <Pressable 
                style={[styles.chatSendButton, (!replyText.trim() || sending) && styles.chatSendButtonDisabled]}
                onPress={sendReply}
                disabled={!replyText.trim() || sending}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Send size={22} color="#FFF" />
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color="#FFF" />
        </Pressable>
        <Text style={styles.headerTitle}>📬 Mensagens ({messages.length})</Text>
        <View style={styles.placeholder} />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#FFC107" />
        </View>
      ) : messages.length === 0 ? (
        <View style={styles.centerContainer}>
          <Text style={styles.emptyEmoji}>📭</Text>
          <Text style={styles.emptyTitle}>Nenhuma mensagem</Text>
          <Text style={styles.emptySubtitle}>Quando alguém enviar uma mensagem rápida ou um motivo escrito, aparecerá aqui</Text>
        </View>
      ) : (
        <>
          <FlatList
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => `${item.type}-${item.id}`}
            contentContainerStyle={styles.listContainer}
            showsVerticalScrollIndicator={false}
          />
          {messages.length > 1 && (
            <View style={styles.hintContainer}>
              <Text style={styles.hintText}>
                Dê OK em todas ou use ← para voltar
              </Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 60, paddingHorizontal: 20, paddingBottom: 20 },
  backButton: { padding: 8 },
  headerTitle: { color: '#FFF', fontSize: 20, fontWeight: 'bold' },
  placeholder: { width: 40 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyEmoji: { fontSize: 64, marginBottom: 16 },
  emptyTitle: { color: '#FFF', fontSize: 20, fontWeight: 'bold', marginBottom: 8 },
  emptySubtitle: { color: '#888', fontSize: 14, textAlign: 'center' },
  listContainer: { padding: 20, paddingBottom: 100 },
  messageCard: { backgroundColor: '#1a1a2e', borderRadius: 16, padding: 16, marginBottom: 12 },
  messageHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  eventEmoji: { fontSize: 32, marginRight: 12 },
  messageInfo: { flex: 1 },
  eventTitle: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  senderName: { fontSize: 14, marginTop: 2 },
  messageText: { color: '#FFF', fontSize: 15, lineHeight: 22, backgroundColor: '#2a2a3e', padding: 12, borderRadius: 8, marginBottom: 8 },
  messageDate: { color: '#666', fontSize: 12 },
  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  okButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  okButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  hintContainer: {
    position: 'absolute',
    bottom: 30,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  hintText: {
    color: '#666',
    fontSize: 13,
    fontStyle: 'italic',
  },
  // Novos estilos para resposta
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  replyButton: {
    backgroundColor: '#1a1a2e',
    borderWidth: 1,
    borderColor: '#4CAF50',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  replyButtonText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  replyModal: {
    backgroundColor: '#1A1A1A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 40,
  },
  replyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  replyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFF',
  },
  replyingToBox: {
    backgroundColor: '#2A2A2A',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#4CAF50',
  },
  replyingToLabel: {
    fontSize: 12,
    color: '#4CAF50',
    marginBottom: 4,
  },
  replyingToText: {
    fontSize: 14,
    color: '#AAA',
  },
  replyInput: {
    backgroundColor: '#2A2A2A',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#FFF',
    minHeight: 100,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  replyActions: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: '#333',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#888',
    fontSize: 16,
    fontWeight: '600',
  },
  sendButton: {
    flex: 1,
    backgroundColor: '#4CAF50',
    padding: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#333',
    opacity: 0.5,
  },
  sendButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  chatButton: {
    backgroundColor: '#2196F3',
  },
  // Chat styles
  chatModalOverlay: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  chatModal: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 50,
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: '#1A1A1A',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  chatBackButton: {
    padding: 8,
  },
  chatHeaderInfo: {
    flex: 1,
    marginLeft: 12,
  },
  chatHeaderName: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  chatHeaderStatus: {
    color: '#4CAF50',
    fontSize: 12,
  },
  chatDeclineButton: {
    padding: 8,
  },
  chatDeclineIcon: {
    fontSize: 24,
  },
  declineOptions: {
    backgroundColor: '#1A1A1A',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  declineTitle: {
    color: '#888',
    fontSize: 14,
    marginBottom: 12,
    textAlign: 'center',
  },
  declineEmojis: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  declineEmojiButton: {
    backgroundColor: '#2A2A2A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  declineEmoji: {
    fontSize: 16,
  },
  declineEmojiText: {
    color: '#FFF',
    fontSize: 12,
  },
  chatMessages: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  chatMessagesContent: {
    padding: 16,
    paddingBottom: 20,
  },
  chatBubbleReceived: {
    backgroundColor: '#2A2A2A',
    padding: 12,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    marginBottom: 8,
    maxWidth: '80%',
    alignSelf: 'flex-start',
  },
  chatBubbleSent: {
    backgroundColor: '#4CAF50',
    padding: 12,
    borderRadius: 16,
    borderTopRightRadius: 4,
    marginBottom: 8,
    maxWidth: '80%',
    alignSelf: 'flex-end',
  },
  chatBubbleText: {
    color: '#FFF',
    fontSize: 15,
    lineHeight: 20,
  },
  chatBubbleTime: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 10,
    marginTop: 4,
    textAlign: 'right',
  },
  chatInputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 12,
    backgroundColor: '#1A1A1A',
    borderTopWidth: 1,
    borderTopColor: '#333',
    gap: 12,
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#2A2A2A',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    color: '#FFF',
    maxHeight: 100,
  },
  chatSendButton: {
    backgroundColor: '#4CAF50',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatSendButtonDisabled: {
    backgroundColor: '#333',
  },
});
