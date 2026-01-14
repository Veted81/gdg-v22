-- ============================================================
-- GDG - MIGRAÇÃO DEFINITIVA - CORREÇÃO DE TODOS OS BUGS
-- Execute TODAS estas caixas no Supabase SQL Editor EM ORDEM
-- Data: 11 Janeiro 2026
-- ============================================================

-- ============================================================
-- CAIXA 1: Limpar e resetar TODAS as policies de responses
-- ============================================================
DROP POLICY IF EXISTS "Anyone can create responses" ON responses;
DROP POLICY IF EXISTS "Anyone can view responses" ON responses;
DROP POLICY IF EXISTS "Anyone can update responses" ON responses;
DROP POLICY IF EXISTS "Anyone can update their own responses" ON responses;
DROP POLICY IF EXISTS "Anyone can delete responses" ON responses;
DROP POLICY IF EXISTS "Anyone can delete their own responses" ON responses;
DROP POLICY IF EXISTS "Host can mark responses as read" ON responses;
DROP POLICY IF EXISTS "responses_insert" ON responses;
DROP POLICY IF EXISTS "responses_select" ON responses;
DROP POLICY IF EXISTS "responses_update" ON responses;
DROP POLICY IF EXISTS "responses_delete" ON responses;
DROP POLICY IF EXISTS "responses_update_policy" ON responses;

-- Policies totalmente permissivas para responses
CREATE POLICY "responses_full_insert" ON responses FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "responses_full_select" ON responses FOR SELECT TO authenticated USING (true);
CREATE POLICY "responses_full_update" ON responses FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "responses_full_delete" ON responses FOR DELETE TO authenticated USING (true);

-- ============================================================
-- CAIXA 2: Garantir que tabela quick_messages existe e está correta
-- ============================================================
CREATE TABLE IF NOT EXISTS quick_messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message_type TEXT NOT NULL,
  message_emoji TEXT NOT NULL,
  message_text TEXT NOT NULL,
  read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- CAIXA 3: Criar índices para quick_messages (se não existirem)
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_qm_event_id ON quick_messages(event_id);
CREATE INDEX IF NOT EXISTS idx_qm_sender_id ON quick_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_qm_recipient_id ON quick_messages(recipient_id);
CREATE INDEX IF NOT EXISTS idx_qm_read ON quick_messages(read);
CREATE INDEX IF NOT EXISTS idx_qm_created ON quick_messages(created_at);

-- ============================================================
-- CAIXA 4: Limpar e resetar policies de quick_messages
-- ============================================================
DROP POLICY IF EXISTS "Users can view their quick messages" ON quick_messages;
DROP POLICY IF EXISTS "Users can create quick messages" ON quick_messages;
DROP POLICY IF EXISTS "Recipients can mark as read" ON quick_messages;
DROP POLICY IF EXISTS "Senders can delete their messages" ON quick_messages;
DROP POLICY IF EXISTS "qm_insert" ON quick_messages;
DROP POLICY IF EXISTS "qm_select" ON quick_messages;
DROP POLICY IF EXISTS "qm_update" ON quick_messages;
DROP POLICY IF EXISTS "qm_delete" ON quick_messages;

ALTER TABLE quick_messages ENABLE ROW LEVEL SECURITY;

-- Policies totalmente permissivas para quick_messages
CREATE POLICY "qm_full_insert" ON quick_messages FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "qm_full_select" ON quick_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "qm_full_update" ON quick_messages FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "qm_full_delete" ON quick_messages FOR DELETE TO authenticated USING (true);

-- ============================================================
-- CAIXA 5: Garantir que host_notifications tem target_user_id
-- ============================================================
ALTER TABLE host_notifications ADD COLUMN IF NOT EXISTS target_user_id UUID REFERENCES auth.users(id);
ALTER TABLE host_notifications ADD COLUMN IF NOT EXISTS type TEXT;

CREATE INDEX IF NOT EXISTS idx_hn_target_user ON host_notifications(target_user_id);
CREATE INDEX IF NOT EXISTS idx_hn_event_id ON host_notifications(event_id);
CREATE INDEX IF NOT EXISTS idx_hn_type ON host_notifications(type);

-- ============================================================
-- CAIXA 6: Limpar e resetar policies de host_notifications
-- ============================================================
DROP POLICY IF EXISTS "Host can create notifications" ON host_notifications;
DROP POLICY IF EXISTS "Host can update notifications" ON host_notifications;
DROP POLICY IF EXISTS "Guests can view notifications for their events" ON host_notifications;
DROP POLICY IF EXISTS "Guests can mark notifications as read" ON host_notifications;
DROP POLICY IF EXISTS "Users can view notifications for their events or directed to them" ON host_notifications;
DROP POLICY IF EXISTS "Hosts can create notifications" ON host_notifications;
DROP POLICY IF EXISTS "host_notifications_insert_policy" ON host_notifications;
DROP POLICY IF EXISTS "host_notifications_update_policy" ON host_notifications;
DROP POLICY IF EXISTS "host_notifications_select_policy" ON host_notifications;

ALTER TABLE host_notifications ENABLE ROW LEVEL SECURITY;

-- Policies totalmente permissivas para host_notifications
CREATE POLICY "hn_full_insert" ON host_notifications FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "hn_full_select" ON host_notifications FOR SELECT TO authenticated USING (true);
CREATE POLICY "hn_full_update" ON host_notifications FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "hn_full_delete" ON host_notifications FOR DELETE TO authenticated USING (true);

-- ============================================================
-- CAIXA 7: Habilitar Realtime para TODAS as tabelas necessárias
-- ============================================================
-- Primeiro, remover se já existirem para evitar erro
DO $$
BEGIN
  -- Tentar remover e adicionar
  BEGIN
    ALTER PUBLICATION supabase_realtime DROP TABLE IF EXISTS quick_messages;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  
  BEGIN
    ALTER PUBLICATION supabase_realtime DROP TABLE IF EXISTS responses;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  
  BEGIN
    ALTER PUBLICATION supabase_realtime DROP TABLE IF EXISTS host_notifications;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
END $$;

-- Agora adicionar
ALTER PUBLICATION supabase_realtime ADD TABLE quick_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE responses;
ALTER PUBLICATION supabase_realtime ADD TABLE host_notifications;

-- ============================================================
-- CAIXA 8: Verificar resultado final
-- ============================================================
SELECT 'POLICIES:' as info;
SELECT tablename, policyname, cmd FROM pg_policies 
WHERE tablename IN ('responses', 'quick_messages', 'host_notifications')
ORDER BY tablename, policyname;

SELECT 'REALTIME:' as info;
SELECT schemaname, tablename 
FROM pg_publication_tables 
WHERE pubname = 'supabase_realtime' 
AND tablename IN ('quick_messages', 'responses', 'host_notifications');

-- ============================================================
-- IMPORTANTE: Após executar, vá em Database → Replication
-- e verifique se estas tabelas estão com Realtime habilitado:
-- - quick_messages ✓
-- - responses ✓  
-- - host_notifications ✓
-- ============================================================
