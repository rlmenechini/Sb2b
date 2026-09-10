-- =========================================================================
-- REMOÇÃO DE DÉBITOS DUPLICADOS DE PEDIDOS NA TABELA WITHDRAWAL_REQUESTS
-- =========================================================================
-- Causa: Anteriormente, na finalização do pedido com saldo, um retry ou chamada
-- dupla gerava IDs diferentes (ex: com timestamp wth_172583..._auto), permitindo
-- que o banco salvasse dois débitos com o mesmo pix_key (PAGAMENTO_PEDIDO_...).
-- =========================================================================

-- 1. Remove registros duplicados de débito de pedido (mantendo o mais antigo)
WITH ranked AS (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY pix_key 
               ORDER BY created_at ASC, id ASC
           ) as rn
    FROM public.withdrawal_requests
    WHERE pix_key LIKE 'PAGAMENTO_PEDIDO_%'
)
DELETE FROM public.withdrawal_requests
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- 2. Cria índice UNIQUE parcial no PostgreSQL para impedir que NUNCA MAIS seja inserido
-- mais de um débito para o mesmo pedido no banco de dados.
CREATE UNIQUE INDEX IF NOT EXISTS uq_withdrawal_requests_order_debit
ON public.withdrawal_requests (pix_key)
WHERE pix_key LIKE 'PAGAMENTO_PEDIDO_%';
