-- Migration: 20260110_sms_auth_cleanup.sql
-- Esta migration limpa perfis de teste e prepara o banco para autenticação por SMS

-- ============================================
-- 1. IDENTIFICAR E LISTAR PERFIS DE TESTE
-- ============================================

-- Perfis com email fake @gdg.app que podem ter problemas:
-- (Execute este SELECT primeiro para ver o que será afetado)

-- SELECT 
--   id, 
--   username, 
--   email, 
--   phone_number, 
--   created_at
-- FROM profiles
-- WHERE email LIKE '%@gdg.app'
-- ORDER BY created_at DESC;

-- ============================================
-- 2. OPÇÃO A: MANTER PERFIS, LIMPAR EMAILS
-- ============================================
-- Se quiser manter os perfis mas remover o email fake:

-- UPDATE profiles
-- SET email = NULL
-- WHERE email LIKE '%@gdg.app';

-- ============================================
-- 3. OPÇÃO B: DELETAR PERFIS SEM TELEFONE REAL
-- ============================================
-- Remove perfis que não têm telefone verificado:

-- DELETE FROM profiles
-- WHERE phone_number IS NULL 
--    OR phone_number = ''
--    OR email LIKE '%@gdg.app';

-- ============================================
-- 4. FUNÇÃO PARA VERIFICAR USERNAME ÚNICO
-- ============================================

-- Garante que não existem usernames duplicados
CREATE OR REPLACE FUNCTION check_username_unique()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Verificar se username já existe (ignorando o próprio registro)
  IF EXISTS (
    SELECT 1 FROM profiles 
    WHERE LOWER(username) = LOWER(NEW.username) 
    AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) THEN
    RAISE EXCEPTION 'Username já existe: %', NEW.username;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Trigger para verificar username antes de inserir/atualizar
DROP TRIGGER IF EXISTS trigger_check_username ON profiles;
CREATE TRIGGER trigger_check_username
  BEFORE INSERT OR UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION check_username_unique();

-- ============================================
-- 5. ÍNDICES PARA PERFORMANCE
-- ============================================

-- Índice para busca rápida por username (case-insensitive)
CREATE INDEX IF NOT EXISTS idx_profiles_username_lower 
ON profiles (LOWER(username));

-- Índice para busca por telefone
CREATE INDEX IF NOT EXISTS idx_profiles_phone 
ON profiles (phone_number) 
WHERE phone_number IS NOT NULL AND phone_number != '';

-- ============================================
-- 6. RLS PARA VERIFICAÇÃO DE USERNAME
-- ============================================

-- Permitir que qualquer usuário autenticado verifique se username existe
-- (necessário para o fluxo de cadastro)
CREATE POLICY IF NOT EXISTS "Anyone can check username availability"
ON profiles
FOR SELECT
USING (true);

-- ============================================
-- 7. LIMPEZA DE PERFIS ÓRFÃOS (OPCIONAL)
-- ============================================

-- Remove perfis que não têm usuário correspondente no auth.users
-- CUIDADO: Só execute se tiver certeza!

-- DELETE FROM profiles
-- WHERE id NOT IN (SELECT id FROM auth.users);

-- ============================================
-- 8. VERIFICAÇÃO FINAL
-- ============================================

-- Mostra estado atual dos perfis:
-- SELECT 
--   COUNT(*) as total_profiles,
--   COUNT(CASE WHEN email LIKE '%@gdg.app' THEN 1 END) as fake_email_profiles,
--   COUNT(CASE WHEN phone_number IS NOT NULL AND phone_number != '' THEN 1 END) as with_phone,
--   COUNT(CASE WHEN username IS NOT NULL THEN 1 END) as with_username
-- FROM profiles;

-- ============================================
-- NOTAS IMPORTANTES
-- ============================================

-- 📱 CONFIGURAÇÃO NO SUPABASE DASHBOARD:
-- 
-- 1. Vá em Authentication → Providers
-- 2. Habilite "Phone" 
-- 3. Para TESTES, use o provedor built-in (gratuito mas com limite)
-- 4. Para PRODUÇÃO, configure Twilio:
--    - Crie conta em twilio.com
--    - Obtenha Account SID, Auth Token e Phone Number
--    - Configure no Supabase Dashboard
--
-- 5. Em Authentication → Settings:
--    - Desabilite "Confirm email" (não usamos mais email)
--    - Configure o template de SMS se quiser personalizar
--
-- 6. OTP Settings (recomendado):
--    - OTP expiry: 300 segundos (5 minutos)
--    - Max retries: 3
--    - Rate limit: 5 requests per hour per phone

COMMENT ON TABLE profiles IS 'Perfis de usuários GDG - autenticação via SMS/OTP';
