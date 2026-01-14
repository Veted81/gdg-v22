import { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Switch } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { X, MapPin, Clock, AlertTriangle, Check } from 'lucide-react-native';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type DelayTime = '5m' | '10m' | '15m' | '30m' | '1h';
type DelayReason = 'traffic' | 'accident' | 'work' | 'family' | 'health' | 'other';
type LocationTimer = '15m' | '30m' | '1h' | 'arrival' | 'custom';

const DELAY_TIMES: { value: DelayTime; label: string; labelPT: string }[] = [
  { value: '5m', label: '5 min', labelPT: '5 min' },
  { value: '10m', label: '10 min', labelPT: '10 min' },
  { value: '15m', label: '15 min', labelPT: '15 min' },
  { value: '30m', label: '30 min', labelPT: '30 min' },
  { value: '1h', label: '1 hour', labelPT: '1 hora' },
];
const DELAY_REASONS: { value: DelayReason; emoji: string; label: string; labelPT: string }[] = [
  { value: 'traffic', emoji: '🚗', label: 'Traffic', labelPT: 'Transito' },
  { value: 'accident', emoji: '🚑', label: 'Accident', labelPT: 'Acidente' },
  { value: 'work', emoji: '💼', label: 'Work', labelPT: 'Trabalho' },
  { value: 'family', emoji: '👨‍👩‍👧', label: 'Family', labelPT: 'Familia' },
  { value: 'health', emoji: '🤒', label: 'Health', labelPT: 'Saude' },
  { value: 'other', emoji: '❓', label: 'Other', labelPT: 'Outro' },
];

const LOCATION_TIMERS: { value: LocationTimer; label: string; labelPT: string }[] = [
  { value: '15m', label: '15 min', labelPT: '15 min' },
  { value: '30m', label: '30 min', labelPT: '30 min' },
  { value: '1h', label: '1 hour', labelPT: '1 hora' },
  { value: 'arrival', label: 'Until arrival', labelPT: 'Ate chegar' },
];

type DelayModalProps = {
  visible: boolean;
  onClose: () => void;
  onConfirm: (data: {
    delayTime: DelayTime;
    reason: DelayReason | null;
    shareLocation: boolean;
    locationTimer: LocationTimer | null;
    releaseTicket: boolean;
  }) => void;
  hasTicket?: boolean;
  lang?: 'en' | 'pt';
};

function TimeButton({
  label,
  selected,
  onPress
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPressIn={() => { scale.value = withSpring(0.95); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onPress}
      style={[styles.timeButton, selected && styles.timeButtonSelected, animatedStyle]}
    >
      <Text style={[styles.timeButtonText, selected && styles.timeButtonTextSelected]}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function ReasonButton({
  emoji,
  label,
  selected,
  onPress
}: {
  emoji: string;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPressIn={() => { scale.value = withSpring(0.92); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onPress}
      style={[styles.reasonButton, selected && styles.reasonButtonSelected, animatedStyle]}
    >
      <Text style={styles.reasonEmoji}>{emoji}</Text>
      <Text style={[styles.reasonLabel, selected && styles.reasonLabelSelected]}>{label}</Text>
    </AnimatedPressable>
  );
}

export function DelayModal({
  visible,
  onClose,
  onConfirm,
  hasTicket = false,
  lang = 'en'
}: DelayModalProps) {
  const [selectedTime, setSelectedTime] = useState<DelayTime | null>(null);
  const [selectedReason, setSelectedReason] = useState<DelayReason | null>(null);
  const [shareLocation, setShareLocation] = useState(false);
  const [locationTimer, setLocationTimer] = useState<LocationTimer>('30m');
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [releaseTicket, setReleaseTicket] = useState(false);

  const isPT = lang === 'pt';

  const handleConfirm = () => {
    if (!selectedTime) return;

    onConfirm({
      delayTime: selectedTime,
      reason: selectedReason,
      shareLocation: shareLocation && locationConfirmed,
      locationTimer: shareLocation && locationConfirmed ? locationTimer : null,
      releaseTicket,
    });

    setSelectedTime(null);
    setSelectedReason(null);
    setShareLocation(false);
    setLocationConfirmed(false);
    setReleaseTicket(false);
  };

  const handleClose = () => {
    setSelectedTime(null);
    setSelectedReason(null);
    setShareLocation(false);
    setLocationConfirmed(false);
    setReleaseTicket(false);
    onClose();
  };

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <View style={styles.modal}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Clock size={20} color="#FFC107" />
            <Text style={styles.title}>
              {isPT ? 'Atraso' : 'Running Late'}
            </Text>
          </View>
          <Pressable onPress={handleClose} hitSlop={12}>
            <X size={24} color="#6C6C6C" />
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} style={styles.content}>
          <Text style={styles.sectionTitle}>
            {isPT ? 'QUANTO TEMPO?' : 'HOW LATE?'}
          </Text>
          <View style={styles.timeGrid}>
            {DELAY_TIMES.map((time) => (
              <TimeButton
                key={time.value}
                label={isPT ? time.labelPT : time.label}
                selected={selectedTime === time.value}
                onPress={() => setSelectedTime(time.value)}
              />
            ))}
          </View>

          <Text style={styles.sectionTitle}>
            {isPT ? 'MOTIVO (OPCIONAL)' : 'REASON (OPTIONAL)'}
          </Text>
          <View style={styles.reasonGrid}>
            {DELAY_REASONS.map((reason) => (
              <ReasonButton
                key={reason.value}
                emoji={reason.emoji}
                label={isPT ? reason.labelPT : reason.label}
                selected={selectedReason === reason.value}
                onPress={() => setSelectedReason(
                  selectedReason === reason.value ? null : reason.value
                )}
              />
            ))}
          </View>

          <View style={styles.locationSection}>
            <View style={styles.locationHeader}>
              <View style={styles.locationLeft}>
                <MapPin size={18} color="#4CAF50" />
                <Text style={styles.locationTitle}>
                  {isPT ? 'Compartilhar localizacao ao vivo?' : 'Share live location?'}
                </Text>
              </View>
              <Switch
                value={shareLocation}
                onValueChange={setShareLocation}
                trackColor={{ false: '#2A2A2A', true: '#4CAF50' }}
                thumbColor="#FFFFFF"
              />
            </View>

            {shareLocation && (
              <View style={styles.locationOptions}>
                <Text style={styles.locationSubtitle}>
                  {isPT ? 'Por quanto tempo?' : 'For how long?'}
                </Text>
                <View style={styles.locationTimerGrid}>
                  {LOCATION_TIMERS.map((timer) => (
                    <Pressable
                      key={timer.value}
                      style={[
                        styles.locationTimerButton,
                        locationTimer === timer.value && styles.locationTimerButtonSelected,
                      ]}
                      onPress={() => setLocationTimer(timer.value)}
                    >
                      <Text style={[
                        styles.locationTimerText,
                        locationTimer === timer.value && styles.locationTimerTextSelected,
                      ]}>
                        {isPT ? timer.labelPT : timer.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.privacyNotice}>
                  <AlertTriangle size={14} color="#FFC107" />
                  <Text style={styles.privacyText}>
                    {isPT
                      ? 'Autorizacao exclusiva e revogavel a qualquer momento. Como no WhatsApp. Visivel apenas para quem espera (organizador, anfitriao, etc.).'
                      : 'Exclusive and revocable authorization at any time. Like WhatsApp. Visible only to those waiting (organizer, host, etc.).'}
                  </Text>
                </View>

                <Pressable
                  style={[
                    styles.confirmLocationButton,
                    locationConfirmed && styles.confirmLocationButtonActive,
                  ]}
                  onPress={() => setLocationConfirmed(!locationConfirmed)}
                >
                  <View style={[
                    styles.checkbox,
                    locationConfirmed && styles.checkboxChecked,
                  ]}>
                    {locationConfirmed && <Check size={14} color="#FFFFFF" />}
                  </View>
                  <Text style={styles.confirmLocationText}>
                    {isPT
                      ? 'Confirmo e autorizo compartilhamento'
                      : 'I confirm and authorize sharing'}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {hasTicket && (
            <View style={styles.ticketSection}>
              <View style={styles.ticketHeader}>
                <Text style={styles.ticketTitle}>
                  {isPT ? 'Liberar vaga para revenda?' : 'Release spot for resale?'}
                </Text>
              </View>
              <Text style={styles.ticketSubtitle}>
                {isPT
                  ? 'Se nao conseguir chegar, libere sua vaga para a fila de espera'
                  : 'If you can\'t make it, release your spot to the waiting list'}
              </Text>
              <Pressable
                style={[
                  styles.ticketButton,
                  releaseTicket && styles.ticketButtonActive,
                ]}
                onPress={() => setReleaseTicket(!releaseTicket)}
              >
                <View style={[
                  styles.checkbox,
                  releaseTicket && styles.checkboxCheckedYellow,
                ]}>
                  {releaseTicket && <Check size={14} color="#000000" />}
                </View>
                <Text style={[
                  styles.ticketButtonText,
                  releaseTicket && styles.ticketButtonTextActive,
                ]}>
                  {isPT
                    ? 'Liberar para revenda dinamica'
                    : 'Release for dynamic resale'}
                </Text>
              </Pressable>
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            style={[
              styles.sendButton,
              !selectedTime && styles.sendButtonDisabled,
            ]}
            onPress={handleConfirm}
            disabled={!selectedTime}
          >
            <LinearGradient
              colors={selectedTime ? ['#FFC107', '#FFB300', '#F57F17'] : ['#3A3A3A', '#2A2A2A']}
              style={styles.sendGradient}
            >
              <Text style={[
                styles.sendButtonText,
                !selectedTime && styles.sendButtonTextDisabled,
              ]}>
                {isPT ? 'ENVIAR AVISO' : 'SEND NOTICE'}
              </Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'flex-end',
  },
  modal: {
    backgroundColor: '#1A1A1A',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 20,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6C6C6C',
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  timeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 28,
  },
  timeButton: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    backgroundColor: '#2A2A2A',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2A2A2A',
  },
  timeButtonSelected: {
    borderColor: '#FFC107',
    backgroundColor: 'rgba(255, 193, 7, 0.15)',
  },
  timeButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#8C8C8C',
  },
  timeButtonTextSelected: {
    color: '#FFC107',
  },
  reasonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 28,
  },
  reasonButton: {
    width: 80,
    paddingVertical: 12,
    backgroundColor: '#2A2A2A',
    borderRadius: 14,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#2A2A2A',
  },
  reasonButtonSelected: {
    borderColor: '#FFC107',
    backgroundColor: 'rgba(255, 193, 7, 0.1)',
  },
  reasonEmoji: {
    fontSize: 28,
    marginBottom: 4,
  },
  reasonLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6C6C6C',
  },
  reasonLabelSelected: {
    color: '#FFC107',
  },
  locationSection: {
    backgroundColor: '#141414',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  locationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  locationLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  locationTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    flex: 1,
  },
  locationOptions: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
  },
  locationSubtitle: {
    fontSize: 13,
    color: '#8C8C8C',
    marginBottom: 12,
  },
  locationTimerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  locationTimerButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#2A2A2A',
    borderRadius: 10,
  },
  locationTimerButtonSelected: {
    backgroundColor: '#4CAF50',
  },
  locationTimerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8C8C8C',
  },
  locationTimerTextSelected: {
    color: '#FFFFFF',
  },
  privacyNotice: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 193, 7, 0.1)',
    borderRadius: 10,
    padding: 12,
    gap: 10,
    marginBottom: 16,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    color: '#ACACAC',
    lineHeight: 18,
  },
  confirmLocationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: '#2A2A2A',
    borderRadius: 12,
  },
  confirmLocationButtonActive: {
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#4C4C4C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  checkboxCheckedYellow: {
    backgroundColor: '#FFC107',
    borderColor: '#FFC107',
  },
  confirmLocationText: {
    fontSize: 14,
    color: '#ACACAC',
    fontWeight: '500',
    flex: 1,
  },
  ticketSection: {
    backgroundColor: '#141414',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#FFC107',
    borderStyle: 'dashed',
  },
  ticketHeader: {
    marginBottom: 8,
  },
  ticketTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFC107',
  },
  ticketSubtitle: {
    fontSize: 13,
    color: '#8C8C8C',
    marginBottom: 14,
    lineHeight: 18,
  },
  ticketButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: '#2A2A2A',
    borderRadius: 12,
  },
  ticketButtonActive: {
    backgroundColor: 'rgba(255, 193, 7, 0.2)',
  },
  ticketButtonText: {
    fontSize: 14,
    color: '#8C8C8C',
    fontWeight: '500',
  },
  ticketButtonTextActive: {
    color: '#FFC107',
  },
  footer: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
  },
  sendButton: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  sendButtonDisabled: {
    opacity: 0.6,
  },
  sendGradient: {
    paddingVertical: 18,
    alignItems: 'center',
  },
  sendButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#000000',
    letterSpacing: 1.5,
  },
  sendButtonTextDisabled: {
    color: '#6C6C6C',
  },
});
