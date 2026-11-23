-- =========================================================================
-- ONBIO: CONTROLE DE ESTOQUE POR VARIAÇÃO (VERSÃO CORRIGIDA / ANTI-DUPLICAÇÃO)
-- =========================================================================
-- • products.variation_stock (jsonb)  → { "500 ml": 1, "2 litros": 2, "5 litros": 49 }
--     Variação sem chave (ou valor null) = estoque NÃO controlado (ilimitado).
-- • stock_movements                    → livro-razão de baixas/devoluções por pedido.
-- • sync_order_stock(order_id)         → idempotente: compara o que o pedido
--     DEVERIA ter debitado com o que JÁ foi debitado e aplica só a diferença.
--       - Status aprovado (APPROVED, LABEL_GENERATED, PRINT_LABEL, SHIPPED, DELIVERED)
--           → debita a quantidade dos itens (delta positivo)
--       - Status CANCELLED / REFUNDED → devolve exatamente o que foi debitado (delta negativo)
--       - Demais status (PENDING etc.) → não faz nada
-- • orders.stock_tracked               → pedidos anteriores ficam fora do controle.
-- =========================================================================

-- -------------------------------------------------------------------------
-- PASSO 1: ESTRUTURA
-- -------------------------------------------------------------------------
ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS variation_stock jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS stock_tracked boolean NOT NULL DEFAULT false;
ALTER TABLE public.orders
    ALTER COLUMN stock_tracked SET DEFAULT true;

-- Pedidos pendentes devem ser rastreados quando aprovarem
UPDATE public.orders
   SET stock_tracked = true
 WHERE stock_tracked = false
   AND status::text NOT IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED','CANCELLED','REFUNDED');

CREATE TABLE IF NOT EXISTS public.stock_movements (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    text        NOT NULL,
    product_id  text        NOT NULL,
    variation   text        NOT NULL,
    quantity    integer     NOT NULL,          -- negativo = baixa | positivo = devolução
    reason      text        NOT NULL,          -- 'ORDER_APPROVED' | 'ORDER_CANCELLED' | 'ORDER_ADJUSTED'
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_order   ON public.stock_movements (order_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements (product_id, variation);

-- RLS: Apenas funções SECURITY DEFINER e admins (service role) acessam
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- -------------------------------------------------------------------------
-- PASSO 2: LIMPEZA DE TRIGGERS DUPLICADOS / LEGADOS EM ORDERS E ORDER_ITEMS
-- -------------------------------------------------------------------------
-- Remove qualquer trigger pré-existente ou duplicado que cause execução dupla
DO $$
DECLARE
    r RECORD;
BEGIN
    -- Limpa triggers na tabela orders
    FOR r IN (
        SELECT tgname
          FROM pg_trigger t
          JOIN pg_class c ON c.oid = t.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relname = 'orders'
           AND (
               tgname ILIKE '%stock%'
               OR tgname ILIKE '%variat%'
           )
    ) LOOP
        EXECUTE 'DROP TRIGGER IF EXISTS ' || quote_ident(r.tgname) || ' ON public.orders;';
        RAISE NOTICE 'Trigger removido de orders: %', r.tgname;
    END LOOP;

    -- Limpa triggers na tabela order_items
    FOR r IN (
        SELECT tgname
          FROM pg_trigger t
          JOIN pg_class c ON c.oid = t.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relname = 'order_items'
           AND (
               tgname ILIKE '%stock%'
               OR tgname ILIKE '%variat%'
           )
    ) LOOP
        EXECUTE 'DROP TRIGGER IF EXISTS ' || quote_ident(r.tgname) || ' ON public.order_items;';
        RAISE NOTICE 'Trigger removido de order_items: %', r.tgname;
    END LOOP;
END $$;

-- -------------------------------------------------------------------------
-- PASSO 3: FUNÇÃO DE SINCRONIZAÇÃO (idempotente com travas de segurança)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_order_stock(p_order_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status   text;
    v_tracked  boolean;
    v_mode     text;
    v_reason   text;
    r          record;
BEGIN
    -- Trava o pedido para evitar execução concorrente
    SELECT status::text, stock_tracked
      INTO v_status, v_tracked
      FROM public.orders
     WHERE id = p_order_id
       FOR UPDATE;

    IF NOT FOUND OR NOT v_tracked THEN RETURN; END IF;

    IF v_status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN
        v_mode := 'DEBIT';
    ELSIF v_status IN ('CANCELLED','REFUNDED') THEN
        v_mode := 'RETURN';
    ELSE
        RETURN;
    END IF;

    FOR r IN
        WITH desired AS (
            -- Quanto o pedido deveria ter debitado por produto/variação controlada
            SELECT oi.product_id::text AS product_id,
                   k.key               AS variation,
                   SUM(oi.quantity)::int AS qty
              FROM public.order_items oi
              JOIN public.products p ON p.id = oi.product_id
              CROSS JOIN LATERAL (
                  SELECT key
                    FROM jsonb_object_keys(p.variation_stock) AS key
                   WHERE lower(trim(key)) = lower(trim(COALESCE(oi.selected_size, '')))
                      OR (
                          lower(trim(key)) = lower(trim(COALESCE(oi.selected_variation, '')))
                          AND COALESCE(trim(oi.selected_variation), '') <> ''
                      )
                   LIMIT 1
              ) k
             WHERE oi.order_id = p_order_id
               AND v_mode = 'DEBIT'
             GROUP BY oi.product_id, k.key
        ),
        applied AS (
            -- Quanto já foi debitado (positivo) segundo o livro-razão
            SELECT product_id, variation, -SUM(quantity)::int AS qty
              FROM public.stock_movements
             WHERE order_id = p_order_id
             GROUP BY product_id, variation
        )
        SELECT COALESCE(d.product_id, a.product_id) AS product_id,
               COALESCE(d.variation,  a.variation)  AS variation,
               COALESCE(d.qty, 0) - COALESCE(a.qty, 0) AS delta   -- >0 debitar | <0 devolver
          FROM desired d
          FULL OUTER JOIN applied a
            ON a.product_id = d.product_id AND a.variation = d.variation
    LOOP
        CONTINUE WHEN r.delta = 0;

        -- Atualiza o saldo da variação no JSONB do produto
        UPDATE public.products
           SET variation_stock = jsonb_set(
                   variation_stock,
                   ARRAY[r.variation],
                   to_jsonb(GREATEST(0, COALESCE((variation_stock ->> r.variation)::int, 0) - r.delta))
               )
         WHERE id = r.product_id
           AND variation_stock ? r.variation;

        v_reason := CASE
            WHEN v_mode = 'RETURN' THEN 'ORDER_CANCELLED'
            WHEN EXISTS (SELECT 1 FROM public.stock_movements WHERE order_id = p_order_id) THEN 'ORDER_ADJUSTED'
            ELSE 'ORDER_APPROVED'
        END;

        -- Registra no livro-razão (delta positivo gera débito negativo; delta negativo gera devolução positiva)
        INSERT INTO public.stock_movements (order_id, product_id, variation, quantity, reason)
        VALUES (p_order_id, r.product_id, r.variation, -r.delta, v_reason);
    END LOOP;
END;
$$;

ALTER FUNCTION public.sync_order_stock(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.sync_order_stock(text) FROM PUBLIC, anon, authenticated;

-- -------------------------------------------------------------------------
-- PASSO 4: TRIGGERS ÚNICOS COM PROTEÇÃO CONTRA RECURSÃO (pg_trigger_depth)
-- -------------------------------------------------------------------------
-- 4a. Trigger em orders (Apenas em mudança de status)
CREATE OR REPLACE FUNCTION public.trg_fn_order_stock_on_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF pg_trigger_depth() > 1 THEN 
        RETURN NEW; 
    END IF;

    IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
        PERFORM public.sync_order_stock(NEW.id);
    END IF;
    RETURN NEW;
END;
$$;

ALTER FUNCTION public.trg_fn_order_stock_on_status() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_orders_stock_sync ON public.orders;
CREATE TRIGGER trg_orders_stock_sync
AFTER INSERT OR UPDATE OF status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_order_stock_on_status();

-- 4b. Trigger em order_items (Para itens adicionados a pedidos já aprovados)
CREATE OR REPLACE FUNCTION public.trg_fn_order_items_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF pg_trigger_depth() > 1 THEN 
        RETURN NULL; 
    END IF;

    PERFORM public.sync_order_stock(COALESCE(NEW.order_id, OLD.order_id)::text);
    RETURN NULL;
END;
$$;

ALTER FUNCTION public.trg_fn_order_items_stock() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_order_items_stock_sync ON public.order_items;
CREATE TRIGGER trg_order_items_stock_sync
AFTER INSERT OR UPDATE OF quantity, selected_size, product_id OR DELETE ON public.order_items
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_order_items_stock();

-- -------------------------------------------------------------------------
-- PASSO 5: CORREÇÃO DO ESTOQUE DO PRODUTO LAVANDA (l2)
-- -------------------------------------------------------------------------
-- Ajusta o saldo de 500ml de volta para 1 unidade e 5 litros para 49
UPDATE public.products
   SET variation_stock = jsonb_set(
       jsonb_set(variation_stock, '{500 ml}', '1'::jsonb),
       '{5 litros}', '49'::jsonb
   )
 WHERE id = 'l2';
