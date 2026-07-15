-- =========================================================================
-- FIX: COMISSÕES DUPLICADAS - PEDIDO ORD-L_2031
-- Afiliada e Gestor com 2 comissões cada (esperado: 1 cada)
-- =========================================================================
-- CAUSA: O backfill do Passo 5 (create_commissions_trigger.sql) inseriu
-- comissões DIRETAS e INDIRETAS adicionais após o trigger já ter gerado
-- a hierarquia completa. A checagem do backfill usa apenas type='INDIRECT'
-- como guard, não distinguindo comissões duplicadas por usuário.
-- =========================================================================

-- PASSO 1: DIAGNÓSTICO - Ver todas as comissões do pedido
SELECT 
    c.id,
    c.type,
    c.amount,
    c.status,
    c.created_at,
    u.name AS usuario,
    u.role AS cargo
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id = 'ORD-L_2031'
ORDER BY c.type, c.created_at;

-- =========================================================================
-- PASSO 2: IDENTIFICAR DUPLICATAS
-- Para cada (order_id, user_id, type), devemos ter apenas 1 registro.
-- As duplicatas são as mais recentes (maior created_at).
-- =========================================================================
WITH ranked AS (
    SELECT 
        c.id,
        c.order_id,
        c.user_id,
        c.type,
        c.amount,
        c.created_at,
        u.name AS usuario,
        u.role AS cargo,
        ROW_NUMBER() OVER (
            PARTITION BY c.order_id, c.user_id, c.type 
            ORDER BY c.created_at ASC  -- Mantém o MAIS ANTIGO (gerado pelo trigger)
        ) AS rn
    FROM public.commissions c
    JOIN public.users u ON u.id = c.user_id
    WHERE c.order_id = 'ORD-L_2031'
)
SELECT 
    id, usuario, cargo, type, amount, created_at,
    CASE WHEN rn = 1 THEN '✅ MANTER' ELSE '❌ DUPLICATA - REMOVER' END AS acao
FROM ranked
ORDER BY type, created_at;

-- =========================================================================
-- PASSO 3: REMOVER AS DUPLICATAS (EXECUÇÃO)
-- Remove as comissões duplicadas mais recentes, mantendo a mais antiga
-- (que foi gerada pelo trigger com a hierarquia correta).
-- =========================================================================

-- ⚠️  ATENÇÃO: Execute primeiro os PASSOs 1 e 2 para confirmar o diagnóstico
--     antes de executar este DELETE.

WITH ranked AS (
    SELECT 
        c.id,
        ROW_NUMBER() OVER (
            PARTITION BY c.order_id, c.user_id, c.type 
            ORDER BY c.created_at ASC  -- Mantém o MAIS ANTIGO
        ) AS rn
    FROM public.commissions c
    WHERE c.order_id = 'ORD-L_2031'
      AND c.status = 'PENDING'  -- Proteção: só remove PENDING
)
DELETE FROM public.commissions
WHERE id IN (
    SELECT id FROM ranked WHERE rn > 1
)
RETURNING id, order_id, user_id, type, amount;

-- =========================================================================
-- PASSO 4: VERIFICAÇÃO FINAL
-- =========================================================================
SELECT 
    c.type,
    u.name AS usuario,
    u.role AS cargo,
    c.amount,
    c.status,
    c.created_at
FROM public.commissions c
JOIN public.users u ON u.id = c.user_id
WHERE c.order_id = 'ORD-L_2031'
ORDER BY c.type, c.created_at;

-- =========================================================================
-- VERIFICAR FLAG commission_calculated
-- =========================================================================
SELECT id, status, commission_calculated, affiliate_id 
FROM public.orders 
WHERE id = 'ORD-L_2031';
