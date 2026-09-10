-- ==============================================================================
-- REMOVER TODAS AS COMISSÕES DE SUPERVISORA DA PRISCILA (MANTER APENAS AFILIADA)
-- E DESVINCULAR PRISCILA DO USUÁRIO RICARDO LOPES MENECHINI
-- ==============================================================================

-- 1. Remover todas as 40 comissões indiretas (SUPERVISORA) da Priscila
DELETE FROM public.commissions
WHERE user_id = 'u_auth_44e46e8a-4e0'
  AND type = 'INDIRECT';

-- 2. (Opcional) Desvincular a gestora Priscila do usuário Ricardo Lopes Menechini
UPDATE public.users
SET 
  manager_id = NULL,
  updated_at = NOW()
WHERE 
  id = 'u_1771718801068' 
  OR email = 'ricardomenechini@gmail.com';

-- ==============================================================================
-- VERIFICAÇÃO FINAL:
-- ==============================================================================

-- Comissões restantes da Priscila (devem restar apenas as 3 comissões DIRETAS como Afiliada):
SELECT 
  c.id,
  c.order_id,
  c.amount AS valor_comissao,
  c.type AS tipo,
  c.status,
  c.created_at
FROM public.commissions c
WHERE c.user_id = 'u_auth_44e46e8a-4e0'
ORDER BY c.created_at DESC;

-- Verificação do usuário Ricardo (manager_id deve ser NULL):
SELECT id, name, email, role, manager_id
FROM public.users
WHERE email = 'ricardomenechini@gmail.com';
