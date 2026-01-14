import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = Constants.expoConfig?.extra?.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  phone_number: string | null;
  email: string | null;
  priority_contacts: string[];
  created_at: string;
  updated_at: string;
};

export type Event = {
  id: string;
  title: string;
  emoji_type: string;
  event_date: string;
  event_time: string;
  link_code: string;
  created_at: string;
  created_by?: string;
};

export type Response = {
  id: string;
  event_id: string;
  signal: 'green' | 'yellow' | 'red';
  delay_time?: string;
  user_identifier: string;
  user_id?: string;
  created_at: string;
  updated_at: string;
};

export type Contact = {
  id: string;
  user_id: string;
  contact_id: string;
  priority: 'high' | 'medium' | 'low';
  is_mutual: boolean;
  created_at: string;
  contact?: {
    id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  };
};

export type SearchedUser = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
};
