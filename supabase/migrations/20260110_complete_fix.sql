-- ============================================================
-- GDG - MIGRATION COMPLETA DEFINITIVA - 10 Janeiro 2026
-- Execute TODO este SQL no Supabase SQL Editor de uma vez
-- ============================================================

-- PARTE 1: Adicionar colunas para login
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone_number text;

-- PARTE 2: Limpar TODAS as policies de profiles
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Anyone can check username availability" ON profiles;
DROP POLICY IF EXISTS "Authenticated users can view all profiles" ON profiles;
DROP POLICY IF EXISTS "anyone_can_view_profiles" ON profiles;
DROP POLICY IF EXISTS "authenticated_users_can_view_profiles" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;
DROP POLICY IF EXISTS "profiles_select_policy" ON profiles;
DROP POLICY IF EXISTS "profiles_update_policy" ON profiles;
DROP POLICY IF EXISTS "profiles_insert_policy" ON profiles;

-- PARTE 3: Criar policies corretas para profiles (PERMISSIVAS)
CREATE POLICY "profiles_select_policy" ON profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_update_policy" ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles_insert_policy" ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- PARTE 4: Limpar TODAS as policies de responses
DROP POLICY IF EXISTS "Host can mark responses as read" ON responses;
DROP POLICY IF EXISTS "host_can_update_responses_for_own_events" ON responses;
DROP POLICY IF EXISTS "host_can_update_responses" ON responses;
DROP POLICY IF EXISTS "Users can update own response" ON responses;
DROP POLICY IF EXISTS "users_and_host_can_update_responses" ON responses;
DROP POLICY IF EXISTS "responses_update_policy" ON responses;

-- PARTE 5: Criar policy correta para responses (host pode marcar como lido)
CREATE POLICY "responses_update_policy" ON responses FOR UPDATE TO authenticated 
USING (
  user_id = auth.uid() 
  OR 
  EXISTS (SELECT 1 FROM events WHERE events.id = responses.event_id AND events.created_by = auth.uid())
);

-- PARTE 6: Criar tabela host_notifications se não existir
CREATE TABLE IF NOT EXISTS host_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES events(id) ON DELETE CASCADE,
  host_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_type text,
  emoji text,
  message text,
  read_by uuid[],
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_host_notifications_event_id ON host_notifications(event_id);
ALTER TABLE host_notifications ENABLE ROW LEVEL SECURITY;

-- PARTE 7: Limpar TODAS as policies de host_notifications
DROP POLICY IF EXISTS "Host can create notifications" ON host_notifications;
DROP POLICY IF EXISTS "Host can update notifications" ON host_notifications;
DROP POLICY IF EXISTS "Guests can view notifications for their events" ON host_notifications;
DROP POLICY IF EXISTS "Guests can mark notifications as read" ON host_notifications;
DROP POLICY IF EXISTS "host_can_insert_notifications" ON host_notifications;
DROP POLICY IF EXISTS "host_can_update_notifications" ON host_notifications;
DROP POLICY IF EXISTS "guests_can_view_notifications" ON host_notifications;
DROP POLICY IF EXISTS "host_notifications_insert_policy" ON host_notifications;
DROP POLICY IF EXISTS "host_notifications_update_policy" ON host_notifications;
DROP POLICY IF EXISTS "host_notifications_select_policy" ON host_notifications;

-- PARTE 8: Criar policies corretas para host_notifications
-- Anfitrião pode criar
CREATE POLICY "host_notifications_insert_policy" ON host_notifications FOR INSERT TO authenticated 
WITH CHECK (
  EXISTS (SELECT 1 FROM events WHERE events.id = event_id AND events.created_by = auth.uid())
);

-- Anfitrião pode atualizar
CREATE POLICY "host_notifications_update_policy" ON host_notifications FOR UPDATE TO authenticated 
USING (
  EXISTS (SELECT 1 FROM events WHERE events.id = event_id AND events.created_by = auth.uid())
);

-- QUALQUER PESSOA AUTENTICADA pode ver (simplificando para garantir que funcione)
CREATE POLICY "host_notifications_select_policy" ON host_notifications FOR SELECT TO authenticated 
USING (true);

-- PARTE 9: Verificar resultado
SELECT tablename, policyname, cmd FROM pg_policies 
WHERE tablename IN ('profiles', 'host_notifications', 'responses')
ORDER BY tablename, policyname;
