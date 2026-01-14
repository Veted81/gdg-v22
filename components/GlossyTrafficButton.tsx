import { Pressable, Text, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

type GlossyTrafficButtonProps = {
  type: 'green' | 'yellow' | 'red';
  label: string;
  subtitle: string;
  onPress: () => void;
  selected?: boolean;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function GlossyTrafficButton({ type, label, subtitle, onPress, selected }: GlossyTrafficButtonProps) {
  const scale = useSharedValue(1);

  const colors = {
    green: ['#4CAF50', '#45A049', '#2E7D32'],
    yellow: ['#FFC107', '#FFB300', '#F57F17'],
    red: ['#F44336', '#E53935', '#C62828'],
  };

  const glowColors = {
    green: 'rgba(76, 175, 80, 0.4)',
    yellow: 'rgba(255, 193, 7, 0.4)',
    red: 'rgba(244, 67, 54, 0.4)',
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.95);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1);
  };

  return (
    <AnimatedPressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      style={[styles.container, animatedStyle]}
    >
      <View style={[styles.outerRing, { backgroundColor: glowColors[type] }]}>
        <LinearGradient
          colors={colors[type]}
          style={[styles.button, selected && styles.selected]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.glossOverlay} />
          <View style={styles.reflection} />

          <Text style={styles.emoji}>{label}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </LinearGradient>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 12,
  },
  outerRing: {
    borderRadius: 100,
    padding: 6,
  },
  button: {
    width: 180,
    height: 180,
    borderRadius: 90,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 12,
    overflow: 'hidden',
  },
  selected: {
    transform: [{ scale: 1.1 }],
  },
  glossOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 90,
  },
  reflection: {
    position: 'absolute',
    top: 20,
    left: 30,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  emoji: {
    fontSize: 64,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
});
