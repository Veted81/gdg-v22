-- Adicionar coluna read (se não existir)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'responses' AND column_name = 'read'
  ) THEN
    ALTER TABLE responses ADD COLUMN read boolean DEFAULT false;
  END IF;
END $$;

-- Tornar user_identifier nullable (era NOT NULL)
ALTER TABLE responses ALTER COLUMN user_identifier DROP NOT NULL;

-- Atualizar constraint do signal para aceitar 'pending'
ALTER TABLE responses DROP CONSTRAINT IF EXISTS responses_signal_check;
ALTER TABLE responses ADD CONSTRAINT responses_signal_check 
  CHECK (signal IN ('green', 'yellow', 'red', 'pending'));

-- Index para read
CREATE INDEX IF NOT EXISTS idx_responses_read ON responses(read);
