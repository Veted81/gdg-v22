import { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withRepeat, withTiming } from 'react-native-reanimated';
import { AtSign, Check, X } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useDeepLink } from '@/app/_layout';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const USERNAME_REGEX = /^[a-z0-9_]+$/;
const MIN_LENGTH = 3;
const MAX_LENGTH = 30;

export default function SetupUsernameScreen() {
  const router = useRouter();
  const { user, updateProfile } = useAuth();
  const { pendingLink, clearPendingLink } = useDeepLink();
  const [username, setUsername] = useState('');
  const [checking, setChecking] = useState(false);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const buttonScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0.3);

  useEffect(() => {
    glowOpacity.value = withRepeat(
      withTiming(0.6, { duration: 1500 }),
      -1,
      true
    );
  }, []);

  const buttonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  const glowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  useEffect(() => {
    const checkAvailability = async () => {
      const normalizedUsername = username.toLowerCase().trim();

      if (!normalizedUsername) {
        setIsAvailable(null);
        setError(null);
        return;
      }

      if (normalizedUsername.length < MIN_LENGTH) {
        setIsAvailable(false);
        setError(`Minimum ${MIN_LENGTH} characters`);
        return;
      }

      if (normalizedUsername.length > MAX_LENGTH) {
        setIsAvailable(false);
        setError(`Maximum ${MAX_LENGTH} characters`);
        return;
      }

      if (!USERNAME_REGEX.test(normalizedUsername)) {
        setIsAvailable(false);
        setError('Only lowercase letters, numbers, and underscores');
        return;
      }

      setChecking(true);
      setError(null);

      try {
        const { data, error: rpcError } = await supabase
          .rpc('check_username_available', { desired_username: normalizedUsername });

        if (rpcError) throw rpcError;
        setIsAvailable(data);
        if (!data) {
          setError('Username already taken');
        }
      } catch (err) {
        console.error('Error checking username:', err);
        setError('Could not verify availability');
        setIsAvailable(null);
      } finally {
        setChecking(false);
      }
    };

    const debounce = setTimeout(checkAvailability, 500);
    return () => clearTimeout(debounce);
  }, [username]);

  const handleSave = async () => {
    if (!isAvailable || !user) return;

    setSaving(true);
    try {
      await updateProfile({ username: username.toLowerCase().trim() });

      if (pendingLink) {
        const { code, inviter } = pendingLink;
        clearPendingLink();
        router.replace({
          pathname: `/event/${code}`,
          params: inviter ? { inviter } : undefined,
        });
      } else {
        router.replace('/');
      }
    } catch (err) {
      setError('Failed to save username');
    } finally {
      setSaving(false);
    }
  };

  const getStatusIcon = () => {
    if (checking) {
      return <ActivityIndicator size="small" color="#4CAF50" />;
    }
    if (isAvailable === true) {
      return <Check size={20} color="#4CAF50" />;
    }
    if (isAvailable === false) {
      return <X size={20} color="#F44336" />;
    }
    return null;
  };

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.glowBackground, glowAnimatedStyle]} />

      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <AtSign size={48} color="#4CAF50" />
        </View>

        <Text style={styles.title}>Choose Your Username</Text>
        <Text style={styles.subtitle}>
          This will be your unique GDG identity.{'\n'}
          Others can find you with @{username || 'username'}
        </Text>

        <View style={styles.inputContainer}>
          <Text style={styles.atSymbol}>@</Text>
          <TextInput
            style={styles.input}
            placeholder="username"
            placeholderTextColor="#4C4C4C"
            value={username}
            onChangeText={(text) => setUsername(text.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={MAX_LENGTH}
          />
          <View style={styles.statusIcon}>
            {getStatusIcon()}
          </View>
        </View>

        {error && (
          <Text style={styles.errorText}>{error}</Text>
        )}

        {isAvailable && (
          <Text style={styles.availableText}>Username is available!</Text>
        )}

        <View style={styles.rules}>
          <Text style={styles.ruleText}>3-30 characters</Text>
          <Text style={styles.ruleDot}>-</Text>
          <Text style={styles.ruleText}>letters, numbers, underscores</Text>
        </View>

        <AnimatedPressable
          onPressIn={() => { buttonScale.value = withSpring(0.96); }}
          onPressOut={() => { buttonScale.value = withSpring(1); }}
          onPress={handleSave}
          disabled={!isAvailable || saving}
          style={[styles.buttonWrapper, buttonAnimatedStyle, (!isAvailable || saving) && styles.buttonDisabled]}
        >
          <LinearGradient
            colors={isAvailable ? ['#4CAF50', '#43A047', '#388E3C'] : ['#333', '#222', '#111']}
            style={styles.button}
          >
            <View style={styles.buttonShine} />
            <Text style={styles.buttonText}>
              {saving ? 'SAVING...' : 'CLAIM USERNAME'}
            </Text>
          </LinearGradient>
        </AnimatedPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  glowBackground: {
    position: 'absolute',
    top: '20%',
    left: '50%',
    width: 300,
    height: 300,
    marginLeft: -150,
    borderRadius: 150,
    backgroundColor: '#4CAF50',
    opacity: 0.3,
  },
  content: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: 120,
    alignItems: 'center',
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#1A1A1A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#4CAF50',
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1,
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: '#8C8C8C',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 40,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    paddingHorizontal: 20,
    width: '100%',
    borderWidth: 2,
    borderColor: '#2A2A2A',
  },
  atSymbol: {
    fontSize: 24,
    fontWeight: '700',
    color: '#4CAF50',
    marginRight: 4,
  },
  input: {
    flex: 1,
    fontSize: 24,
    fontWeight: '600',
    color: '#FFFFFF',
    paddingVertical: 18,
  },
  statusIcon: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 13,
    color: '#F44336',
    marginTop: 12,
  },
  availableText: {
    fontSize: 13,
    color: '#4CAF50',
    marginTop: 12,
  },
  rules: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    gap: 8,
  },
  ruleText: {
    fontSize: 12,
    color: '#6C6C6C',
  },
  ruleDot: {
    fontSize: 12,
    color: '#4C4C4C',
  },
  buttonWrapper: {
    borderRadius: 20,
    marginTop: 48,
    width: '100%',
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  buttonDisabled: {
    shadowOpacity: 0,
  },
  button: {
    paddingVertical: 20,
    paddingHorizontal: 32,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  buttonShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '50%',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 2,
  },
});
