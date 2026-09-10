-- ============================================================
-- PARTE 1 — EXECUTE PRIMEIRO
-- Diagnóstico: ver o trigger atual e o estado do email
-- ============================================================

-- 1a. Ver definição atual do handle_new_user
SELECT pg_get_functiondef(oid) AS definicao
FROM pg_proc
WHERE proname = 'handle_new_user';

-- 1b. Verificar estado do email problemático
SELECT 
  (SELECT COUNT(*) FROM auth.users WHERE email = 'teste86@gmail.com') AS no_auth,
  (SELECT COUNT(*) FROM public.users WHERE email = 'teste86@gmail.com') AS no_users_publico;

-- 1c. Verificar todos os índices na tabela users
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'users' AND schemaname = 'public'
ORDER BY indexname;

-- 1d. Ver todos os triggers na tabela users
SELECT trigger_name, event_manipulation, action_timing
FROM information_schema.triggers
WHERE event_object_table = 'users'
ORDER BY trigger_name;
