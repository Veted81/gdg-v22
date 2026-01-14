import { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Modal, TextInput, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from "@/contexts/LanguageContext";

type Event = { id: string; title: string; emoji_type: string; event_date: string; event_time: string | null; link_code: string; created_by: string; creator_name?: string; current_signal?: string; medical_context?: string | null; };

const MOTIVOS = [
  { key: 'work', emoji: '💼', label: 'Trabalho' },
  { key: 'family', emoji: '👨‍👩‍👧', label: 'Família' },
  { key: 'health', emoji: '🏥', label: 'Saúde' },
  { key: 'traffic', emoji: '🚗', label: 'Trânsito' },
  { key: 'tired', emoji: '😴', label: 'Cansaço' },
  { key: 'money', emoji: '💰', label: 'Financeiro' },
];

function SignalButton({ type, onPress, disabled, medicalCross }: { type: 'go' | 'maybe' | 'nogo'; onPress: () => void; disabled?: boolean; medicalCross?: boolean }) {
  const config = { go: { colors: ['#66BB6A', '#4CAF50', '#43A047'], label: 'GO', emoji: '🟢' }, maybe: { colors: ['#FFEE58', '#FFC107', '#FFB300'], label: 'MAYBE', emoji: '🟡' }, nogo: { colors: ['#EF5350', '#F44336', '#E53935'], label: 'NO GO', emoji: '🔴' } }[type];

  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.8} style={[styles.signalButton, disabled && styles.signalButtonDisabled]}>
      <LinearGradient colors={config.colors as [string, string, string]} style={styles.signalGradient}>
        {medicalCross && (
          <View style={styles.medicalCrossOnButton}>
            <Text style={styles.medicalCrossText}>✚</Text>
          </View>
        )}
        <Text style={styles.signalEmoji}>{config.emoji}</Text>
        <Text style={[styles.signalLabel, type !== 'maybe' && styles.signalLabelLight]}>{config.label}</Text>
      </LinearGradient>
    </TouchableOpacity>
  );
}

export default function RespondScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [events, setEvents] = useState<Event[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState(false);
  
  const [showNoGoConfirm, setShowNoGoConfirm] = useState(false);
  const [noGoCountdown, setNoGoCountdown] = useState(8);
  const [showMotivos, setShowMotivos] = useState(false);
  const [showOutroInput, setShowOutroInput] = useState(false);
  const [outroText, setOutroText] = useState('');
  const [pendingEventId, setPendingEventId] = useState<string | null>(null);
  const [showMyAnswers, setShowMyAnswers] = useState(false);
  const [myAnswers, setMyAnswers] = useState<any[]>([]);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => { if (user) fetchPendingEvents(); }, [user]);

  useEffect(() => {
    if (showNoGoConfirm && noGoCountdown > 0) {
      countdownRef.current = setTimeout(() => {
        setNoGoCountdown(prev => prev - 1);
      }, 1000);
    }
    return () => {
      if (countdownRef.current) clearTimeout(countdownRef.current);
    };
  }, [showNoGoConfirm, noGoCountdown]);

  const fetchMyAnswers = async () => {
    if (!user) return;
    try {
      const { data: responses } = await supabase
        .from("responses")
        .select("id, signal, reason, event_id, created_at, read")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      
      if (!responses || responses.length === 0) {
        setMyAnswers([]);
        return;
      }
      
      const eventIds = responses.map(r => r.event_id);
      const { data: events } = await supabase
        .from("events")
        .select("id, title, emoji_type, event_date, created_by")
        .in("id", eventIds);
      
      const answersWithDetails = await Promise.all(responses.map(async (response) => {
        const event = events?.find(e => e.id === response.event_id);
        const { data: creator } = await supabase
          .from("profiles")
          .select("display_name, username")
          .eq("id", event?.created_by || "")
          .single();
        
        return {
          id: response.id,
          signal: response.signal,
          reason: response.reason,
          event_title: event?.title || "Evento",
          event_emoji: event?.emoji_type || "📅",
          event_date: event?.event_date || "",
          creator_name: creator?.display_name || creator?.username || "Anfitrião",
          seen: response.read === true,
          created_at: response.created_at,
        };
      }));
      
      setMyAnswers(answersWithDetails);
    } catch (err) {
      console.error("Erro ao buscar respostas:", err);
    }
  };
  const fetchPendingEvents = async () => {
    if (!user) return;
    try {
      const today = new Date().toISOString().split('T')[0];
      
      // Buscar convites onde EU fui convidado - NÃO mostra apenas os VERMELHOS (recusados)
      const { data: myResponses } = await supabase
        .from('responses')
        .select('event_id, signal')
        .eq('user_id', user.id)
        .in('signal', ['pending', 'yellow', 'green']);
      
      if (!myResponses || myResponses.length === 0) {
        setEvents([]);
        setLoading(false);
        return;
      }
      
      const myEventIds = myResponses.map(r => r.event_id);
      
      // Buscar detalhes dos eventos (não cancelados e futuros)
      const { data: eventsData } = await supabase
        .from('events')
        .select('*')
        .in('id', myEventIds)
        .gte('event_date', today)
        .or('cancelled.eq.false,cancelled.is.null')
        .order('event_date', { ascending: true });

      if (!eventsData || eventsData.length === 0) { 
        setEvents([]);
        setLoading(false); 
        return; 
      }

      const eventsWithCreator = await Promise.all(eventsData.map(async (event) => {
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('display_name, username')
          .eq('id', event.created_by)
          .single();
        
        console.log('👤 Profile do criador:', event.created_by, '→', profile, 'Erro:', profileError);
        
        const myResponse = myResponses.find(r => r.event_id === event.id);
        
        return {
          ...event,
          creator_name: profile?.display_name || profile?.username || 'Alguém',
          current_signal: myResponse?.signal || 'pending',
        };
      }));

      setEvents(eventsWithCreator);
    } catch (err) { 
      console.error('Erro:', err); 
    } finally { 
      setLoading(false); 
    }
  };

  const goHome = () => {
    router.replace('/');
  };

  const handleNoGoPress = () => {
    const eventToRespond = events[currentIndex];
    if (!eventToRespond) return;
    setPendingEventId(eventToRespond.id);
    setShowNoGoConfirm(true);
    setNoGoCountdown(8);
  };

  const handleNoGoCancel = () => {
    setShowNoGoConfirm(false);
    setNoGoCountdown(8);
    setPendingEventId(null);
    if (countdownRef.current) clearTimeout(countdownRef.current);
  };

  const handleNoGoConfirm = () => {
    setShowNoGoConfirm(false);
    setShowMotivos(true);
    if (countdownRef.current) clearTimeout(countdownRef.current);
  };

  const handleMotivoSelect = async (motivo: string) => {
    if (motivo === 'other') {
      setShowMotivos(false);
      setShowOutroInput(true);
      setOutroText('');
    } else {
      setShowMotivos(false);
      await saveNoGoResponse(motivo);
    }
  };

  const handleOutroSubmit = async () => {
    setShowOutroInput(false);
    await saveNoGoResponse(outroText || 'other');
  };

  const handleOutroCancel = () => {
    setShowOutroInput(false);
    setOutroText('');
    setShowMotivos(true);
  };

  const handleSkipMotivo = async () => {
    setShowMotivos(false);
    await saveNoGoResponse(undefined);
  };

  const saveNoGoResponse = async (motivo?: string) => {
    if (!user || !pendingEventId) {
      goHome();
      return;
    }
    
    try {
      // UPDATE: Atualizar o convite pendente ao invés de criar novo
      // IMPORTANTE: Resetar read para false para que host veja a nova resposta
      await supabase
        .from('responses')
        .update({ 
          signal: 'red', 
          reason: motivo || null,
          read: false,
          updated_at: new Date().toISOString(),
        })
        .eq('event_id', pendingEventId)
        .eq('user_id', user.id);
    } catch (err) { 
      console.error('Erro:', err); 
    }
    
    // SEMPRE volta pra home
    goHome();
  };

  const saveResponse = async (signal: 'green' | 'yellow') => {
    if (!user || events.length === 0 || responding) return;
    
    const eventToRespond = events[currentIndex];
    if (!eventToRespond) return;
    
    setResponding(true);
    
    try {
      // UPDATE: Atualizar o convite pendente ao invés de criar novo
      // IMPORTANTE: Resetar read para false para que host veja a nova resposta
      await supabase
        .from('responses')
        .update({ 
          signal,
          read: false,
          updated_at: new Date().toISOString(),
        })
        .eq('event_id', eventToRespond.id)
        .eq('user_id', user.id);
      
      // Criar notificação para o HOST ver que eu aceitei/estou pensando
      if (signal === 'green' || signal === 'yellow') {
        console.log('📤 Criando notificação para host:', eventToRespond.created_by);
        await supabase.from('host_notifications').insert({
          event_id: eventToRespond.id,
          host_id: eventToRespond.created_by,
          type: signal,
          emoji: signal === 'green' ? '✓' : '⏰',
          target_user_id: user.id, // EU sou quem aceitou
          message: null,
          created_at: new Date().toISOString(),
        });
      }
    } catch (err) { 
      console.error('Erro:', err); 
    }
    
    // SEMPRE volta pra home
    goHome();
  };

  const handleResponse = (signal: 'green' | 'yellow' | 'red') => {
    if (signal === 'red') {
      handleNoGoPress();
    } else {
      saveResponse(signal);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', weekday: 'short' });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FFC107" />
        <Text style={styles.loadingText}>Carregando eventos...</Text>
      </View>
    );
  }

  if (events.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyEmoji}>✅</Text>
        <Text style={styles.emptyTitle}>Tudo respondido!</Text>
        <Pressable style={styles.backHomeButton} onPress={goHome}>
          <Text style={styles.backHomeText}>Voltar</Text>
        </Pressable>
      </View>
    );
  }

  const currentEvent = events[currentIndex];
  
  if (!currentEvent) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyEmoji}>✅</Text>
        <Text style={styles.emptyTitle}>Tudo respondido!</Text>
        <Pressable style={styles.backHomeButton} onPress={goHome}>
          <Text style={styles.backHomeText}>Voltar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Modal de Confirmação NO GO */}
      <Modal visible={showNoGoConfirm} transparent animationType="none">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalEmoji}>🔴</Text>
            <Text style={styles.modalTitle}>Confirma que não vai?</Text>
            <Text style={styles.modalCountdown}>{noGoCountdown}</Text>
            <View style={styles.modalButtons}>
              <Pressable style={styles.modalCancelButton} onPress={handleNoGoCancel}>
                <Text style={styles.modalCancelText}>Voltar</Text>
              </Pressable>
              <Pressable style={styles.modalConfirmButton} onPress={handleNoGoConfirm}>
                <Text style={styles.modalConfirmText}>Confirmar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal de Motivos */}
      <Modal visible={showMotivos} transparent animationType="none">
        <View style={styles.modalOverlay}>
          <View style={styles.motivosContent}>
            <Text style={styles.motivosTitle}>Quer informar o motivo?</Text>
            <Text style={styles.motivosSubtitle}>(opcional)</Text>
            
            <View style={styles.motivosGrid}>
              {MOTIVOS.map((m) => (
                <Pressable key={m.key} style={styles.motivoButton} onPress={() => handleMotivoSelect(m.key)}>
                  <Text style={styles.motivoEmoji}>{m.emoji}</Text>
                  <Text style={styles.motivoLabel}>{m.label}</Text>
                </Pressable>
              ))}
              <Pressable style={styles.motivoButton} onPress={() => handleMotivoSelect('other')}>
                <Text style={styles.motivoEmoji}>📝</Text>
                <Text style={styles.motivoLabel}>Outro</Text>
              </Pressable>
            </View>
            
            <Pressable style={styles.noButton} onPress={handleSkipMotivo}>
              <Text style={styles.noButtonText}>Não, obrigado</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal de Texto Outro */}
      <Modal visible={showOutroInput} transparent animationType="none">
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.outroContent}>
            <Text style={styles.motivosTitle}>Escreva o motivo</Text>
            
            <TextInput
              style={styles.outroInput}
              placeholder="Digite seu motivo aqui..."
              placeholderTextColor="#666"
              value={outroText}
              onChangeText={setOutroText}
              multiline
              maxLength={200}
              autoFocus
            />
            
            <View style={styles.outroButtons}>
              <Pressable style={styles.outroCancelButton} onPress={handleOutroCancel}>
                <Text style={styles.outroCancelText}>Voltar</Text>
              </Pressable>
              <Pressable style={styles.outroSubmitButton} onPress={handleOutroSubmit}>
                <Text style={styles.outroSubmitText}>Enviar</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal My Answers */}
      <Modal visible={showMyAnswers} transparent animationType="none">
        <View style={styles.modalOverlay}>
          <View style={styles.myAnswersContent}>
            <View style={styles.myAnswersHeader}>
              <Text style={styles.myAnswersTitle}>{t("myAnswers")}</Text>
              <Pressable onPress={() => setShowMyAnswers(false)} style={styles.myAnswersClose}>
                <X size={24} color="#FFF" />
              </Pressable>
            </View>
            {myAnswers.length === 0 ? (
              <View style={styles.myAnswersEmpty}>
                <Text style={styles.myAnswersEmptyText}>Nenhuma resposta ainda</Text>
              </View>
            ) : (
              <View style={styles.myAnswersList}>
                {myAnswers.map((answer) => (
                  <View key={answer.id} style={styles.myAnswerCard}>
                    <View style={styles.myAnswerTop}>
                      <Text style={styles.myAnswerEmoji}>{answer.event_emoji}</Text>
                      <View style={styles.myAnswerInfo}>
                        <Text style={styles.myAnswerTitle}>{answer.event_title}</Text>
                        <Text style={styles.myAnswerDate}>📅 {answer.event_date}</Text>
                        <Text style={styles.myAnswerCreator}>De: {answer.creator_name}</Text>
                      </View>
                      <View style={styles.myAnswerSignal}>
                        <Text style={styles.myAnswerSignalEmoji}>
                          {answer.signal === "green" ? "🟢" : answer.signal === "yellow" ? "🟡" : "🔴"}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.myAnswerBottom}>
                      <Text style={[styles.myAnswerTick, answer.seen && styles.myAnswerTickSeen]}>
                        {answer.seen ? "✓✓" : "✓"}
                      </Text>
                      <Text style={styles.myAnswerStatus}>
                        {answer.seen ? "Visto" : "Enviado"}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      </Modal>

      <View style={styles.header}>
        <Pressable onPress={goHome} style={styles.closeButton}>
          <X size={24} color="#888" />
        </Pressable>
        <View style={styles.counterContainer}>
          <Text style={styles.counter}>{currentIndex + 1} / {events.length}</Text>
        </View>
        <View style={styles.headerIcons}><Pressable onPress={() => router.push("/delete-invites")} style={styles.trashButton}><Text style={styles.trashIcon}>🗑️</Text></Pressable><Pressable onPress={() => { fetchMyAnswers(); setShowMyAnswers(true); }} style={styles.myAnswersButton}><Text style={styles.myAnswersIcon}>📋</Text></Pressable></View>
      </View>

      <View style={styles.eventCard}>
        <Text style={styles.eventEmoji}>{currentEvent.emoji_type}</Text>
        <Text style={styles.eventTitle}>{currentEvent.title}</Text>
        {currentEvent.current_signal === 'green' && (
          <View style={[styles.alreadyRespondedBadge, { backgroundColor: 'rgba(76, 175, 80, 0.2)' }]}>
            <Text style={[styles.alreadyRespondedText, { color: '#4CAF50' }]}>🟢 Você confirmou GO</Text>
          </View>
        )}
        {currentEvent.current_signal === 'yellow' && (
          <View style={styles.alreadyRespondedBadge}>
            <Text style={styles.alreadyRespondedText}>🟡 Você disse MAYBE - pode mudar</Text>
          </View>
        )}
        <View style={styles.senderContainer}>
          <Text style={styles.senderLabel}>Enviado por</Text>
          <Text style={styles.senderName}>{currentEvent.creator_name}</Text>
        </View>
        <View style={styles.dateContainer}>
          <Text style={styles.dateText}>📅 {formatDate(currentEvent.event_date)}{currentEvent.event_time ? ` às ${currentEvent.event_time}` : ''}</Text>
        </View>
      </View>

      <View style={styles.responseSection}>
        <SignalButton 
          type="go" 
          onPress={() => handleResponse('green')} 
          disabled={responding || currentEvent.current_signal === 'green'}
          medicalCross={currentEvent.medical_context === 'visit'}
        />
        <SignalButton 
          type="maybe" 
          onPress={() => handleResponse('yellow')} 
          disabled={responding || currentEvent.current_signal === 'yellow'}
          medicalCross={currentEvent.medical_context === 'appointment'}
        />
        <SignalButton 
          type="nogo" 
          onPress={() => handleResponse('red')} 
          disabled={responding}
          medicalCross={currentEvent.medical_context === 'emergency'}
        />
      </View>
      
      {/* Indicador de resposta atual */}
      {currentEvent.current_signal === 'green' && (
        <View style={[styles.currentResponseIndicator, { backgroundColor: 'rgba(76, 175, 80, 0.2)' }]}>
          <Text style={[styles.currentResponseText, { color: '#4CAF50' }]}>✓ Você respondeu GO</Text>
        </View>
      )}
      {currentEvent.current_signal === 'yellow' && (
        <View style={styles.currentResponseIndicator}>
          <Text style={styles.currentResponseText}>✓ Você respondeu MAYBE</Text>
        </View>
      )}

      <View style={styles.navigation}>
        <Pressable 
          onPress={() => setCurrentIndex(i => Math.max(0, i - 1))} 
          style={[styles.navButton, currentIndex === 0 && styles.navButtonDisabled]} 
          disabled={currentIndex === 0}
        >
          <ChevronLeft size={32} color={currentIndex === 0 ? '#333' : '#FFF'} />
        </Pressable>
        <View style={styles.dots}>
          {events.map((_, i) => <View key={i} style={[styles.dot, i === currentIndex && styles.dotActive]} />)}
        </View>
        <Pressable 
          onPress={() => setCurrentIndex(i => Math.min(events.length - 1, i + 1))} 
          style={[styles.navButton, currentIndex === events.length - 1 && styles.navButtonDisabled]} 
          disabled={currentIndex === events.length - 1}
        >
          <ChevronRight size={32} color={currentIndex === events.length - 1 ? '#333' : '#FFF'} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D', paddingTop: 60 },
  loadingContainer: { flex: 1, backgroundColor: '#0D0D0D', justifyContent: 'center', alignItems: 'center', gap: 16 },
  loadingText: { color: '#888', fontSize: 16 },
  emptyContainer: { flex: 1, backgroundColor: '#0D0D0D', justifyContent: 'center', alignItems: 'center', gap: 12 },
  emptyEmoji: { fontSize: 64 },
  emptyTitle: { color: '#4CAF50', fontSize: 24, fontWeight: 'bold' },
  backHomeButton: { marginTop: 24, backgroundColor: '#1a1a2e', paddingVertical: 12, paddingHorizontal: 32, borderRadius: 12 },
  backHomeText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 20 },
  closeButton: { padding: 8 },
  counterContainer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  counter: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  eventCard: { flex: 1, marginHorizontal: 24, backgroundColor: '#1a1a2e', borderRadius: 24, padding: 32, alignItems: 'center', justifyContent: 'center', maxHeight: 350 },
  eventEmoji: { fontSize: 72, marginBottom: 16 },
  eventTitle: { color: '#FFF', fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 24 },
  alreadyRespondedBadge: { backgroundColor: 'rgba(255, 193, 7, 0.2)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, marginBottom: 16 },
  alreadyRespondedText: { color: '#FFC107', fontSize: 12, fontWeight: '600' },
  senderContainer: { alignItems: 'center', marginBottom: 16 },
  senderLabel: { color: '#666', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 },
  senderName: { color: '#4CAF50', fontSize: 18, fontWeight: '600', marginTop: 4 },
  dateContainer: { backgroundColor: '#2a2a3e', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12 },
  dateText: { color: '#FFF', fontSize: 16 },
  responseSection: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingHorizontal: 24, marginTop: 32 },
  signalButton: { flex: 1, maxWidth: 100, borderRadius: 16, overflow: 'hidden', position: 'relative' },
  signalButtonDisabled: { opacity: 0.5 },
  signalGradient: { paddingVertical: 16, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  signalEmoji: { fontSize: 28, marginBottom: 4 },
  signalLabel: { fontSize: 12, fontWeight: 'bold', color: '#000' },
  signalLabelLight: { color: '#FFF' },
  medicalCrossOnButton: { 
    position: 'absolute', 
    top: 4, 
    left: 4, 
    backgroundColor: '#D32F2F', 
    width: 20, 
    height: 20, 
    borderRadius: 4, 
    alignItems: 'center', 
    justifyContent: 'center',
    zIndex: 10,
  },
  medicalCrossText: { 
    color: '#FFF', 
    fontSize: 14, 
    fontWeight: 'bold',
  },
  navigation: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 32 },
  navButton: { padding: 12, backgroundColor: '#1a1a2e', borderRadius: 50 },
  navButtonDisabled: { backgroundColor: '#0D0D0D' },
  dots: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center', maxWidth: 200 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#333' },
  dotActive: { backgroundColor: '#FFC107', width: 12, height: 12, borderRadius: 6 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: '#1a1a2e', borderRadius: 24, padding: 32, alignItems: 'center', width: '80%' },
  modalEmoji: { fontSize: 48, marginBottom: 16 },
  modalTitle: { color: '#FFF', fontSize: 20, fontWeight: 'bold', marginBottom: 16, textAlign: 'center' },
  modalCountdown: { color: '#F44336', fontSize: 64, fontWeight: 'bold', marginBottom: 24 },
  modalButtons: { flexDirection: 'row', gap: 16 },
  modalCancelButton: { backgroundColor: '#333', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12 },
  modalCancelText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  modalConfirmButton: { backgroundColor: '#F44336', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12 },
  modalConfirmText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  motivosContent: { backgroundColor: '#1a1a2e', borderRadius: 24, padding: 24, width: '90%' },
  motivosTitle: { color: '#FFF', fontSize: 22, fontWeight: 'bold', textAlign: 'center' },
  motivosSubtitle: { color: '#888', fontSize: 14, textAlign: 'center', marginBottom: 20 },
  motivosGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  motivoButton: { backgroundColor: '#2a2a3e', borderRadius: 16, padding: 16, alignItems: 'center', width: '30%' },
  motivoEmoji: { fontSize: 28, marginBottom: 6 },
  motivoLabel: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  noButton: { marginTop: 24, backgroundColor: '#F44336', paddingVertical: 16, paddingHorizontal: 32, borderRadius: 12, alignSelf: 'center' },
  noButtonText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  outroContent: { backgroundColor: '#1a1a2e', borderRadius: 24, padding: 24, width: '90%' },
  outroInput: { backgroundColor: '#2a2a3e', borderRadius: 12, padding: 16, color: '#FFF', fontSize: 16, minHeight: 120, textAlignVertical: 'top', marginTop: 16, marginBottom: 20 },
  outroButtons: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  outroCancelButton: { flex: 1, backgroundColor: '#333', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  outroCancelText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  outroSubmitButton: { flex: 1, backgroundColor: '#4CAF50', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  outroSubmitText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  headerIcons: { flexDirection: "row", alignItems: "center", gap: 8 },
  trashButton: { padding: 8 },
  trashIcon: { fontSize: 22 },
  myAnswersButton: { padding: 8 },
  myAnswersIcon: { fontSize: 24 },
  myAnswersContent: { backgroundColor: "#1a1a2e", borderRadius: 24, padding: 20, width: "90%", maxHeight: "80%" },
  myAnswersHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  myAnswersTitle: { color: "#FFF", fontSize: 20, fontWeight: "bold" },
  myAnswersClose: { padding: 4 },
  myAnswersEmpty: { alignItems: "center", paddingVertical: 40 },
  myAnswersEmptyText: { color: "#888", fontSize: 16 },
  myAnswersList: { gap: 12 },
  myAnswerCard: { backgroundColor: "#2a2a3e", borderRadius: 12, padding: 12 },
  myAnswerTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  myAnswerEmoji: { fontSize: 32 },
  myAnswerInfo: { flex: 1 },
  myAnswerTitle: { color: "#FFF", fontSize: 16, fontWeight: "bold" },
  myAnswerDate: { color: "#888", fontSize: 12, marginTop: 2 },
  myAnswerCreator: { color: "#888", fontSize: 12 },
  myAnswerSignal: { padding: 4 },
  myAnswerSignalEmoji: { fontSize: 24 },
  myAnswerBottom: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, justifyContent: "flex-end" },
  myAnswerTick: { color: "#888", fontSize: 16, fontWeight: "bold" },
  myAnswerTickSeen: { color: "#2196F3" },
  myAnswerStatus: { color: "#888", fontSize: 12 },
  currentResponseIndicator: { alignItems: 'center', marginTop: 12, backgroundColor: 'rgba(255, 193, 7, 0.2)', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20, alignSelf: 'center' },
  currentResponseText: { color: '#FFC107', fontSize: 14, fontWeight: '600' },
});
