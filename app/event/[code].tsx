import { useEffect, useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, ActivityIndicator, Pressable, Modal } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useDeepLink } from '@/app/_layout';
import { ArrowLeft, Clock, X, MapPin, Users, Wifi, AtSign } from 'lucide-react-native';
import { DelayModal } from '@/components/DelayModal';
import { RealtimeChannel } from '@supabase/supabase-js';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Signal = 'green' | 'yellow' | 'red' | null;

type Event = {
  id: string;
  title: string;
  emoji_type: string;
  event_date: string;
  event_time: string;
  link_code: string;
  has_tickets?: boolean;
};

type ResponseData = {
  id: string;
  event_id: string;
  signal: Signal;
  delay_time?: string;
  delay_reason?: string;
  share_location?: boolean;
  location_timer?: string;
  release_ticket?: boolean;
  user_identifier: string;
  user_id?: string;
  profiles?: {
    display_name: string | null;
  };
};

const EMOJI_MAP: Record<string, string> = {
  family: '👨‍👩‍👧', party: '🎉', dinner: '🍽️', meeting: '💼', remote: '💻',
  exercise: '🏃', game: '⚽', trip: '✈️', drive: '🚗', movie: '🎬',
  coffee: '☕', sick: '🤒', medical: '🏥', traffic: '🚦', delay: '⏰',
  important: '⚠️', ceremony: '🙏',
};

const EXCUSE_EMOJIS = [
  { emoji: '✈️', label: 'Trip', value: 'trip' },
  { emoji: '💼', label: 'Work', value: 'work' },
  { emoji: '👨‍👩‍👧', label: 'Family', value: 'family' },
  { emoji: '🎬', label: 'Plans', value: 'plans' },
  { emoji: '🤒', label: 'Sick', value: 'sick' },
  { emoji: '🍽️', label: 'Dinner', value: 'dinner' },
  { emoji: '😴', label: 'Tired', value: 'tired' },
  { emoji: '📱', label: 'Busy', value: 'busy' },
  { emoji: '📚', label: 'Study', value: 'study' },
  { emoji: '🏃', label: 'Exercise', value: 'exercise' },
];
const REASON_EMOJI_MAP: Record<string, string> = {
  traffic: '🚗',
  accident: '🚑',
  work: '💼',
  family: '👨‍👩‍👧',
  health: '🤒',
  other: '❓',
};

function SignalButton({ type, onPress, selected, hasDelay }: { type: Signal; onPress: () => void; selected: boolean; hasDelay?: boolean }) {
  const scale = useSharedValue(1);
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    if (selected && (type === 'yellow' || hasDelay)) {
      pulseScale.value = withRepeat(
        withTiming(1.05, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
    } else {
      pulseScale.value = withTiming(1, { duration: 200 });
    }
  }, [selected, type, hasDelay]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value * pulseScale.value }],
  }));

  const colors: Record<string, string[]> = {
    green: ['#66BB6A', '#4CAF50', '#43A047', '#388E3C'],
    yellow: ['#FFEE58', '#FFC107', '#FFB300', '#F57F17'],
    red: ['#EF5350', '#F44336', '#E53935', '#C62828'],
  };

  const labels: Record<string, string> = {
    green: 'GO',
    yellow: 'MAYBE',
    red: 'NO GO',
  };

  return (
    <AnimatedPressable
      onPressIn={() => { scale.value = withSpring(0.92); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onPress}
      style={[styles.signalButton, selected && styles.signalButtonSelected, animatedStyle]}
    >
      <LinearGradient
        colors={colors[type!] || colors.green}
        style={styles.signalGradient}
      >
        <View style={styles.signalShine} />
        <Text style={styles.signalLabel}>{labels[type!]}</Text>
      </LinearGradient>
    </AnimatedPressable>
  );
}

export default function EventScreen() {
  const { code, inviter: inviterParam } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { inviterUsername, setInviterUsername } = useDeepLink();
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [userResponse, setUserResponse] = useState<Signal>(null);
  const [responses, setResponses] = useState<ResponseData[]>([]);
  const userId = user?.id || '';

  const inviter = (inviterParam as string) || inviterUsername;

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingSignal, setPendingSignal] = useState<Signal>(null);
  const [confirmTimer, setConfirmTimer] = useState(8);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const [showDelayModal, setShowDelayModal] = useState(false);
  const [showExcuseModal, setShowExcuseModal] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [showResponders, setShowResponders] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const [currentDelay, setCurrentDelay] = useState<{
    time: string;
    reason: string | null;
    shareLocation: boolean;
  } | null>(null);

  useEffect(() => {
    if (user) {
      loadEvent();
    }
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
    };
  }, [code, user]);

  useEffect(() => {
    if (showConfirmModal && confirmTimer > 0) {
      timerRef.current = setTimeout(() => {
        setConfirmTimer(confirmTimer - 1);
      }, 1000);
    } else if (showConfirmModal && confirmTimer === 0) {
      handleCancelConfirm();
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [showConfirmModal, confirmTimer]);

  const loadEvent = async () => {
    try {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('link_code', code)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        Alert.alert('Event Not Found', 'This event code does not exist.');
        router.back();
        return;
      }

      setEvent(data);
      loadResponses(data.id);
      setupRealtimeSubscription(data.id);
    } catch (error) {
      console.error(error);
      Alert.alert('Error', 'Failed to load event');
    } finally {
      setLoading(false);
    }
  };

  const loadResponses = async (eventId: string) => {
    try {
      const { data, error } = await supabase
        .from('responses')
        .select('*, profiles(display_name)')
        .eq('event_id', eventId);

      if (error) throw error;
      setResponses(data || []);

      const myResponse = data?.find(r => r.user_id === userId || r.user_identifier === userId);
      if (myResponse) {
        setUserResponse(myResponse.signal);
        if (myResponse.delay_time) {
          setCurrentDelay({
            time: myResponse.delay_time,
            reason: myResponse.delay_reason || null,
            shareLocation: myResponse.share_location || false,
          });
        }
      }
    } catch (error) {
      console.error(error);
    }
  };

  const setupRealtimeSubscription = useCallback((eventId: string) => {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }

    const channel = supabase
      .channel(`responses:${eventId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'responses',
          filter: `event_id=eq.${eventId}`,
        },
        () => {
          loadResponses(eventId);
        }
      )
      .subscribe((status) => {
        setIsLive(status === 'SUBSCRIBED');
      });

    channelRef.current = channel;
  }, [userId]);

  const isEventToday = () => {
    if (!event) return false;
    const today = new Date().toISOString().split('T')[0];
    return event.event_date === today;
  };

  const handleSignalPress = (signal: Signal) => {
    if (signal === 'yellow') {
      if (userResponse === 'green' && isEventToday()) {
        setShowDelayModal(true);
      } else {
        setUserResponse('yellow');
        saveResponse('yellow', null);
      }
      return;
    }

    setPendingSignal(signal);
    setConfirmTimer(8);
    setShowConfirmModal(true);
  };

  const handleConfirmSignal = async () => {
    if (!pendingSignal) return;

    setShowConfirmModal(false);
    setUserResponse(pendingSignal);
    setCurrentDelay(null);
    await saveResponse(pendingSignal, null);

    if (pendingSignal === 'red') {
      setTimeout(() => setShowExcuseModal(true), 500);
    }
  };

  const handleCancelConfirm = () => {
    setShowConfirmModal(false);
    setPendingSignal(null);
    setConfirmTimer(8);
  };

  const handleDelayConfirm = async (data: {
    delayTime: string;
    reason: string | null;
    shareLocation: boolean;
    locationTimer: string | null;
    releaseTicket: boolean;
  }) => {
    setShowDelayModal(false);

    setCurrentDelay({
      time: data.delayTime,
      reason: data.reason,
      shareLocation: data.shareLocation,
    });

    await saveDelayResponse(data);
  };

  const saveDelayResponse = async (data: {
    delayTime: string;
    reason: string | null;
    shareLocation: boolean;
    locationTimer: string | null;
    releaseTicket: boolean;
  }) => {
    if (!event || !userId) return;

    try {
      const { data: existingResponse } = await supabase
        .from('responses')
        .select('*')
        .eq('event_id', event.id)
        .eq('user_identifier', userId)
        .maybeSingle();

      const updateData = {
        signal: 'yellow' as Signal,
        delay_time: data.delayTime,
        delay_reason: data.reason,
        share_location: data.shareLocation,
        location_timer: data.locationTimer,
        release_ticket: data.releaseTicket,
        updated_at: new Date().toISOString(),
      };

      if (existingResponse) {
        await supabase
          .from('responses')
          .update(updateData)
          .eq('id', existingResponse.id);
      } else {
        await supabase
          .from('responses')
          .insert({
            event_id: event.id,
            user_identifier: userId,
            user_id: userId,
            ...updateData,
          });
      }

      setUserResponse('yellow');
      loadResponses(event.id);
    } catch (error) {
      console.error(error);
    }
  };

  const saveResponse = async (signal: Signal, delay: string | null) => {
    if (!event || !userId) return;

    try {
      const { data: existingResponse } = await supabase
        .from('responses')
        .select('*')
        .eq('event_id', event.id)
        .eq('user_identifier', userId)
        .maybeSingle();

      if (existingResponse) {
        await supabase
          .from('responses')
          .update({ signal, delay_time: delay, updated_at: new Date().toISOString() })
          .eq('id', existingResponse.id);
      } else {
        await supabase
          .from('responses')
          .insert({ event_id: event.id, signal, delay_time: delay, user_identifier: userId, user_id: userId });
      }

      loadResponses(event.id);
    } catch (error) {
      console.error(error);
    }
  };

  const handleOpenDelayOptions = () => {
    if (userResponse === 'green') {
      setShowDelayModal(true);
    }
  };

  const getResponseCounts = () => {
    const green = responses.filter((r) => r.signal === 'green').length;
    const yellow = responses.filter((r) => r.signal === 'yellow').length;
    const red = responses.filter((r) => r.signal === 'red').length;
    return { green, yellow, red };
  };

  const getDelayLabel = (time: string) => {
    const labels: Record<string, string> = {
      '10m': '10 min',
      '15m': '15 min',
      '30m': '30 min',
      '45m': '45 min',
      '1h': '1 hour',
      '1h30': '1h 30m',
      '2h': '2 hours',
      'later': 'Later',
    };
    return labels[time] || time;
  };

  const getResponderName = (response: ResponseData) => {
    if (response.profiles?.display_name) {
      return response.profiles.display_name;
    }
    if (response.user_id === userId || response.user_identifier === userId) {
      return 'You';
    }
    return `User ${response.user_identifier.slice(-4)}`;
  };

  const getSignalEmoji = (signal: Signal) => {
    switch (signal) {
      case 'green': return '🟢';
      case 'yellow': return '🟡';
      case 'red': return '🔴';
      default: return '⚪';
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  if (!event) return null;

  const counts = getResponseCounts();
  const emoji = EMOJI_MAP[event.emoji_type] || '📅';
  const eventIsToday = isEventToday();

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.contentContainer}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color="#FFFFFF" />
        </Pressable>

        {inviter && (
          <View style={styles.inviterBanner}>
            <AtSign size={14} color="#4CAF50" />
            <Text style={styles.inviterBannerText}>
              Signal from <Text style={styles.inviterName}>@{inviter}</Text>
            </Text>
          </View>
        )}

        <View style={styles.eventHeader}>
          <Text style={styles.emoji}>{emoji}</Text>
          <Text style={styles.eventTitle}>{event.title}</Text>
          <View style={styles.eventMeta}>
            <Clock size={14} color="#6C6C6C" />
            <Text style={styles.eventDate}>{event.event_date} at {event.event_time}</Text>
          </View>
          {eventIsToday && (
            <View style={styles.todayBadge}>
              <Text style={styles.todayText}>TODAY</Text>
            </View>
          )}
          <View style={styles.codeTag}>
            <Text style={styles.codeText}>{event.link_code}</Text>
          </View>
        </View>

        {isLive && (
          <View style={styles.liveIndicator}>
            <Wifi size={12} color="#4CAF50" />
            <Text style={styles.liveText}>Live</Text>
          </View>
        )}

        <Pressable style={styles.statsContainer} onPress={() => setShowResponders(!showResponders)}>
          <View style={[styles.statItem, { borderColor: '#4CAF50' }]}>
            <Text style={[styles.statNumber, { color: '#4CAF50' }]}>{counts.green}</Text>
            <Text style={styles.statLabel}>Going</Text>
          </View>
          <View style={[styles.statItem, { borderColor: '#FFC107' }]}>
            <Text style={[styles.statNumber, { color: '#FFC107' }]}>{counts.yellow}</Text>
            <Text style={styles.statLabel}>Maybe</Text>
          </View>
          <View style={[styles.statItem, { borderColor: '#F44336' }]}>
            <Text style={[styles.statNumber, { color: '#F44336' }]}>{counts.red}</Text>
            <Text style={styles.statLabel}>Not Going</Text>
          </View>
        </Pressable>

        {showResponders && responses.length > 0 && (
          <View style={styles.respondersSection}>
            <View style={styles.respondersHeader}>
              <Users size={16} color="#8C8C8C" />
              <Text style={styles.respondersTitle}>Responses ({responses.length})</Text>
            </View>
            {responses.map((response) => (
              <View key={response.id} style={styles.responderItem}>
                <Text style={styles.responderSignal}>{getSignalEmoji(response.signal)}</Text>
                <Text style={styles.responderName}>{getResponderName(response)}</Text>
                {response.delay_time && (
                  <Text style={styles.responderDelay}>+{getDelayLabel(response.delay_time)}</Text>
                )}
              </View>
            ))}
          </View>
        )}

        {responses.length > 0 && !showResponders && (
          <Pressable style={styles.showRespondersHint} onPress={() => setShowResponders(true)}>
            <Text style={styles.showRespondersText}>Tap to see who responded</Text>
          </Pressable>
        )}

        <Text style={styles.sectionTitle}>YOUR RESPONSE</Text>

        <View style={styles.signalContainer}>
          <SignalButton
            type="green"
            onPress={() => handleSignalPress('green')}
            selected={userResponse === 'green' && !currentDelay}
          />
          <SignalButton
            type="yellow"
            onPress={() => handleSignalPress('yellow')}
            selected={userResponse === 'yellow' || !!currentDelay}
            hasDelay={!!currentDelay}
          />
          <SignalButton
            type="red"
            onPress={() => handleSignalPress('red')}
            selected={userResponse === 'red'}
          />
        </View>

        {currentDelay && (
          <View style={styles.delayStatusCard}>
            <View style={styles.delayStatusHeader}>
              <Clock size={16} color="#FFC107" />
              <Text style={styles.delayStatusTitle}>Running Late</Text>
            </View>
            <View style={styles.delayStatusContent}>
              <Text style={styles.delayStatusTime}>
                +{getDelayLabel(currentDelay.time)}
                {currentDelay.reason && ` ${REASON_EMOJI_MAP[currentDelay.reason] || ''}`}
              </Text>
              {currentDelay.shareLocation && (
                <View style={styles.locationBadge}>
                  <MapPin size={12} color="#4CAF50" />
                  <Text style={styles.locationBadgeText}>Live location</Text>
                </View>
              )}
            </View>
            <Pressable
              style={styles.updateDelayButton}
              onPress={() => setShowDelayModal(true)}
            >
              <Text style={styles.updateDelayText}>Update status</Text>
            </Pressable>
          </View>
        )}

        {userResponse === 'green' && !currentDelay && eventIsToday && (
          <Pressable style={styles.changeStatusButton} onPress={handleOpenDelayOptions}>
            <Text style={styles.changeStatusText}>Running late? Tap to update</Text>
          </Pressable>
        )}
      </ScrollView>

      <Modal visible={showConfirmModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.confirmModal}>
            <Text style={styles.confirmEmoji}>{pendingSignal === 'green' ? '🟢' : '🔴'}</Text>
            <Text style={styles.confirmTitle}>
              {pendingSignal === 'green' ? 'Confirm Going?' : 'Confirm Not Going?'}
            </Text>
            <Text style={styles.confirmSubtitle}>{event.title}</Text>

            <View style={styles.timerContainer}>
              <Text style={styles.timerText}>{confirmTimer}s</Text>
            </View>

            <Pressable style={styles.confirmButton} onPress={handleConfirmSignal}>
              <LinearGradient
                colors={pendingSignal === 'green' ? ['#4CAF50', '#388E3C'] : ['#F44336', '#C62828']}
                style={styles.confirmGradient}
              >
                <Text style={styles.confirmButtonText}>CONFIRM</Text>
              </LinearGradient>
            </Pressable>

            <Pressable style={styles.cancelButton} onPress={handleCancelConfirm}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <DelayModal
        visible={showDelayModal}
        onClose={() => setShowDelayModal(false)}
        onConfirm={handleDelayConfirm}
        hasTicket={event.has_tickets}
        lang="en"
      />

      <Modal visible={showExcuseModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.excuseModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Send a reason?</Text>
              <Pressable onPress={() => setShowExcuseModal(false)}>
                <X size={24} color="#FFFFFF" />
              </Pressable>
            </View>
            <Text style={styles.excuseSubtitle}>Optional - tap to send or close to skip</Text>
            <View style={styles.excuseGrid}>
              {EXCUSE_EMOJIS.map((excuse) => (
                <Pressable
                  key={excuse.value}
                  style={styles.excuseOption}
                  onPress={() => setShowExcuseModal(false)}
                >
                  <Text style={styles.excuseEmoji}>{excuse.emoji}</Text>
                  <Text style={styles.excuseLabel}>{excuse.label}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.skipButton} onPress={() => setShowExcuseModal(false)}>
              <Text style={styles.skipButtonText}>Skip - No explanation</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  contentContainer: {
    paddingTop: 60,
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0D0D0D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButton: {
    marginBottom: 24,
    padding: 4,
  },
  eventHeader: {
    alignItems: 'center',
    marginBottom: 24,
    backgroundColor: '#1A1A1A',
    borderRadius: 24,
    padding: 24,
  },
  emoji: {
    fontSize: 56,
    marginBottom: 12,
  },
  eventTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 12,
  },
  eventMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  eventDate: {
    fontSize: 15,
    color: '#6C6C6C',
  },
  todayBadge: {
    backgroundColor: '#4CAF50',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  todayText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  codeTag: {
    backgroundColor: '#2A2A2A',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  codeText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFC107',
    letterSpacing: 2,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  liveText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4CAF50',
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 12,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    paddingVertical: 16,
    borderWidth: 2,
  },
  statNumber: {
    fontSize: 28,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    color: '#6C6C6C',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6C6C6C',
    textAlign: 'center',
    marginBottom: 20,
    letterSpacing: 2,
  },
  signalContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 24,
  },
  signalButton: {
    width: 100,
    height: 100,
    borderRadius: 50,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 12,
  },
  signalButtonSelected: {
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  signalGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signalShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderTopLeftRadius: 50,
    borderTopRightRadius: 50,
  },
  signalLabel: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  changeStatusButton: {
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 193, 7, 0.15)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  changeStatusText: {
    color: '#FFC107',
    fontSize: 14,
    fontWeight: '600',
  },
  delayStatusCard: {
    backgroundColor: 'rgba(255, 193, 7, 0.1)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 193, 7, 0.3)',
  },
  delayStatusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  delayStatusTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFC107',
  },
  delayStatusContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  delayStatusTime: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  locationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  locationBadgeText: {
    fontSize: 11,
    color: '#4CAF50',
    fontWeight: '600',
  },
  updateDelayButton: {
    alignSelf: 'flex-start',
  },
  updateDelayText: {
    fontSize: 13,
    color: '#8C8C8C',
    textDecorationLine: 'underline',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  confirmModal: {
    backgroundColor: '#1A1A1A',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    maxWidth: 320,
  },
  confirmEmoji: {
    fontSize: 64,
    marginBottom: 16,
  },
  confirmTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  confirmSubtitle: {
    fontSize: 16,
    color: '#8C8C8C',
    marginBottom: 24,
    textAlign: 'center',
  },
  timerContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#2A2A2A',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  timerText: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  confirmButton: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
  },
  confirmGradient: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 2,
  },
  cancelButton: {
    padding: 12,
  },
  cancelButtonText: {
    fontSize: 14,
    color: '#6C6C6C',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  excuseModal: {
    backgroundColor: '#1A1A1A',
    borderRadius: 24,
    padding: 24,
    width: '100%',
  },
  excuseSubtitle: {
    fontSize: 14,
    color: '#6C6C6C',
    marginBottom: 20,
  },
  excuseGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
    marginBottom: 20,
  },
  excuseOption: {
    backgroundColor: '#2A2A2A',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    width: 90,
  },
  excuseEmoji: {
    fontSize: 32,
    marginBottom: 6,
  },
  excuseLabel: {
    fontSize: 12,
    color: '#8C8C8C',
    fontWeight: '500',
  },
  skipButton: {
    alignSelf: 'center',
    padding: 12,
  },
  skipButtonText: {
    fontSize: 14,
    color: '#6C6C6C',
  },
  respondersSection: {
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  respondersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  respondersTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#8C8C8C',
  },
  responderItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
    gap: 10,
  },
  responderSignal: {
    fontSize: 16,
  },
  responderName: {
    flex: 1,
    fontSize: 15,
    color: '#FFFFFF',
  },
  responderDelay: {
    fontSize: 13,
    color: '#FFC107',
    fontWeight: '500',
  },
  showRespondersHint: {
    alignSelf: 'center',
    marginBottom: 20,
  },
  showRespondersText: {
    fontSize: 13,
    color: '#6C6C6C',
    textDecorationLine: 'underline',
  },
  inviterBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(76, 175, 80, 0.3)',
  },
  inviterBannerText: {
    fontSize: 15,
    color: '#FFFFFF',
  },
  inviterName: {
    fontWeight: '700',
    color: '#4CAF50',
  },
});
