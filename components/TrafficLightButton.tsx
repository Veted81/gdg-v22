import { Pressable, Text, StyleSheet, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

type TrafficLightButtonProps = {
  type: 'green' | 'yellow' | 'red';
  label: string;
  subtitle: string;
  onPress: () => void;
  selected?: boolean;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function TrafficLightButton({ type, label, subtitle, onPress, selected }: TrafficLightButtonProps) {
  const scale = useSharedValue(1);
  const elevation = useSharedValue(0);

  const colors = {
    green: '#4CAF50',
    yellow: '#FFC107',
    red: '#F44336',
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    shadowOpacity: 0.2 + elevation.value * 0.1,
    shadowRadius: 20 + elevation.value * 5,
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.95);
    elevation.value = withSpring(0);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1);
    elevation.value = withSpring(1);
  };

  return (
    <AnimatedPressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: colors[type] },
        animatedStyle,
        selected && styles.selected,
      ]}
    >
      <Text style={styles.emoji}>{label}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 140,
    height: 140,
    borderRadius: 70,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  selected: {
    transform: [{ scale: 1.05 }],
    shadowOpacity: 0.4,
    shadowRadius: 25,
  },
  emoji: {
    fontSize: 48,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
    textAlign: 'center',
  },
});
