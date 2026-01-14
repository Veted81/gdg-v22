import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type EmojiOption = {
  emoji: string;
  label: string;
  value: string;
};

type EmojiCategory = {
  title: string;
  emojis: EmojiOption[];
};

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    title: 'Social',
    emojis: [
      { emoji: '👨‍👩‍👧', label: 'Family', value: 'family' },
      { emoji: '🎉', label: 'Party', value: 'party' },
      { emoji: '🍽️', label: 'Dinner', value: 'dinner' },
    ],
  },
  {
    title: 'Work',
    emojis: [
      { emoji: '💼', label: 'Meeting', value: 'meeting' },
      { emoji: '💻', label: 'Remote', value: 'remote' },
    ],
  },
  {
    title: 'Sports',
    emojis: [
      { emoji: '🏃', label: 'Exercise', value: 'exercise' },
      { emoji: '⚽', label: 'Game', value: 'game' },
    ],
  },
  {
    title: 'Travel',
    emojis: [
      { emoji: '✈️', label: 'Trip', value: 'trip' },
      { emoji: '🚗', label: 'Drive', value: 'drive' },
    ],
  },
  {
    title: 'Leisure',
    emojis: [
      { emoji: '🎬', label: 'Movie', value: 'movie' },
      { emoji: '☕', label: 'Coffee', value: 'coffee' },
    ],
  },
  {
    title: 'Health',
    emojis: [
      { emoji: '🤒', label: 'Sick', value: 'sick' },
      { emoji: '🏥', label: 'Medical', value: 'medical' },
    ],
  },
  {
    title: 'Traffic',
    emojis: [
      { emoji: '🚦', label: 'Traffic', value: 'traffic' },
      { emoji: '⏰', label: 'Delay', value: 'delay' },
    ],
  },
  {
    title: 'Serious',
    emojis: [
      { emoji: '⚠️', label: 'Important', value: 'important' },
      { emoji: '🙏', label: 'Ceremony', value: 'ceremony' },
    ],
  },
];

type EmojiWallProps = {
  selectedValue: string | null;
  onSelect: (value: string, emoji: string) => void;
};

function EmojiItem({ emoji, label, value, selected, onPress }: EmojiOption & { selected: boolean; onPress: () => void }) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.9);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1);
  };

  return (
    <AnimatedPressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      style={[styles.emojiItem, selected && styles.emojiItemSelected, animatedStyle]}
    >
      <Text style={styles.emojiIcon}>{emoji}</Text>
      <Text style={[styles.emojiLabel, selected && styles.emojiLabelSelected]}>{label}</Text>
    </AnimatedPressable>
  );
}

export function EmojiWall({ selectedValue, onSelect }: EmojiWallProps) {
  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {EMOJI_CATEGORIES.map((category) => (
        <View key={category.title} style={styles.category}>
          <Text style={styles.categoryTitle}>{category.title}</Text>
          <View style={styles.emojiGrid}>
            {category.emojis.map((emojiOption) => (
              <EmojiItem
                key={emojiOption.value}
                {...emojiOption}
                selected={selectedValue === emojiOption.value}
                onPress={() => onSelect(emojiOption.value, emojiOption.emoji)}
              />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  category: {
    marginBottom: 20,
  },
  categoryTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6C6C6C',
    marginBottom: 10,
    paddingHorizontal: 4,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  emojiItem: {
    width: 90,
    height: 80,
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#2A2A2A',
  },
  emojiItemSelected: {
    borderColor: '#4CAF50',
    backgroundColor: '#1A2E1A',
  },
  emojiIcon: {
    fontSize: 32,
    marginBottom: 4,
  },
  emojiLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#8C8C8C',
    textAlign: 'center',
  },
  emojiLabelSelected: {
    color: '#4CAF50',
  },
});
