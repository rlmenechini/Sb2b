-- =========================================================================
-- VINCULAR PEDIDO ord_bzl5s6uzx_4782 À AFILIADA niky_igor@hotmail.com
-- E CALCULAR COMISSÃO DA AFILIADA/CADEIA E DA PLATAFORMA (3%)
-- =========================================================================

-- 1. Vincular o pedido à afiliada e ao gestor dela, e garantir comissão da plataforma (3%)
UPDATE public.orders o
SET
  affiliate_id = u.id,
  manager_id = COALESCE(u.manager_id, CASE WHEN u.role = 'MANAGER' THEN u.id ELSE NULL END),
  platform_commission = ROUND(
    GREATEST(0, o.total - COALESCE(o.shipping_cost, 0)) *
    COALESCE((SELECT (rules->>'PLATFORM_COMMISSION_PERCENTAGE')::numeric FROM public.app_settings WHERE id = 'default'), 0.03),
    2
  )
FROM public.users u
WHERE o.id = 'ord_bzl5s6uzx_4782'
  AND lower(u.email) = 'niky_igor@hotmail.com';

-- 2. Calcular as comissões do pedido (afiliada e hierarquia) caso ainda não existam
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.commissions WHERE order_id = 'ord_bzl5s6uzx_4782'
  ) THEN
    PERFORM public.calculate_order_commissions_for_order('ord_bzl5s6uzx_4782');
  END IF;
END $$;

-- 3. Conferência do pedido atualizado
SELECT
  o.id,
  o.status,
  o.total,
  o.shipping_cost,
  o.platform_commission,
  o.commission_calculated,
  o.affiliate_id,
  o.manager_id,
  aff.name AS afiliada_nome,
  aff.email AS afiliada_email
FROM public.orders o
LEFT JOIN public.users aff ON aff.id = o.affiliate_id
WHERE o.id = 'ord_bzl5s6uzx_4782';

-- 4. Conferência das comissões geradas
SELECT
  c.id,
  c.type,
  ROUND(c.amount::numeric, 2) AS valor,
  c.status,
  c.release_date::date AS liberacao,
  u.name AS beneficiario,
  u.email
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id = 'ord_bzl5s6uzx_4782'
ORDER BY c.type, c.amount DESC;
