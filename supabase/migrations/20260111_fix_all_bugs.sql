-- ============================================================
-- CORREÇÃO COMPLETA - BUGS RLS + QUICK MESSAGES
-- Execute TODAS estas caixas no Supabase SQL Editor
-- ============================================================

-- ============================================================
-- CAIXA 1: Garantir RLS da tabela responses funciona
-- ============================================================
DROP POLICY IF EXISTS "Anyone can create responses" ON responses;
DROP POLICY IF EXISTS "Anyone can view responses" ON responses;
DROP POLICY IF EXISTS "Anyone can update their own responses" ON responses;
DROP POLICY IF EXISTS "Anyone can delete their own responses" ON responses;
DROP POLICY IF EXISTS "Host can mark responses as read" ON responses;

-- Permitir criar respostas (convites)
CREATE POLICY "Anyone can create responses"
  ON responses FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Permitir ver respostas
CREATE POLICY "Anyone can view responses"
  ON responses FOR SELECT
  TO authenticated
  USING (true);

-- Permitir atualizar respostas
CREATE POLICY "Anyone can update responses"
  ON responses FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Permitir deletar respostas
CREATE POLICY "Anyone can delete responses"
  ON responses FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- CAIXA 2: Criar tabela quick_messages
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
-- CAIXA 3: Criar índices
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_quick_messages_event ON quick_messages(event_id);
CREATE INDEX IF NOT EXISTS idx_quick_messages_sender ON quick_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_quick_messages_recipient ON quick_messages(recipient_id);
CREATE INDEX IF NOT EXISTS idx_quick_messages_read ON quick_messages(read);

-- ============================================================
-- CAIXA 4: Habilitar RLS e criar políticas
-- ============================================================
ALTER TABLE quick_messages ENABLE ROW LEVEL SECURITY;

-- Participantes podem ver mensagens (enviadas ou recebidas)
CREATE POLICY "Users can view their quick messages"
  ON quick_messages FOR SELECT
  TO authenticated
  USING (sender_id = auth.uid() OR recipient_id = auth.uid());

-- Participantes podem criar mensagens
CREATE POLICY "Users can create quick messages"
  ON quick_messages FOR INSERT
  TO authenticated
  WITH CHECK (sender_id = auth.uid());

-- Destinatários podem marcar como lida
CREATE POLICY "Recipients can mark as read"
  ON quick_messages FOR UPDATE
  TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

-- Remetentes podem deletar suas mensagens
CREATE POLICY "Senders can delete their messages"
  ON quick_messages FOR DELETE
  TO authenticated
  USING (sender_id = auth.uid());

-- ============================================================
-- CAIXA 5: Habilitar Realtime para quick_messages
-- ============================================================
-- IMPORTANTE: Depois de rodar este SQL, vá em:
-- Database → Replication → Selecione a tabela "quick_messages" → Enable
ALTER PUBLICATION supabase_realtime ADD TABLE quick_messages;
