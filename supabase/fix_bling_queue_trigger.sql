-- =========================================================================
-- ONBIO: FIX BLING QUEUE - TRIGGER + BACKFILL (v2 - id como uuid)
-- Corrige pedidos aprovados que não estão na fila do Bling
-- Execute este script no SQL Editor do Supabase (projeto Onbio produção)
-- =========================================================================

-- -------------------------------------------------------------------------
-- PASSO 1: CRIAR TRIGGER FUNCTION para inserir automaticamente na fila
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_fn_enqueue_order_to_bling()
RETURNS TRIGGER AS $$
BEGIN
    -- Só age quando o status muda para um estado que deve ser sincronizado
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
    
    -- Ignorar pedidos de kit (ord_kit_req_*)
    IF NEW.id LIKE 'ord_kit_req_%' THEN RETURN NEW; END IF;
    
    -- Quando pedido é aprovado, verificar se já está na fila
    IF NEW.status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL') 
       AND (OLD.status IS NULL OR OLD.status NOT IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')) THEN
        
        -- Só insere se não existir já na fila
        INSERT INTO public.bling_order_queue (order_id, status, attempts, created_at, updated_at)
        SELECT
            NEW.id,
            'pending',
            0,
            now(),
            now()
        WHERE NOT EXISTS (
            SELECT 1 FROM public.bling_order_queue WHERE order_id = NEW.id
        );
        
        IF FOUND THEN
            RAISE NOTICE 'Pedido % adicionado à fila do Bling.', NEW.id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Garantir que o dono é postgres (bypass RLS)
ALTER FUNCTION public.trg_fn_enqueue_order_to_bling() OWNER TO postgres;

-- -------------------------------------------------------------------------
-- PASSO 2: CRIAR O TRIGGER NA TABELA orders
-- -------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_orders_enqueue_to_bling ON public.orders;
CREATE TRIGGER trg_orders_enqueue_to_bling
AFTER INSERT OR UPDATE OF status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_enqueue_order_to_bling();

-- -------------------------------------------------------------------------
-- PASSO 3: BACKFILL - Inserir pedidos aprovados que ainda não estão na fila
-- -------------------------------------------------------------------------
INSERT INTO public.bling_order_queue (order_id, status, attempts, created_at, updated_at)
SELECT
    o.id,
    'pending',
    0,
    now(),
    now()
FROM public.orders o
WHERE o.status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')
  AND o.id NOT LIKE 'ord_kit_req_%'
  AND NOT EXISTS (
      SELECT 1 FROM public.bling_order_queue boq WHERE boq.order_id = o.id
  );

-- -------------------------------------------------------------------------
-- PASSO 4: VERIFICAÇÃO FINAL - Fila completa por status
-- -------------------------------------------------------------------------
SELECT 
    boq.status,
    COUNT(*) as total
FROM public.bling_order_queue boq
GROUP BY boq.status
ORDER BY total DESC;
