import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { View, Text, StyleSheet, Pressable, Animated } from 'react-native';

type TrafficLightLogoProps = {
  size?: 'normal' | 'large';
  pendingCount?: number;
  cancelledCount?: number;
  greenEmoji?: string | null;  // Emoji do host na luz verde
  greenConfirmCount?: number;  // Quantidade de eventos confirmados pelo host
  medicalPending?: { count: number; context: string | null }; // Convites médicos pendentes
  showGreenThumb?: boolean; // 👍 fora da luz verde (resposta recebida)
  onGreenPress?: () => void;
  onYellowPress?: () => void;
  onRedPress?: () => void;
};

export function TrafficLightLogo({
  size = 'normal',
  pendingCount = 0,
  cancelledCount = 0,
  greenEmoji = null,
  greenConfirmCount = 0,
  medicalPending = { count: 0, context: null },
  showGreenThumb = false,
  onGreenPress,
  onYellowPress,
  onRedPress,
}: TrafficLightLogoProps) {
  const isLarge = size === 'large';
  const lightSize = isLarge ? 90 : 70;
  const lightRadius = lightSize / 2;
  const boxWidth = isLarge ? 130 : 100;
  const boxPadding = isLarge ? 18 : 14;
  
  const respondFontSize = isLarge ? 12 : 9;
  const numberFontSize = isLarge ? 24 : 18;
  const cancelFontSize = isLarge ? 10 : 8;
  const emojiFontSize = isLarge ? 32 : 28;

  // Determinar em qual luz mostrar a cruz médica
  const showMedicalOnGreen = medicalPending.context === 'visit';
  const showMedicalOnYellow = medicalPending.context === 'appointment';
  const showMedicalOnRed = medicalPending.context === 'emergency';

  // Componente da cruz médica
  const MedicalCross = ({ color }: { color: string }) => (
    <View style={[styles.medicalCrossContainer, { backgroundColor: color }]}>
      <Text style={styles.medicalCrossText}>✚</Text>
      {medicalPending.count > 0 && (
        <View style={styles.medicalBadge}>
          <Text style={styles.medicalBadgeText}>{medicalPending.count}</Text>
        </View>
      )}
    </View>
  );

  const GreenLightContent = () => (
    <LinearGradient
      colors={['#66BB6A', '#4CAF50', '#43A047', '#2E7D32']}
      style={[styles.lightGradient, { borderRadius: lightRadius - 3 }]}
    >
      <View style={styles.lightShine} />
      <View style={styles.lightReflection} />
      {greenEmoji && (
        <View style={styles.greenEmojiContainer}>
          <Text style={{ fontSize: emojiFontSize }}>{greenEmoji}</Text>
          {greenConfirmCount > 1 && (
            <View style={styles.greenBadge}>
              <Text style={styles.greenBadgeText}>{greenConfirmCount}</Text>
            </View>
          )}
        </View>
      )}
      {showMedicalOnGreen && (
        <View style={styles.respondContainer}>
          <Text style={[styles.respondText, { fontSize: respondFontSize }]}>URGENT</Text>
          <Text style={[styles.respondNumber, { fontSize: numberFontSize }]}>{medicalPending.count}</Text>
        </View>
      )}
    </LinearGradient>
  );

  const RedLightContent = () => (
    <LinearGradient
      colors={['#EF5350', '#F44336', '#E53935', '#C62828']}
      style={[styles.lightGradient, { borderRadius: lightRadius - 3 }]}
    >
      <View style={styles.lightShine} />
      <View style={styles.lightReflection} />
      {cancelledCount > 0 && !showMedicalOnRed && (
        <View style={styles.respondContainer}>
          <Text style={[styles.cancelText, { fontSize: cancelFontSize }]}>CANCEL</Text>
          <Text style={[styles.respondNumber, { fontSize: numberFontSize, color: '#FFF' }]}>{cancelledCount}</Text>
        </View>
      )}
      {showMedicalOnRed && (
        <View style={styles.respondContainer}>
          <Text style={[styles.cancelText, { fontSize: cancelFontSize }]}>EMERG</Text>
          <Text style={[styles.respondNumber, { fontSize: numberFontSize, color: '#FFF' }]}>{medicalPending.count}</Text>
        </View>
      )}
    </LinearGradient>
  );

  return (
    <View style={styles.container}>
      <View style={[styles.box, { width: boxWidth, borderRadius: 24 }]}>  
        <LinearGradient
          colors={['#3C3C3C', '#2C2C2C', '#1A1A1A']}
          style={[styles.boxGradient, { padding: boxPadding, borderRadius: 24 }]}
        >
          <View style={styles.lightContainer}>
            {/* GREEN LIGHT - SEMPRE CLICÁVEL */}
            <View style={styles.lightRow}>
              {showMedicalOnGreen && <MedicalCross color="#4CAF50" />}
              {showGreenThumb && (
                <View style={styles.greenThumbContainer}>
                  <Text style={styles.greenThumbText}>👍</Text>
                </View>
              )}
              <Pressable
                onPress={onGreenPress}
                style={[styles.lightOuter, styles.greenOuter, { width: lightSize, height: lightSize, borderRadius: lightRadius }]}
              >
                <GreenLightContent />
              </Pressable>
            </View>

            {/* YELLOW LIGHT - SEMPRE CLICÁVEL */}
            <View style={styles.lightRow}>
              {showMedicalOnYellow && <MedicalCross color="#FFC107" />}
              <Pressable
                onPress={onYellowPress}
                style={[styles.lightOuter, styles.yellowOuter, { width: lightSize, height: lightSize, borderRadius: lightRadius }]}
              >
                <LinearGradient
                  colors={['#FFEE58', '#FFC107', '#FFB300', '#F57F17']}
                  style={[styles.lightGradient, styles.yellowContent, { borderRadius: lightRadius - 3 }]}
                >
                  <View style={styles.lightShine} />
                  <View style={styles.lightReflection} />
                  {pendingCount > 0 && !showMedicalOnYellow && (
                    <View style={styles.respondContainer}>
                      <Text style={[styles.respondText, { fontSize: respondFontSize }]}>RESPOND</Text>
                      <Text style={[styles.respondNumber, { fontSize: numberFontSize }]}>{pendingCount}</Text>
                    </View>
                  )}
                  {showMedicalOnYellow && (
                    <View style={styles.respondContainer}>
                      <Text style={[styles.respondText, { fontSize: respondFontSize }]}>MEDICAL</Text>
                      <Text style={[styles.respondNumber, { fontSize: numberFontSize }]}>{medicalPending.count}</Text>
                    </View>
                  )}
                </LinearGradient>
              </Pressable>
            </View>

            {/* RED LIGHT - SEMPRE CLICÁVEL */}
            <View style={styles.lightRow}>
              {showMedicalOnRed && <MedicalCross color="#F44336" />}
              <Pressable
                onPress={onRedPress}
                style={[styles.lightOuter, styles.redOuter, { width: lightSize, height: lightSize, borderRadius: lightRadius }]}
              >
                <RedLightContent />
              </Pressable>
            </View>
          </View>
        </LinearGradient>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    alignItems: 'center',
  },
  box: { 
    overflow: 'hidden', 
    shadowColor: '#000', 
    shadowOffset: { width: 0, height: 12 }, 
    shadowOpacity: 0.6, 
    shadowRadius: 16, 
    elevation: 12,
  },
  boxGradient: { 
    borderRadius: 24,
  },
  lightContainer: { 
    alignItems: 'center', 
    gap: 10,
  },
  lightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lightOuter: { 
    padding: 3, 
    shadowOffset: { width: 0, height: 4 }, 
    shadowOpacity: 0.4, 
    shadowRadius: 8, 
    elevation: 8,
  },
  greenOuter: { 
    backgroundColor: '#1B5E20', 
    shadowColor: '#4CAF50',
  },
  yellowOuter: { 
    backgroundColor: '#E65100', 
    shadowColor: '#FFC107',
  },
  redOuter: { 
    backgroundColor: '#B71C1C', 
    shadowColor: '#F44336',
  },
  lightGradient: { 
    width: '100%', 
    height: '100%', 
    justifyContent: 'center', 
    alignItems: 'center', 
    overflow: 'hidden',
  },
  yellowContent: { 
    justifyContent: 'center', 
    alignItems: 'center',
  },
  lightShine: { 
    position: 'absolute', 
    top: 0, 
    left: 0, 
    right: 0, 
    height: '50%', 
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  lightReflection: { 
    position: 'absolute', 
    top: 8, 
    left: 10, 
    width: 14, 
    height: 14, 
    borderRadius: 7, 
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  respondContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  respondText: {
    fontWeight: 'bold',
    color: '#000',
    letterSpacing: 0.5,
  },
  cancelText: {
    fontWeight: 'bold',
    color: '#FFF',
    letterSpacing: 0.5,
  },
  respondNumber: {
    fontWeight: 'bold',
    color: '#000',
    marginTop: -2,
  },
  greenEmojiContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  greenBadge: {
    position: 'absolute',
    top: -8,
    right: -12,
    backgroundColor: '#FFF',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  greenBadgeText: {
    color: '#4CAF50',
    fontSize: 11,
    fontWeight: 'bold',
  },
  // Cruz médica
  medicalCrossContainer: {
    width: 28,
    height: 28,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: -8,
    zIndex: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  medicalCrossText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  medicalBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#FFF',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  medicalBadgeText: {
    color: '#000',
    fontSize: 10,
    fontWeight: 'bold',
  },
  // 👍 fora da luz verde
  greenThumbContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: -10,
    zIndex: 10,
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 6,
  },
  greenThumbText: {
    fontSize: 18,
  },
});
