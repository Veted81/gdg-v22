-- ============================================================
-- RESET COMPLETO DAS POLICIES - EXECUTE EM ORDEM
-- ============================================================

-- ============================================================
-- CAIXA 1: Resetar policies da tabela responses
-- ============================================================
DROP POLICY IF EXISTS "Anyone can create responses" ON responses;
DROP POLICY IF EXISTS "Anyone can view responses" ON responses;
DROP POLICY IF EXISTS "Anyone can update responses" ON responses;
DROP POLICY IF EXISTS "Anyone can update their own responses" ON responses;
DROP POLICY IF EXISTS "Anyone can delete responses" ON responses;
DROP POLICY IF EXISTS "Anyone can delete their own responses" ON responses;
DROP POLICY IF EXISTS "Host can mark responses as read" ON responses;

CREATE POLICY "responses_insert" ON responses FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "responses_select" ON responses FOR SELECT TO authenticated USING (true);
CREATE POLICY "responses_update" ON responses FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "responses_delete" ON responses FOR DELETE TO authenticated USING (true);

-- ============================================================
-- CAIXA 2: Resetar e recriar tabela quick_messages
-- ============================================================
DROP TABLE IF EXISTS quick_messages CASCADE;

CREATE TABLE quick_messages (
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
-- CAIXA 3: Criar índices e RLS para quick_messages
-- ============================================================
CREATE INDEX idx_qm_event ON quick_messages(event_id);
CREATE INDEX idx_qm_sender ON quick_messages(sender_id);
CREATE INDEX idx_qm_recipient ON quick_messages(recipient_id);
CREATE INDEX idx_qm_read ON quick_messages(read);

ALTER TABLE quick_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "qm_insert" ON quick_messages FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "qm_select" ON quick_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "qm_update" ON quick_messages FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "qm_delete" ON quick_messages FOR DELETE TO authenticated USING (true);

-- ============================================================
-- CAIXA 4: Habilitar Realtime
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE quick_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE responses;
