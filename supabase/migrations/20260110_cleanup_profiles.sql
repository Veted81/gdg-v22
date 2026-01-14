-- Migration: 20260110_cleanup_profiles.sql
-- Limpar perfis de teste (sem email/senha válido)
-- Manter apenas: eliasteste e eliasteste2

-- 1. Ver quais perfis serão deletados (executar primeiro para verificar)
-- SELECT id, username, email, phone_number FROM profiles WHERE email IS NULL;

-- 2. Deletar perfis sem email (são os que não têm senha)
DELETE FROM profiles WHERE email IS NULL;

-- 3. Verificar resultado
-- SELECT id, username, email, phone_number FROM profiles;

-- 4. Criar índice único para telefone (evitar duplicados)
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_phone_unique 
ON profiles (phone_number) 
WHERE phone_number IS NOT NULL AND phone_number != '';

-- 5. Criar índice único para username (case insensitive)
DROP INDEX IF EXISTS idx_profiles_username_lower;
CREATE UNIQUE INDEX idx_profiles_username_unique 
ON profiles (LOWER(username));
