-- ============================================================
-- FIX DEFINITIVO: Recriar constraint users_email_key
-- que foi removida pelo fix_validacao_email_duplicado.sql
-- O trigger handle_new_user referencia essa constraint pelo nome
-- ============================================================

-- PASSO 1: Remover email travado pelo diagnóstico automático
DELETE FROM auth.users WHERE email = 'teste86@gmail.com';
DELETE FROM public.users WHERE email = 'teste86@gmail.com';

-- Confirmação
DO $$
BEGIN
  RAISE NOTICE 'Email teste86@gmail.com limpo: auth=%, public=%',
    NOT EXISTS(SELECT 1 FROM auth.users WHERE email = 'teste86@gmail.com'),
    NOT EXISTS(SELECT 1 FROM public.users WHERE email = 'teste86@gmail.com');
END $$;

-- PASSO 2: Remover o índice criado pelo script anterior
-- (conflita com o handle_new_user)
DROP INDEX IF EXISTS public.idx_users_email_lower;

-- PASSO 3: Recriar a constraint original que o trigger espera encontrar
-- Primeiro garantir que não há duplicatas que impeçam a criação
DO $$
DECLARE
  dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO dup_count
  FROM (
    SELECT LOWER(TRIM(email)), COUNT(*)
    FROM public.users
    WHERE email IS NOT NULL AND deleted_at IS NULL
    GROUP BY LOWER(TRIM(email))
    HAVING COUNT(*) > 1
  ) dups;
  
  IF dup_count > 0 THEN
    RAISE WARNING 'Existem % e-mails duplicados ativos. Removendo duplicatas antes...', dup_count;
    -- Soft-delete os duplicados mais recentes
    UPDATE public.users u
    SET deleted_at = NOW()
    WHERE id IN (
      SELECT u2.id
      FROM public.users u2
      WHERE u2.email IS NOT NULL AND u2.deleted_at IS NULL
        AND EXISTS (
          SELECT 1 FROM public.users u3
          WHERE LOWER(TRIM(u3.email)) = LOWER(TRIM(u2.email))
            AND u3.id < u2.id
            AND u3.deleted_at IS NULL
        )
    );
    RAISE NOTICE 'Duplicatas removidas.';
  ELSE
    RAISE NOTICE 'Nenhuma duplicata de email encontrada.';
  END IF;
END $$;

-- Recriar a constraint que o handle_new_user espera
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_email_key;
ALTER TABLE public.users 
  ADD CONSTRAINT users_email_key UNIQUE (email);

-- PASSO 4: Desabilitar o trigger normalize_email (causa conflito)
-- O handle_new_user já normaliza o email — dois BEFORE triggers interferem
ALTER TABLE public.users DISABLE TRIGGER trg_users_normalize_email_trigger;

-- PASSO 5: Confirmação final
DO $$
BEGIN
  -- Verificar se a constraint foi criada
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_key') THEN
    RAISE NOTICE '✅ Constraint users_email_key criada com sucesso.';
  ELSE
    RAISE WARNING '❌ Falha ao criar constraint users_email_key.';
  END IF;
  
  -- Verificar se o índice problemático foi removido
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_users_email_lower') THEN
    RAISE NOTICE '✅ Índice idx_users_email_lower removido.';
  ELSE
    RAISE WARNING '❌ Índice idx_users_email_lower ainda existe.';
  END IF;

  RAISE NOTICE '✅ Fix aplicado. Teste o cadastro de teste86@gmail.com agora.';
END $$;
