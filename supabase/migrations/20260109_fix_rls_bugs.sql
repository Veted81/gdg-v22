-- ============================================================
-- CORREÇÃO DOS 3 BUGS - RLS POLICIES
-- Execute este SQL no Supabase SQL Editor
-- ============================================================

-- BUG 1: OK não persiste (anfitrião não consegue marcar read=true)
-- Adicionar policy para anfitrião atualizar respostas dos eventos dele
DROP POLICY IF EXISTS "Host can mark responses as read" ON responses;
CREATE POLICY "Host can mark responses as read"
  ON responses FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM events 
      WHERE events.id = responses.event_id 
      AND events.created_by = auth.uid()
    )
  );

-- BUG 2: Nick mostra "Anonymous User" (não consegue ler profiles de outros)
-- Permitir que usuários autenticados vejam todos os profiles
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Anyone can check username availability" ON profiles;
DROP POLICY IF EXISTS "Authenticated users can view all profiles" ON profiles;

CREATE POLICY "Authenticated users can view all profiles"
  ON profiles FOR SELECT
  TO authenticated
  USING (true);

-- BUG 3: Emoji do host não aparece (convidados não veem host_notifications)
-- Criar tabela se não existir e adicionar policies

CREATE TABLE IF NOT EXISTS host_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES events(id) ON DELETE CASCADE,
  host_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_type text,
  emoji text,
  message text,
  read_by uuid,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_host_notifications_event_id ON host_notifications(event_id);

ALTER TABLE host_notifications ENABLE ROW LEVEL SECURITY;

-- Remover policies antigas
DROP POLICY IF EXISTS "Host can create notifications" ON host_notifications;
DROP POLICY IF EXISTS "Host can update notifications" ON host_notifications;
DROP POLICY IF EXISTS "Guests can view notifications for their events" ON host_notifications;
DROP POLICY IF EXISTS "Guests can mark notifications as read" ON host_notifications;

-- Anfitrião pode criar notificações
CREATE POLICY "Host can create notifications"
  ON host_notifications FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM events 
      WHERE events.id = event_id 
      AND events.created_by = auth.uid()
    )
  );

-- Anfitrião pode atualizar suas notificações
CREATE POLICY "Host can update notifications"
  ON host_notifications FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM events 
      WHERE events.id = event_id 
      AND events.created_by = auth.uid()
    )
  );

-- Convidados podem VER notificações dos eventos onde foram convidados
CREATE POLICY "Guests can view notifications for their events"
  ON host_notifications FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM responses 
      WHERE responses.event_id = host_notifications.event_id 
      AND responses.user_id = auth.uid()
    )
    OR
    EXISTS (
      SELECT 1 FROM events 
      WHERE events.id = host_notifications.event_id 
      AND events.created_by = auth.uid()
    )
  );
