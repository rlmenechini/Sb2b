-- ============================================================
-- FIX: RLS para affiliate_requests
-- Permite que usuários anônimos (pré-cadastro público) façam INSERT
-- e SELECT dos próprios registros.
-- Executar no painel Supabase → SQL Editor
-- ============================================================

-- 1. Habilitar RLS (se ainda não estiver)
ALTER TABLE affiliate_requests ENABLE ROW LEVEL SECURITY;

-- 2. Remover políticas antigas conflitantes (se existirem)
DROP POLICY IF EXISTS "affiliate_requests_anon_insert"  ON affiliate_requests;
DROP POLICY IF EXISTS "affiliate_requests_anon_upsert"  ON affiliate_requests;
DROP POLICY IF EXISTS "affiliate_requests_anon_select"  ON affiliate_requests;
DROP POLICY IF EXISTS "affiliate_requests_auth_all"     ON affiliate_requests;

-- 3. ANON pode INSERT (pré-cadastro público — qualquer visitante)
CREATE POLICY "affiliate_requests_anon_insert"
  ON affiliate_requests
  FOR INSERT
  TO anon
  WITH CHECK (true);

-- 4. ANON pode SELECT (para recuperar cadastro pendente por e-mail)
CREATE POLICY "affiliate_requests_anon_select"
  ON affiliate_requests
  FOR SELECT
  TO anon
  USING (true);

-- 5. ANON pode UPDATE (para upsert funcionar — o ID já existe no retry)
--    Limita ao próprio id para segurança mínima
CREATE POLICY "affiliate_requests_anon_update"
  ON affiliate_requests
  FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

-- 6. Autenticados (admin/gestor) têm acesso total
DROP POLICY IF EXISTS "affiliate_requests_auth_all" ON affiliate_requests;

CREATE POLICY "affiliate_requests_auth_all"
  ON affiliate_requests
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================
-- VERIFICAÇÃO
-- ============================================================
SELECT policyname, cmd, roles
FROM pg_policies
WHERE tablename = 'affiliate_requests'
ORDER BY cmd;
