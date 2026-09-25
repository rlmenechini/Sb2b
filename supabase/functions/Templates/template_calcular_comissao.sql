-- =========================================================================
-- TEMPLATE REUTILIZÁVEL: Cálculo Manual de Comissões por Pedido
-- =========================================================================
-- INSTRUÇÕES:
--   1. Substitua os valores nas 2 variáveis abaixo
--   2. Execute os passos na ordem (um por vez)
--   3. Se o Passo 4 retornar FALSE, veja as notas ao final
-- =========================================================================

-- ⚙️ CONFIGURAÇÃO: altere apenas estas duas linhas
-- order_id: ID completo do pedido (ex: ord_abc123xyz_9999)
-- email_afiliado: e-mail da afiliada que fez a venda

-- ===========
-- PASSO 1: Ver dados do pedido e confirmar affiliate_id e status
-- ===========
SELECT 
    id AS order_id,
    status,
    total,
    shipping_cost,
    total - COALESCE(shipping_cost, 0) AS base_calculo,
    affiliate_id,
    manager_id,
    commission_calculated
FROM public.orders
WHERE id = 'COLOQUE_O_ORDER_ID_AQUI';

-- ===========
-- PASSO 2: Ver a cadeia de hierarquia da afiliada (quem recebe comissão)
-- ===========
WITH RECURSIVE hierarquia AS (
    SELECT u.id, u.name, u.email, u.role, u.manager_id,
           0 AS nivel, u.name AS caminho
    FROM public.users u
    WHERE u.email = 'COLOQUE_O_EMAIL_AQUI'
    UNION ALL
    SELECT g.id, g.name, g.email, g.role, g.manager_id,
           h.nivel + 1, h.caminho || ' → ' || g.name
    FROM public.users g
    JOIN hierarquia h ON g.id = h.manager_id
    WHERE h.nivel < 5
)
SELECT 
    nivel,
    CASE nivel
        WHEN 0 THEN 'VENDEDORA (15% DIRETO)'
        WHEN 1 THEN '1ª Geração (5%)'
        WHEN 2 THEN '2ª Geração (2.5%)'
        WHEN 3 THEN '3ª Geração (2%)'
        WHEN 4 THEN '4ª Geração (1%)'
    END AS tipo_comissao,
    id, name, email, role, caminho
FROM hierarquia
ORDER BY nivel;

-- ===========
-- PASSO 3: Verificar se já existem comissões (evitar duplicação)
-- Se retornar rows, NÃO execute o Passo 5
-- ===========
SELECT c.type, ROUND(c.amount::numeric, 2) AS valor, c.status,
       u.name AS beneficiario, u.email
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id = 'COLOQUE_O_ORDER_ID_AQUI'
ORDER BY c.type;

-- ===========
-- PASSO 4 (SE NECESSÁRIO): Vincular a afiliada ao pedido
-- Execute apenas se o Passo 1 mostrar affiliate_id = NULL
-- ===========
UPDATE public.orders
SET affiliate_id = (SELECT id FROM public.users WHERE email = 'COLOQUE_O_EMAIL_AQUI')
WHERE id = 'COLOQUE_O_ORDER_ID_AQUI';

-- ===========
-- PASSO 5: Calcular comissões
-- Execute após confirmar que Passo 3 = 0 rows
-- ===========
SELECT public.calculate_order_commissions_for_order('COLOQUE_O_ORDER_ID_AQUI');

-- ===========
-- PASSO 6: Confirmar resultado final
-- ===========
SELECT c.type, ROUND(c.amount::numeric, 2) AS valor, c.status,
       c.release_date::date AS liberacao,
       u.name AS beneficiario, u.email
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id = 'COLOQUE_O_ORDER_ID_AQUI'
ORDER BY c.type, c.amount DESC;

-- =========================================================================
-- NOTAS:
-- • Se o Passo 5 retornar FALSE:
--     → Verifique se o status do pedido é APPROVED/SHIPPED/DELIVERED
--     → Verifique se affiliate_id não está NULL (execute o Passo 4 antes)
--     → Verifique se total - shipping_cost > 0
-- • O Passo 4 (UPDATE) só é necessário quando affiliate_id = NULL
-- • Nunca execute o Passo 5 se o Passo 3 já retornar comissões
-- =========================================================================
