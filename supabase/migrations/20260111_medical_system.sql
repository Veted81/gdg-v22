-- Sistema médico: adicionar campo para contexto médico nos eventos
-- Valores: 'visit' (verde), 'appointment' (amarelo), 'emergency' (vermelho), null (não é médico)

ALTER TABLE events ADD COLUMN IF NOT EXISTS medical_context TEXT CHECK (medical_context IN ('visit', 'appointment', 'emergency', NULL));

-- Comentário explicativo
COMMENT ON COLUMN events.medical_context IS 'Contexto médico do evento: visit=visita hospitalar, appointment=consulta, emergency=emergência';
