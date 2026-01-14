-- Migration: 20260110_add_target_user_notifications.sql
-- Adicionar campo target_user_id para notificações direcionadas (como 👍 do host para guest específico)

-- 1. Adicionar coluna target_user_id (nullable, pois nem todas notificações são direcionadas)
ALTER TABLE host_notifications 
ADD COLUMN IF NOT EXISTS target_user_id UUID REFERENCES auth.users(id);

-- 2. Criar índice para busca eficiente
CREATE INDEX IF NOT EXISTS idx_host_notifications_target_user 
ON host_notifications (target_user_id) 
WHERE target_user_id IS NOT NULL;

-- 3. Atualizar RLS para permitir que usuários vejam notificações direcionadas a eles
DROP POLICY IF EXISTS "Users can view notifications for their events" ON host_notifications;

CREATE POLICY "Users can view notifications for their events or directed to them" ON host_notifications
  FOR SELECT USING (
    -- Pode ver se é o host
    host_id = auth.uid() 
    OR 
    -- Pode ver se é convidado do evento
    event_id IN (SELECT event_id FROM responses WHERE user_id = auth.uid())
    OR
    -- Pode ver se a notificação é direcionada a ele
    target_user_id = auth.uid()
  );

-- 4. Garantir que hosts possam criar notificações
DROP POLICY IF EXISTS "Hosts can create notifications" ON host_notifications;

CREATE POLICY "Hosts can create notifications" ON host_notifications
  FOR INSERT WITH CHECK (
    host_id = auth.uid()
  );
