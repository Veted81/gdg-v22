import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, Dimensions, ActivityIndicator, TextInput, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useRootNavigationState } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { TrafficLightLogo } from '@/components/TrafficLightLogo';
import { useAuth } from '@/contexts/AuthContext';
import { User, Lock, Phone, Eye, EyeOff, Check, X } from 'lucide-react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant: 'primary' | 'secondary';
  loading?: boolean;
  disabled?: boolean;
};

function ActionButton({ title, onPress, variant, loading, disabled }: ButtonProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const colors = variant === 'primary'
    ? ['#4CAF50', '#43A047', '#388E3C']
    : ['#2A2A2A', '#1F1F1F', '#1A1A1A'];

  return (
    <AnimatedPressable
      onPressIn={() => { scale.value = withSpring(0.96); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onPress}
      disabled={loading || disabled}
      style={[styles.buttonWrapper, animatedStyle, disabled && styles.buttonDisabled]}
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.button}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.buttonText}>{title}</Text>
        )}
      </LinearGradient>
    </AnimatedPressable>
  );
}

export default function LoginScreen() {
  const { signInWithPassword, signUpWithPassword, checkUsernameAvailable, checkPhoneAvailable, user, loading: authLoading } = useAuth();
  const router = useRouter();
  
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Estado para verificação de username
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);
  
  // Estado para verificação de telefone
  const [phoneAvailable, setPhoneAvailable] = useState<boolean | null>(null);
  const [checkingPhone, setCheckingPhone] = useState(false);

  // Verificar se navegação está pronta
  const rootNavigationState = useRootNavigationState();
  const navigationReady = rootNavigationState?.key != null;

  // Redirect if already logged in
  useEffect(() => {
    if (navigationReady && !authLoading && user) {
      router.replace('/');
    }
  }, [user, authLoading, router, navigationReady]);

  // Verificar username em tempo real (só no modo cadastro)
  useEffect(() => {
    if (mode !== 'signup' || username.length < 3) {
      setUsernameAvailable(null);
      return;
    }

    // Debounce de 500ms
    const timer = setTimeout(async () => {
      setCheckingUsername(true);
      const available = await checkUsernameAvailable(username);
      setUsernameAvailable(available);
      setCheckingUsername(false);
    }, 500);

    return () => clearTimeout(timer);
  }, [username, mode]);

  // Verificar telefone em tempo real (só no modo cadastro)
  useEffect(() => {
    const cleanedPhone = phone.replace(/\D/g, '');
    if (mode !== 'signup' || cleanedPhone.length < 10) {
      setPhoneAvailable(null);
      return;
    }

    // Debounce de 500ms
    const timer = setTimeout(async () => {
      setCheckingPhone(true);
      const available = await checkPhoneAvailable(phone);
      setPhoneAvailable(available);
      setCheckingPhone(false);
    }, 500);

    return () => clearTimeout(timer);
  }, [phone, mode]);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError('Preencha todos os campos');
      return;
    }

    setLoading(true);
    setError(null);
    
    const result = await signInWithPassword(username.trim(), password);
    
    if (!result.success) {
      setError(result.error || 'Erro ao fazer login');
    }
    setLoading(false);
  };

  const handleSignup = async () => {
    if (!username.trim() || !password.trim() || !phone.trim()) {
      setError('Preencha todos os campos');
      return;
    }

    if (password.length < 6) {
      setError('Senha deve ter pelo menos 6 caracteres');
      return;
    }

    if (username.length < 3) {
      setError('Username deve ter pelo menos 3 caracteres');
      return;
    }

    // Verificar se username está disponível
    if (usernameAvailable === false) {
      setError('Username já existe. Escolha outro.');
      return;
    }

    // Verificar se telefone está disponível - DEVE ser true explicitamente
    if (phoneAvailable !== true) {
      // Fazer verificação novamente para garantir
      setCheckingPhone(true);
      const available = await checkPhoneAvailable(phone);
      setCheckingPhone(false);
      
      if (!available) {
        setError('Este número de telefone já está cadastrado.');
        setPhoneAvailable(false);
        return;
      }
      setPhoneAvailable(true);
    }

    setLoading(true);
    setError(null);
    
    const result = await signUpWithPassword(username.trim(), password, phone.trim());
    
    setLoading(false);
    
    if (!result.success) {
      setError(result.error || 'Erro ao criar conta');
      return;
    }
    
    // Sucesso - o AuthContext vai redirecionar automaticamente
  };

  const toggleMode = () => {
    setMode(mode === 'login' ? 'signup' : 'login');
    setError(null);
    setUsername('');
    setPassword('');
    setPhone('');
    setUsernameAvailable(null);
    setPhoneAvailable(null);
  };

  // Show loading while checking auth
  if (authLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  // Botão desabilitado se username ou telefone não disponível (no modo signup)
  const isSignupDisabled = 
    !username.trim() || 
    !password.trim() || 
    !phone.trim() || 
    username.length < 3 ||
    password.length < 6 ||
    usernameAvailable === false ||
    phoneAvailable === false ||
    checkingUsername ||
    checkingPhone;

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.titleSection}>
          <Text style={styles.logo}>GDG</Text>
          <Text style={styles.tagline}>Go Don't Go</Text>
        </View>

        <View style={styles.trafficLightSection}>
          <TrafficLightLogo size="medium" />
        </View>

        <View style={styles.formSection}>
          <Text style={styles.welcomeText}>
            {mode === 'login' ? 'Entrar' : 'Criar Conta'}
          </Text>

          {error && (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* Username */}
          <View style={styles.inputContainer}>
            <User size={20} color="#666" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Username"
              placeholderTextColor="#666"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {/* Indicador de disponibilidade (só no signup) */}
            {mode === 'signup' && username.length >= 3 && (
              <View style={styles.usernameStatus}>
                {checkingUsername ? (
                  <ActivityIndicator size="small" color="#666" />
                ) : usernameAvailable === true ? (
                  <Check size={20} color="#4CAF50" />
                ) : usernameAvailable === false ? (
                  <X size={20} color="#F44336" />
                ) : null}
              </View>
            )}
          </View>

          {/* Mensagem de username indisponível */}
          {mode === 'signup' && usernameAvailable === false && (
            <Text style={styles.usernameError}>
              Username já existe. Escolha outro.
            </Text>
          )}

          {/* Mensagem de username disponível */}
          {mode === 'signup' && usernameAvailable === true && (
            <Text style={styles.usernameSuccess}>
              Username disponível!
            </Text>
          )}

          {/* Password */}
          <View style={styles.inputContainer}>
            <Lock size={20} color="#666" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Senha"
              placeholderTextColor="#666"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
            />
            <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeButton}>
              {showPassword ? (
                <EyeOff size={20} color="#666" />
              ) : (
                <Eye size={20} color="#666" />
              )}
            </Pressable>
          </View>

          {/* Phone (only for signup) */}
          {mode === 'signup' && (
            <>
              <View style={styles.inputContainer}>
                <Phone size={20} color="#666" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Telefone (ex: +55 11 99999-9999)"
                  placeholderTextColor="#666"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
                {/* Indicador de disponibilidade de telefone */}
                {phone.replace(/\D/g, '').length >= 10 && (
                  <View style={styles.usernameStatus}>
                    {checkingPhone ? (
                      <ActivityIndicator size="small" color="#666" />
                    ) : phoneAvailable === true ? (
                      <Check size={20} color="#4CAF50" />
                    ) : phoneAvailable === false ? (
                      <X size={20} color="#F44336" />
                    ) : null}
                  </View>
                )}
              </View>

              {/* Mensagem de telefone indisponível */}
              {phoneAvailable === false && (
                <Text style={styles.usernameError}>
                  Este número já está cadastrado.
                </Text>
              )}

              {/* Mensagem de telefone disponível */}
              {phoneAvailable === true && (
                <Text style={styles.usernameSuccess}>
                  Número disponível!
                </Text>
              )}
            </>
          )}

          <View style={styles.buttonContainer}>
            <ActionButton
              title={mode === 'login' ? 'Entrar' : 'Cadastrar'}
              onPress={mode === 'login' ? handleLogin : handleSignup}
              variant="primary"
              loading={loading}
              disabled={mode === 'login' 
                ? (!username.trim() || !password.trim())
                : isSignupDisabled
              }
            />
          </View>

          <Pressable onPress={toggleMode} style={styles.toggleButton}>
            <Text style={styles.toggleText}>
              {mode === 'login' 
                ? 'Não tem conta? Criar conta' 
                : 'Já tem conta? Entrar'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 28,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0D0D0D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleSection: {
    paddingTop: SCREEN_HEIGHT * 0.06,
    alignItems: 'center',
  },
  logo: {
    fontSize: 56,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 10,
    textShadowColor: 'rgba(76, 175, 80, 0.3)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 20,
  },
  tagline: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6C6C6C',
    letterSpacing: 4,
    marginTop: 6,
  },
  trafficLightSection: {
    alignItems: 'center',
    paddingVertical: SCREEN_HEIGHT * 0.02,
  },
  formSection: {
    flex: 1,
    paddingTop: SCREEN_HEIGHT * 0.02,
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 24,
  },
  errorContainer: {
    backgroundColor: 'rgba(244, 67, 54, 0.15)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: '#F44336',
    textAlign: 'center',
    fontSize: 14,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    marginBottom: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    paddingVertical: 16,
  },
  eyeButton: {
    padding: 8,
  },
  usernameStatus: {
    marginLeft: 8,
  },
  usernameError: {
    color: '#F44336',
    fontSize: 12,
    marginTop: -12,
    marginBottom: 12,
    marginLeft: 16,
  },
  usernameSuccess: {
    color: '#4CAF50',
    fontSize: 12,
    marginTop: -12,
    marginBottom: 12,
    marginLeft: 16,
  },
  buttonContainer: {
    marginTop: 8,
  },
  buttonWrapper: {
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  button: {
    paddingVertical: 18,
    paddingHorizontal: 24,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  toggleButton: {
    marginTop: 24,
    paddingVertical: 12,
  },
  toggleText: {
    color: '#4CAF50',
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
  },
});
