-- 1. Garante que os Administradores podem atualizar qualquer usuário (RLS)
DROP POLICY IF EXISTS "admin_update_users" ON public.users;
CREATE POLICY "admin_update_users" 
ON public.users 
FOR UPDATE 
TO authenticated 
USING (
  (SELECT role FROM public.users WHERE auth_id = auth.uid()) = 'ADMIN'
);

-- 2. Remove qualquer restrição antiga de banco de dados (constraints) que possa bloquear "Gestor liderado por Gestor"
DO $$ 
DECLARE
  r RECORD;
BEGIN
  -- Percorre e remove qualquer constraint de "check" que envolva as colunas de cargo ou hierarquia
  FOR r IN (
    SELECT conname 
    FROM pg_constraint 
    WHERE conrelid = 'users'::regclass 
      AND contype = 'c' 
      AND (conname ILIKE '%role%' OR conname ILIKE '%hierarchy%' OR conname ILIKE '%manager%')
  ) LOOP
    EXECUTE 'ALTER TABLE public.users DROP CONSTRAINT ' || r.conname;
  END LOOP;
END $$;
