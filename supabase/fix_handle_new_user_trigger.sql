-- ============================================================
-- FIX: Problema causado por fix_validacao_email_duplicado.sql
-- O script anterior criou um UNIQUE INDEX e um trigger BEFORE INSERT
-- que quebrou o handle_new_user trigger do Supabase Auth.
--
-- Este script:
-- 1. Remove o email travado em auth.users (teste86@gmail.com) 
-- 2. Corrige o handle_new_user para usar ON CONFLICT
-- 3. Mantém o índice único mas de forma compatível
-- ============================================================

-- ============================================================
-- PARTE 1: Limpar o email preso no auth.users
-- (criado pelo nosso script de diagnóstico que não pôde deletar)
-- ============================================================

-- Deletar do auth.users o email travado (requer service_role)
DELETE FROM auth.users
WHERE email = 'teste86@gmail.com';

-- Confirmar limpeza
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'teste86@gmail.com') THEN
    RAISE NOTICE 'OK: teste86@gmail.com removido do auth.users';
  ELSE
    RAISE WARNING 'AVISO: Não foi possível remover teste86@gmail.com do auth.users';
  END IF;
END $$;

-- ============================================================
-- PARTE 2: Ver o handle_new_user atual (para diagnóstico)
-- ============================================================
SELECT pg_get_functiondef(oid) AS definicao
FROM pg_proc
WHERE proname = 'handle_new_user';

-- ============================================================
-- PARTE 3: Recriar handle_new_user com ON CONFLICT seguro
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cpf          TEXT;
  v_name         TEXT;
  v_phone        TEXT;
  v_gender       TEXT;
  v_birth_date   DATE;
  v_address      JSONB;
  v_marketing    BOOLEAN;
BEGIN
  -- Extrair metadados vindos do auth.signUp options.data
  v_cpf        := COALESCE(NEW.raw_user_meta_data->>'cpf', '');
  v_name       := COALESCE(NEW.raw_user_meta_data->>'name', NEW.email);
  v_phone      := COALESCE(NEW.raw_user_meta_data->>'phone', '');
  v_gender     := COALESCE(NEW.raw_user_meta_data->>'gender', '');
  v_marketing  := COALESCE((NEW.raw_user_meta_data->>'marketing_opt_in')::boolean, false);
  v_address    := COALESCE(NEW.raw_user_meta_data->'address', '{}'::jsonb);

  -- Parse seguro de birth_date (pode vir em vários formatos)
  BEGIN
    v_birth_date := (NEW.raw_user_meta_data->>'birth_date')::DATE;
  EXCEPTION WHEN others THEN
    v_birth_date := NULL;
  END;

  -- INSERT com ON CONFLICT para tolerar retentativas sem lançar erro
  INSERT INTO public.users (
    id,
    auth_id,
    email,
    name,
    cpf,
    phone,
    gender,
    birth_date,
    address,
    role,
    marketing_opt_in,
    must_reset_password,
    created_at,
    updated_at
  )
  VALUES (
    'u_' || EXTRACT(EPOCH FROM NOW())::BIGINT::TEXT || '_' || SUBSTRING(NEW.id::TEXT, 1, 6),
    NEW.id,
    LOWER(TRIM(NEW.email)),
    v_name,
    v_cpf,
    v_phone,
    v_gender,
    v_birth_date,
    v_address,
    'customer',
    v_marketing,
    false,
    NOW(),
    NOW()
  )
  ON CONFLICT (auth_id) DO NOTHING;  -- Seguro para retentativas

  RETURN NEW;
END;
$$;

-- Garantir que o trigger está registrado corretamente
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- PARTE 4: Ajustar o UNIQUE INDEX para não bloquear o trigger
-- O índice antigo não tinha suporte a ON CONFLICT por auth_id
-- ============================================================

-- Manter o índice de email único (mas o ON CONFLICT no trigger
-- usa auth_id, então precisamos garantir que auth_id também tem constraint)
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_auth_id_key;
ALTER TABLE public.users ADD CONSTRAINT users_auth_id_key UNIQUE (auth_id);

-- ============================================================
-- VERIFICAÇÃO FINAL
-- ============================================================

-- Confirmar triggers ativos
SELECT tgname, tgenabled
FROM pg_trigger t
JOIN pg_class c ON t.tgrelid = c.oid
WHERE c.relname = 'users' AND tgname ILIKE '%on_auth%'
UNION ALL
SELECT tgname, tgenabled
FROM pg_trigger t
JOIN pg_class c ON t.tgrelid = c.oid
WHERE c.relname = 'users' AND tgname ILIKE '%normalize%';

-- Confirmar que teste86@gmail.com pode ser cadastrado novamente
SELECT 'Email liberado para novo cadastro' AS status
WHERE NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'teste86@gmail.com')
  AND NOT EXISTS (SELECT 1 FROM public.users WHERE email = 'teste86@gmail.com');
