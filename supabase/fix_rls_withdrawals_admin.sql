-- ============================================================
-- FIX RLS: Permissão de visualização e gestão de saques para ADMINS
-- Permite que usuários com role 'ADMIN' visualizem e atualizem todas
-- as solicitações de saque (tanto de parceiros quanto de plataforma).
-- ============================================================

-- 1. Garantir RLS habilitado na tabela
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;

-- 2. Política de SELECT para ADMIN
DROP POLICY IF EXISTS "withdrawals_select_admin" ON public.withdrawal_requests;
CREATE POLICY "withdrawals_select_admin"
  ON public.withdrawal_requests
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE users.auth_id = auth.uid()
        AND users.role = 'ADMIN'
    )
  );

-- 3. Política de UPDATE para ADMIN (aprovação/rejeição de saques)
DROP POLICY IF EXISTS "withdrawals_update_admin" ON public.withdrawal_requests;
CREATE POLICY "withdrawals_update_admin"
  ON public.withdrawal_requests
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE users.auth_id = auth.uid()
        AND users.role = 'ADMIN'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE users.auth_id = auth.uid()
        AND users.role = 'ADMIN'
    )
  );

-- 4. Verificação das políticas ativas
SELECT policyname, cmd, roles, qual
FROM pg_policies
WHERE tablename = 'withdrawal_requests'
ORDER BY cmd, policyname;
