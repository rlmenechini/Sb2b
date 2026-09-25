-- =========================================================================
-- CÁLCULO DE COMISSÃO: Pedido ord_ig6g2f6el_4156 | Afiliada: edineiacrf@gmail.com
-- =========================================================================

-- PASSO 2: Verificar a cadeia de hierarquia da afiliada
WITH RECURSIVE hierarquia AS (
    SELECT 
        u.id, u.name, u.email, u.role, u.manager_id,
        0 AS nivel,
        u.name AS caminho
    FROM public.users u
    WHERE u.email = 'edneiademeirelesmelo@gmail.com'

    UNION ALL

    SELECT 
        g.id, g.name, g.email, g.role, g.manager_id,
        h.nivel + 1,
        h.caminho || ' → ' || g.name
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

-- PASSO 3: Verificar comissões já existentes para este pedido
SELECT 
    c.id, c.type, c.amount, c.status,
    u.name AS beneficiario, u.email
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id = 'ord_ig6g2f6el_4156'
ORDER BY c.type;

-- PASSO 4: EXECUTAR o cálculo de comissão usando a função do trigger
-- (Execute somente se o Passo 3 retornar 0 rows)
SELECT public.calculate_order_commissions_for_order('ord_ig6g2f6el_4156');

-- PASSO 5: Confirmar comissões geradas
SELECT 
    c.id, c.type, 
    ROUND(c.amount::numeric, 2) AS valor,
    c.status,
    c.release_date::date AS liberacao,
    u.name AS beneficiario, u.email
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id = 'ord_ig6g2f6el_4156'
ORDER BY c.type, c.amount DESC;
