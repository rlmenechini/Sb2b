-- ============================================================
-- INVESTIGAÇÃO: Pedido 968_BH31
-- Verifica tentativas de pagamento e motivo da não aprovação
-- ============================================================

-- 1. Dados do pedido
SELECT 
  o.id,
  o.status,
  o.payment_status,
  o.payment_method,
  o.total_amount,
  o.created_at,
  o.updated_at,
  o.customer_name,
  o.customer_email,
  o.notes,
  o.cancelled_at,
  o.cancel_reason
FROM public.orders o
WHERE o.id = '968_BH31'
   OR o.id ILIKE '%968%BH31%'
   OR o.id ILIKE '%968_BH31%';

-- 2. Logs de pagamento (tabela payment_logs se existir)
SELECT *
FROM public.payment_logs
WHERE order_id = '968_BH31'
   OR order_id ILIKE '%968_BH31%'
ORDER BY created_at DESC
LIMIT 20;

-- 3. Tabelas disponíveis relacionadas a pagamento
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND (
    table_name ILIKE '%payment%'
    OR table_name ILIKE '%pagamento%'
    OR table_name ILIKE '%transaction%'
    OR table_name ILIKE '%webhook%'
    OR table_name ILIKE '%log%'
  )
ORDER BY table_name;

-- 4. Colunas da tabela orders (para saber o que está disponível)
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'orders'
ORDER BY ordinal_position;
