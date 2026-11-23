-- =========================================================================
-- ONBIO: DESABILITAR "KIT LANÇAMENTO DISPONÍVEL" PARA COMPRADORES DO KIT
-- =========================================================================
-- Este script:
-- 1. Garante que a coluna can_buy_marketing_kit existe na tabela public.users
-- 2. Localiza todos os pedidos contendo Kit Lançamento (p_1791483783275 ou por nome)
-- 3. Atualiza can_buy_marketing_kit = false para todos os Afiliados e Gestores correspondentes
-- 4. Exibe a lista de usuários atualizados
-- =========================================================================

-- 1. Garantir que a coluna can_buy_marketing_kit existe
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS can_buy_marketing_kit BOOLEAN NOT NULL DEFAULT true;

-- 2. Atualizar todos os usuários (Afiliados e Gestores) com pedidos de Kit Lançamento
UPDATE public.users u
SET can_buy_marketing_kit = false
WHERE (u.role IN ('AFFILIATE', 'MANAGER') OR u.role IS NOT NULL)
  AND (
    -- Vinculados por customer_id
    u.id IN (
      SELECT DISTINCT o.customer_id
      FROM public.orders o
      JOIN public.order_items oi ON oi.order_id = o.id
      JOIN public.products p ON p.id = oi.product_id
      WHERE (
        p.id = 'p_1791483783275'
        OR COALESCE(p.is_marketing_kit, false) = true
        OR COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento|odorizante.*tecido)'
        OR COALESCE(oi.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
      )
      AND p.id != 'p_kit_adesao'
      AND COALESCE(p.is_adhesion_kit, false) = false
      AND NOT (COALESCE(p.name, '') ~* '(ades[^a-z]{1,2}o|adesao)')
      AND o.customer_id IS NOT NULL
    )
    OR
    -- Vinculados por e-mail do cliente no pedido
    LOWER(TRIM(u.email)) IN (
      SELECT DISTINCT LOWER(TRIM(o.customer_email))
      FROM public.orders o
      JOIN public.order_items oi ON oi.order_id = o.id
      JOIN public.products p ON p.id = oi.product_id
      WHERE (
        p.id = 'p_1791483783275'
        OR COALESCE(p.is_marketing_kit, false) = true
        OR COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento|odorizante.*tecido)'
        OR COALESCE(oi.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
      )
      AND p.id != 'p_kit_adesao'
      AND COALESCE(p.is_adhesion_kit, false) = false
      AND NOT (COALESCE(p.name, '') ~* '(ades[^a-z]{1,2}o|adesao)')
      AND o.customer_email IS NOT NULL
    )
  );

-- 3. Exibir o resultado da conferência
SELECT 
    u.id,
    u.name,
    u.email,
    u.role,
    u.can_buy_marketing_kit AS kit_lancamento_disponivel,
    o.id AS order_id,
    o.status AS order_status,
    p.name AS product_name
FROM public.users u
JOIN public.orders o ON (o.customer_id = u.id OR LOWER(TRIM(o.customer_email)) = LOWER(TRIM(u.email)))
JOIN public.order_items oi ON oi.order_id = o.id
JOIN public.products p ON p.id = oi.product_id
WHERE (
    p.id = 'p_1791483783275'
    OR COALESCE(p.is_marketing_kit, false) = true
    OR COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento|odorizante.*tecido)'
    OR COALESCE(oi.selected_variation, '') ~* '(lan[^a-z]{1,2}amento|lancamento)'
)
AND p.id != 'p_kit_adesao'
AND COALESCE(p.is_adhesion_kit, false) = false
AND NOT (COALESCE(p.name, '') ~* '(ades[^a-z]{1,2}o|adesao)');
