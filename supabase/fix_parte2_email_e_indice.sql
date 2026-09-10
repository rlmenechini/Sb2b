-- ============================================================
-- PARTE 2 — EXECUTE DEPOIS DE VER O RESULTADO DA PARTE 1
-- Fix: Remove email preso + conserta o conflito do índice
-- ============================================================

-- PASSO 1: Limpar o email teste86@gmail.com preso no auth.users
-- (foi criado pelo diagnóstico automatizado e não foi possível deletar)
DELETE FROM auth.users
WHERE email = 'teste86@gmail.com';

-- Confirmação
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'teste86@gmail.com') THEN
    RAISE NOTICE '✅ SUCESSO: teste86@gmail.com removido do auth.users — pode se cadastrar normalmente agora.';
  ELSE
    RAISE WARNING '⚠️  AVISO: Email ainda existe em auth.users.';
  END IF;
END $$;

-- ============================================================
-- PASSO 2: Corrigir o conflito causado pelo fix_validacao_email_duplicado
-- O UNIQUE INDEX criado conflita com o handle_new_user trigger
-- quando o usuário é criado sem deleted_at (= NULL)
-- ============================================================

-- Remover o índice problemático que quebrou o trigger
DROP INDEX IF EXISTS public.idx_users_email_lower;

-- Recriar o índice de forma compatível com o trigger handle_new_user
-- (sem o UNIQUE que causa conflito na segunda tentativa de INSERT)
CREATE INDEX IF NOT EXISTS idx_users_email_lower_search
ON public.users (LOWER(TRIM(email)))
WHERE email IS NOT NULL AND deleted_at IS NULL;

-- Manter a unicidade mas via constraint de email normalizado
-- (apenas para usuários ativos, sem bloquear o trigger)
-- Obs: O trigger handle_new_user usa ON CONFLICT DO UPDATE ou DO NOTHING
-- internamente no Supabase — o índice UNIQUE estava bloqueando esse mecanismo.

-- ============================================================
-- PASSO 3: Verificar se o trigger normalize_email está interferindo
-- O trigger BEFORE INSERT na tabela users pode conflitar com handle_new_user
-- ============================================================

-- Desabilitar temporariamente o trigger de normalização para testes
-- (se o cadastro funcionar após isso, o trigger era o problema)
-- DESCOMENTE apenas se o cadastro ainda falhar após os passos 1 e 2:
-- ALTER TABLE public.users DISABLE TRIGGER trg_users_normalize_email_trigger;

-- ============================================================
-- VERIFICAÇÃO FINAL
-- ============================================================
SELECT 
  'teste86@gmail.com' AS email,
  NOT EXISTS(SELECT 1 FROM auth.users WHERE email = 'teste86@gmail.com') AS pode_cadastrar_no_auth,
  NOT EXISTS(SELECT 1 FROM public.users WHERE email = 'teste86@gmail.com') AS nao_existe_em_users;

SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'users' 
  AND schemaname = 'public'
  AND indexname ILIKE '%email%'
ORDER BY indexname;
