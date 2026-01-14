import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase, Profile } from '@/lib/supabase';
import { registerForPushNotifications } from '@/lib/notifications';

type AuthContextType = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signInWithPassword: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signUpWithPassword: (username: string, password: string, phone: string) => Promise<{ success: boolean; error?: string }>;
  checkUsernameAvailable: (username: string) => Promise<boolean>;
  checkPhoneAvailable: (phone: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          console.log('Session error:', sessionError.message);
          setLoading(false);
          return;
        }
        
        if (session?.user) {
          setSession(session);
          setUser(session.user);
          await fetchProfile(session.user.id);
          registerForPushNotifications(session.user.id);
        } else {
          setLoading(false);
        }
      } catch (err: any) {
        console.log('Auth check error:', err);
        setLoading(false);
      }
    };
    
    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('Auth state changed:', event);
      
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        await fetchProfile(session.user.id);
        registerForPushNotifications(session.user.id);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching profile:', error);
      }
      setProfile(data);
    } catch (err) {
      console.error('Profile fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  };

  // Verificar se username já existe
  const checkUsernameAvailable = async (username: string): Promise<boolean> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', username.toLowerCase())
        .maybeSingle();
      
      if (error && error.code !== 'PGRST116') {
        console.error('Error checking username:', error);
        return false;
      }
      
      return !data; // true se não existe (disponível)
    } catch (err) {
      console.error('Username check error:', err);
      return false;
    }
  };

  // Verificar se telefone já existe
  const checkPhoneAvailable = async (phone: string): Promise<boolean> => {
    try {
      // Normalizar telefone (remover tudo exceto números)
      const normalizedPhone = phone.replace(/\D/g, '');
      
      if (normalizedPhone.length < 10) {
        return true; // Telefone muito curto, não verificar
      }
      
      // Buscar últimos 9 dígitos (evita problemas com código de país)
      const last9Digits = normalizedPhone.slice(-9);
      
      const { data, error } = await supabase
        .from('profiles')
        .select('id, phone_number')
        .not('phone_number', 'is', null);
      
      if (error) {
        console.error('Error checking phone:', error);
        return true; // Em caso de erro, deixa passar (verificará no servidor)
      }
      
      if (!data || data.length === 0) {
        return true; // Nenhum telefone cadastrado
      }
      
      // Verificar se algum telefone existente termina com os mesmos 9 dígitos
      const phoneExists = data.some(profile => {
        const existingNormalized = profile.phone_number?.replace(/\D/g, '') || '';
        const existingLast9 = existingNormalized.slice(-9);
        return existingLast9 === last9Digits;
      });
      
      console.log('📱 Phone check:', normalizedPhone, '→', phoneExists ? 'EXISTE' : 'DISPONÍVEL');
      
      return !phoneExists; // true se NÃO existe (disponível)
    } catch (err) {
      console.error('Phone check error:', err);
      return true; // Em caso de erro, deixa passar
    }
  };

  // Login com username + senha
  const signInWithPassword = async (username: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      setLoading(true);
      
      // Email fake baseado no username
      const fakeEmail = `${username.toLowerCase()}@gdg.app`;

      const { data, error } = await supabase.auth.signInWithPassword({
        email: fakeEmail,
        password: password,
      });

      if (error) {
        console.log('Login error:', error);
        setLoading(false);
        return { success: false, error: 'Usuário ou senha incorretos' };
      }

      if (data.user) {
        registerForPushNotifications(data.user.id);
      }

      return { success: true };
    } catch (err) {
      console.error('SignIn error:', err);
      setLoading(false);
      return { success: false, error: 'Erro ao fazer login' };
    }
  };

  // Cadastro com username + senha + telefone
  const signUpWithPassword = async (username: string, password: string, phone: string): Promise<{ success: boolean; error?: string }> => {
    try {
      setLoading(true);
      
      // VERIFICAR SE USERNAME JÁ EXISTE
      const isUsernameAvailable = await checkUsernameAvailable(username);
      if (!isUsernameAvailable) {
        setLoading(false);
        return { success: false, error: 'Username já existe. Escolha outro.' };
      }

      // VERIFICAR SE TELEFONE JÁ EXISTE
      const isPhoneAvailable = await checkPhoneAvailable(phone);
      if (!isPhoneAvailable) {
        setLoading(false);
        return { success: false, error: 'Este número de telefone já está cadastrado.' };
      }

      // Email fake baseado no username
      const fakeEmail = `${username.toLowerCase()}@gdg.app`;

      // Criar usuário no auth
      const { data, error } = await supabase.auth.signUp({
        email: fakeEmail,
        password: password,
      });

      if (error) {
        console.log('SignUp error:', error);
        setLoading(false);
        if (error.message.includes('already registered')) {
          return { success: false, error: 'Username já existe. Escolha outro.' };
        }
        return { success: false, error: error.message };
      }

      if (data.user) {
        // Criar perfil
        const { error: profileError } = await supabase
          .from('profiles')
          .upsert({
            id: data.user.id,
            username: username.toLowerCase(),
            display_name: username,
            phone_number: phone,
            email: fakeEmail,
            priority_contacts: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

        if (profileError) {
          console.log('Profile error:', profileError);
        }

        registerForPushNotifications(data.user.id);
      }

      return { success: true };
    } catch (err) {
      console.error('SignUp error:', err);
      setLoading(false);
      return { success: false, error: 'Erro ao criar conta' };
    }
  };

  const signOut = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setUser(null);
      setProfile(null);
      setSession(null);
    } catch (err) {
      console.error('Sign out error:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateProfile = async (updates: Partial<Profile>) => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', user.id);

      if (error) throw error;
      setProfile(prev => prev ? { ...prev, ...updates } : null);
    } catch (err) {
      console.error('Profile update error:', err);
      throw err;
    }
  };

  console.log('AuthContext state:', { user: !!user, loading, profile: !!profile });

  return (
    <AuthContext.Provider value={{
      session,
      user,
      profile,
      loading,
      signInWithPassword,
      signUpWithPassword,
      checkUsernameAvailable,
      checkPhoneAvailable,
      signOut,
      updateProfile,
      refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
