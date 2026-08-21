-- ============================================================
-- CAMADA 2: ROW LEVEL SECURITY (RLS) — ONBIO
-- Executar no painel Supabase → SQL Editor
-- ============================================================

-- ============================================================
-- 1. TABELA: commissions
-- Cada usuário vê APENAS suas próprias comissões
-- ============================================================
ALTER TABLE commissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "commissions_select_own" ON commissions;

CREATE POLICY "commissions_select_own"
  ON commissions FOR SELECT TO authenticated
  USING (
    user_id IN (SELECT id FROM users WHERE auth_id = auth.uid())
  );

-- ============================================================
-- 2. TABELA: withdrawal_requests
-- Cada usuário vê APENAS seus próprios saques
-- ============================================================
ALTER TABLE withdrawal_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "withdrawals_select_own" ON withdrawal_requests;
DROP POLICY IF EXISTS "withdrawals_insert_own" ON withdrawal_requests;

CREATE POLICY "withdrawals_select_own"
  ON withdrawal_requests FOR SELECT TO authenticated
  USING (
    user_id IN (SELECT id FROM users WHERE auth_id = auth.uid())
  );

CREATE POLICY "withdrawals_insert_own"
  ON withdrawal_requests FOR INSERT TO authenticated
  WITH CHECK (
    user_id IN (SELECT id FROM users WHERE auth_id = auth.uid())
  );

-- ============================================================
-- 3. TABELA: orders
-- Cliente: apenas seus pedidos
-- Afiliado/Gestor: seus pedidos + pedidos onde é affiliate_id ou manager_id
-- ============================================================
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "orders_select_own_or_affiliate" ON orders;

CREATE POLICY "orders_select_own_or_affiliate"
  ON orders FOR SELECT TO authenticated
  USING (
    customer_id  IN (SELECT id FROM users WHERE auth_id = auth.uid())
    OR affiliate_id IN (SELECT id FROM users WHERE auth_id = auth.uid())
    OR manager_id   IN (SELECT id FROM users WHERE auth_id = auth.uid())
  );

-- ============================================================
-- 4. TABELA: users
-- Cada usuário vê/edita apenas seu próprio registro completo.
-- Dados de hierarquia (equipe) serão expostos via VIEW pública.
-- ============================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_select_own" ON users;
DROP POLICY IF EXISTS "users_update_own" ON users;

CREATE POLICY "users_select_own"
  ON users FOR SELECT TO authenticated
  USING (auth_id = auth.uid());

CREATE POLICY "users_update_own"
  ON users FOR UPDATE TO authenticated
  USING (auth_id = auth.uid());

-- VIEW pública com apenas campos de hierarquia (sem dados sensíveis)
CREATE OR REPLACE VIEW public.users_public AS
  SELECT id, name, role, manager_id, affiliate_code, team_goal, deleted_at, created_at
  FROM users;

GRANT SELECT ON public.users_public TO authenticated;

-- ============================================================
-- 5. TABELA: performance_tracking
-- Somente service_role (Edge Function/cron) acessa — usuários comuns: bloqueado
-- ============================================================
ALTER TABLE performance_tracking ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "perf_tracking_no_access" ON performance_tracking;

CREATE POLICY "perf_tracking_no_access"
  ON performance_tracking FOR SELECT TO authenticated
  USING (false);

-- ============================================================
-- VERIFICAÇÃO FINAL
-- ============================================================
SELECT tablename, policyname, cmd, qual
FROM pg_policies
WHERE tablename IN ('commissions','withdrawal_requests','orders','users','performance_tracking')
ORDER BY tablename, policyname;
