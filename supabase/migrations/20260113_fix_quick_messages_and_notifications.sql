-- Migration: 20260113_fix_quick_messages_and_notifications.sql
-- Correções finais para GDG v21

-- =============================================
-- PARTE 1: Tornar event_id NULLABLE em quick_messages
-- Permite mensagens diretas sem evento (como "Quero Conversar")
-- =============================================
ALTER TABLE quick_messages ALTER COLUMN event_id DROP NOT NULL;

-- =============================================
-- PARTE 2: Adicionar índice para buscar notificações por host_id
-- HOST precisa ver notificações de quem aceitou seus eventos
-- =============================================
CREATE INDEX IF NOT EXISTS idx_host_notifications_host_id ON host_notifications(host_id);

-- =============================================
-- PARTE 3: Garantir que host_notifications tem todas as colunas necessárias
-- =============================================
-- host_id = quem criou o evento (HOST)
-- target_user_id = quem gerou a notificação (GUEST que aceitou)
-- Assim: HOST vê onde host_id = ele
--        GUEST vê onde target_user_id = ele E é confirmação do host

-- Verificar se host_id existe, se não criar
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'host_notifications' AND column_name = 'host_id'
  ) THEN
    ALTER TABLE host_notifications ADD COLUMN host_id UUID REFERENCES auth.users(id);
  END IF;
END $$;

-- =============================================
-- PARTE 4: Atualizar policies para host_notifications
-- HOST pode ver notificações dos seus eventos
-- =============================================
DROP POLICY IF EXISTS "host_notifications_select_policy" ON host_notifications;
CREATE POLICY "host_notifications_select_policy" ON host_notifications FOR SELECT TO authenticated 
USING (
  -- HOST pode ver notificações dos eventos que ele criou
  host_id = auth.uid()
  OR
  -- GUEST pode ver notificações direcionadas a ele
  target_user_id = auth.uid()
  OR
  -- Fallback: pode ver se está relacionado ao evento via responses
  EXISTS (SELECT 1 FROM responses WHERE responses.event_id = host_notifications.event_id AND responses.user_id = auth.uid())
);

-- =============================================
-- PARTE 5: Permitir delete para limpar notificações
-- =============================================
DROP POLICY IF EXISTS "host_notifications_delete_policy" ON host_notifications;
CREATE POLICY "host_notifications_delete_policy" ON host_notifications FOR DELETE TO authenticated 
USING (
  host_id = auth.uid() OR target_user_id = auth.uid()
);

-- =============================================
-- VERIFICAÇÃO FINAL
-- =============================================
DO $$
BEGIN
  RAISE NOTICE 'Migration 20260113 aplicada com sucesso!';
  RAISE NOTICE 'quick_messages.event_id agora é nullable';
  RAISE NOTICE 'host_notifications tem índice em host_id';
END $$;
