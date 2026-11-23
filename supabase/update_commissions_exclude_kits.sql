-- =========================================================================
-- ONBIO: REGRA DE NÃO COMISSIONAMENTO PARA KITS DE ADESÃO E LANÇAMENTO / KIT
-- =========================================================================
-- Regra de Negócio:
--   • Produtos marcados como 'Kit de Adesão' (is_adhesion_kit = true, p_kit_adesao)
--     ou 'Lançamento / Kit' (is_marketing_kit = true, nome contendo lançamento)
--     NÃO geram comissão para nenhum afiliado ou gestor.
--   • O valor desses kits é destinado 100% à plataforma.
--   • Em pedidos mistos (kit + produtos normais), as comissões DIRETA e INDIRETA
--     são calculadas exclusivamente sobre os produtos comissionáveis.
-- =========================================================================

CREATE OR REPLACE FUNCTION public.calculate_order_commissions_for_order(p_order_id text)
RETURNS boolean AS $$
DECLARE
    v_order          record;
    v_rules          jsonb;
    v_affiliate_pct  numeric;
    v_net_sales      numeric;
    v_release_days   integer;

    v_current_user_id    text;
    v_current_role       text;
    v_current_manager_id text;

    v_team_rate      numeric;
    v_generation     integer := 0;   -- quantos níveis acima do vendedor
    v_is_first_node  boolean := true;
    v_safety_counter integer := 0;
    v_exists         boolean;
    v_paid_users     text[] := ARRAY[]::text[];

    v_total_items_sum          numeric := 0;
    v_commissionable_items_sum numeric := 0;
    v_has_order_items          boolean := false;
    v_discount_ratio           numeric := 1.0;

    v_order_day      integer;
    v_s1             integer;
    v_e1             integer;
    v_p1             integer;
    v_p2             integer;
    v_payment_date   date;
BEGIN
    -- -----------------------------------------------------------------------
    -- 1. Validações iniciais
    -- -----------------------------------------------------------------------
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
    IF NOT FOUND THEN RETURN false; END IF;

    IF v_order.affiliate_id IS NULL THEN RETURN false; END IF;
    IF v_order.status NOT IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
        THEN RETURN false;
    END IF;

    -- -----------------------------------------------------------------------
    -- 2. Pedidos de pré-cadastro de adesão (ord_kit_* ou affiliate_request_id)
    --    NÃO geram comissão (100% plataforma)
    -- -----------------------------------------------------------------------
    IF v_order.id LIKE 'ord_kit_%' 
       OR (v_order.payment_data IS NOT NULL AND v_order.payment_data->>'affiliate_request_id' IS NOT NULL) THEN
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false;
    END IF;

    -- -----------------------------------------------------------------------
    -- 3. Calcular valor dos itens comissionáveis (excluindo Kit Adesão e Lançamento)
    -- -----------------------------------------------------------------------
    SELECT 
        COALESCE(SUM(oi.price * oi.quantity), 0),
        COALESCE(SUM(
            CASE 
                -- Excluir Kit Adesão
                WHEN oi.product_id = 'p_kit_adesao' THEN 0
                WHEN COALESCE(p.is_adhesion_kit, false) = true THEN 0
                -- Regex tolera a letra acentuada (1 ou 2 bytes) em qualquer collation/encoding
                WHEN COALESCE(p.name, '') ~* '(ades[^a-z]{1,2}o|adesao)' THEN 0
                WHEN COALESCE(oi.selected_variation, '') ~* '(ades[^a-z]{1,2}o|adesao)' THEN 0
                -- Excluir Lançamento / Kit
                WHEN COALESCE(p.is_marketing_kit, false) = true THEN 0
                WHEN COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento)' THEN 0
                -- Produto normal: comissionável
                ELSE (oi.price * oi.quantity)
            END
        ), 0),
        COUNT(*) > 0
    INTO 
        v_total_items_sum,
        v_commissionable_items_sum,
        v_has_order_items
    FROM public.order_items oi
    LEFT JOIN public.products p ON p.id = oi.product_id
    WHERE oi.order_id = v_order.id;

    -- Se o pedido possui itens e NENHUM item é comissionável (ex.: apenas Kit Adesão ou Kit Lançamento)
    IF v_has_order_items AND v_commissionable_items_sum <= 0 THEN
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false;
    END IF;

    -- -----------------------------------------------------------------------
    -- 4. Definir a base líquida de cálculo (v_net_sales)
    -- -----------------------------------------------------------------------
    IF v_has_order_items THEN
        IF v_total_items_sum > 0 THEN
            v_discount_ratio := LEAST(1.0, GREATEST(0.0, (v_order.total - COALESCE(v_order.shipping_cost, 0)) / v_total_items_sum));
        END IF;
        v_net_sales := round((v_commissionable_items_sum * COALESCE(v_discount_ratio, 1.0))::numeric, 2);
    ELSE
        -- Fallback para pedidos antigos sem itens detalhados
        v_net_sales := v_order.total - COALESCE(v_order.shipping_cost, 0);
    END IF;

    IF v_net_sales <= 0 THEN 
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false; 
    END IF;

    -- -----------------------------------------------------------------------
    -- 5. Buscar regras configuradas no app_settings
    -- -----------------------------------------------------------------------
    SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';

    -- Comissão do vendedor direto (sempre 15% para qualquer cargo)
    v_affiliate_pct := COALESCE((v_rules->>'AFFILIATE_FIXED_PERCENTAGE')::numeric, 0.15);
    v_release_days  := COALESCE((v_rules->>'RELEASE_DAYS')::integer, 7);

    -- Data de pagamento conforme o ciclo configurado
    v_order_day := extract(day from v_order.created_at);
    v_s1 := COALESCE((v_rules->>'CYCLE_1_START')::integer, 29);
    v_e1 := COALESCE((v_rules->>'CYCLE_1_END')::integer, 13);
    v_p1 := COALESCE((v_rules->>'PAYMENT_DAY_1')::integer, 15);
    v_p2 := COALESCE((v_rules->>'PAYMENT_DAY_2')::integer, 0);

    IF (CASE WHEN v_s1 > v_e1 THEN (v_order_day >= v_s1 OR v_order_day <= v_e1)
             ELSE (v_order_day >= v_s1 AND v_order_day <= v_e1) END) THEN
        v_payment_date := date_trunc('month', v_order.created_at::timestamp);
        IF v_order_day >= v_s1 THEN
            v_payment_date := v_payment_date + interval '1 month';
        END IF;
        v_payment_date := (v_payment_date + ((v_p1 - 1) || ' days')::interval)::date;
    ELSE
        v_payment_date := date_trunc('month', v_order.created_at::timestamp) + interval '1 month';
        IF v_p2 = 0 THEN
            v_payment_date := (date_trunc('month', v_payment_date + interval '1 month') - interval '1 day')::date;
        ELSE
            v_payment_date := (v_payment_date + ((v_p2 - 1) || ' days')::interval)::date;
        END IF;
    END IF;

    -- -----------------------------------------------------------------------
    -- 6. Percorrer a cadeia de liderança (vendedor -> gestor -> gestor do gestor...)
    -- -----------------------------------------------------------------------
    v_current_user_id := v_order.affiliate_id;

    WHILE v_current_user_id IS NOT NULL AND v_safety_counter < 10 LOOP
        v_safety_counter := v_safety_counter + 1;

        SELECT role, manager_id
          INTO v_current_role, v_current_manager_id
          FROM public.users
         WHERE id = v_current_user_id;

        IF NOT FOUND THEN EXIT; END IF;

        -- Fallback: se o vendedor (1º nó) estiver sem manager_id em users, usa o manager_id do pedido
        IF v_is_first_node AND v_current_manager_id IS NULL AND v_order.manager_id IS NOT NULL THEN
            v_current_manager_id := v_order.manager_id;
        END IF;

        -- Proteção contra loops (referência circular na cadeia)
        IF v_current_user_id = ANY(v_paid_users) THEN EXIT; END IF;
        v_paid_users := array_append(v_paid_users, v_current_user_id);

        -- Proteção: Clientes comuns (CUSTOMER) nunca devem receber comissão de equipe/indireta.
        -- Se houver um CUSTOMER na cadeia, pula ele e continua subindo para achar o Gestor acima.
        IF NOT v_is_first_node AND v_current_role = 'CUSTOMER' THEN
            v_current_user_id := v_current_manager_id;
            CONTINUE;
        END IF;

        -- ===================================================================
        -- 1º NÓ: O próprio vendedor recebe comissão DIRETA (15%)
        -- ===================================================================
        IF v_is_first_node THEN
            -- Verifica se já existe comissão DIRECT para este vendedor neste pedido
            SELECT EXISTS (
                SELECT 1 FROM public.commissions
                WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = 'DIRECT'
            ) INTO v_exists;

            IF NOT v_exists THEN
                INSERT INTO public.commissions
                    (id, order_id, user_id, amount, type, status, release_date, payment_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.id,
                    v_current_user_id,
                    round((v_net_sales * v_affiliate_pct)::numeric, 2),
                    'DIRECT',
                    'PENDING',
                    v_order.created_at::timestamptz + (v_release_days || ' days')::interval,
                    v_payment_date
                );
            END IF;

            v_is_first_node := false;

        -- ===================================================================
        -- NÓS SEGUINTES: Gestores acima do vendedor recebem comissão INDIRETA
        --   Geração 1 (gestor direto) -> MANAGER_BASE_PERCENTAGE   (5%)
        --   Geração 2                 -> SUPERVISOR_PERCENTAGE     (2,5%)
        --   Geração 3                 -> AMBASSADOR_PERCENTAGE     (2%)
        --   Geração 4                 -> EXECUTIVE_DIRECTOR_PERCENTAGE (1%)
        --   Geração 5+                -> 0% — encerra o loop
        -- ===================================================================
        ELSE
            v_generation := v_generation + 1;

            CASE v_generation
                WHEN 1 THEN
                    v_team_rate := COALESCE((v_rules->>'MANAGER_BASE_PERCENTAGE')::numeric, 0.05);
                WHEN 2 THEN
                    v_team_rate := COALESCE((v_rules->>'SUPERVISOR_PERCENTAGE')::numeric, 0.025);
                WHEN 3 THEN
                    v_team_rate := COALESCE((v_rules->>'AMBASSADOR_PERCENTAGE')::numeric, 0.02);
                WHEN 4 THEN
                    v_team_rate := COALESCE((v_rules->>'EXECUTIVE_DIRECTOR_PERCENTAGE')::numeric, 0.01);
                ELSE
                    v_team_rate := 0;
            END CASE;

            IF v_team_rate = 0 THEN EXIT; END IF;

            -- Verifica se já existe comissão INDIRECT para este gestor neste pedido
            SELECT EXISTS (
                SELECT 1 FROM public.commissions
                WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = 'INDIRECT'
            ) INTO v_exists;

            IF NOT v_exists THEN
                INSERT INTO public.commissions
                    (id, order_id, user_id, amount, type, status, release_date, payment_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.id,
                    v_current_user_id,
                    round((v_net_sales * v_team_rate)::numeric, 2),
                    'INDIRECT',
                    'PENDING',
                    v_order.created_at::timestamptz + (v_release_days || ' days')::interval,
                    v_payment_date
                );
            END IF;
        END IF;

        -- Sobe um nível na cadeia
        v_current_user_id := v_current_manager_id;
    END LOOP;

    UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Garantir que o owner é postgres (bypass RLS)
ALTER FUNCTION public.calculate_order_commissions_for_order(text) OWNER TO postgres;

-- -------------------------------------------------------------------------
-- TRIGGER FUNCTION
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
RETURNS TRIGGER AS $$
BEGIN
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    -- 1. Calcula a Comissão da Plataforma (3% sobre total - frete) para qualquer pedido aprovado
    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED') THEN
        UPDATE public.orders
           SET platform_commission = ROUND((NEW.total - COALESCE(NEW.shipping_cost, 0)) * 
               COALESCE(((SELECT rules->>'PLATFORM_COMMISSION_PERCENTAGE' FROM public.app_settings WHERE id = 'default')::numeric), 0.03), 2)
         WHERE id = NEW.id
           AND (platform_commission IS NULL OR platform_commission = 0);

        -- 2. Calcula as comissões de afiliados/gestores se houver afiliado vinculado
        IF NEW.affiliate_id IS NOT NULL THEN
            PERFORM public.calculate_order_commissions_for_order(NEW.id);
        END IF;
    END IF;

    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.orders SET platform_commission = 0 WHERE id = NEW.id;
        UPDATE public.commissions SET status = 'BLOCKED' WHERE order_id = NEW.id AND status = 'PENDING';

        UPDATE public.withdrawal_requests
        SET status = 'REJECTED',
            reject_reason = 'Pedido Cancelado / Saldo Estornado para a Carteira',
            processed_at = NOW()
        WHERE (
            pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id
            OR id = 'wth_auto_' || NEW.id
        )
        AND status = 'APPROVED';
    END IF;

    IF NEW.status = 'APPROVED' AND OLD.status IN ('CANCELLED', 'REFUNDED') THEN
        UPDATE public.withdrawal_requests
        SET status = 'APPROVED',
            reject_reason = NULL,
            processed_at = NOW()
        WHERE (
            pix_key = 'PAGAMENTO_PEDIDO_' || NEW.id
            OR id = 'wth_auto_' || NEW.id
        )
        AND status = 'REJECTED';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_fn_calculate_order_commissions() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_orders_calculate_commissions ON public.orders;
CREATE TRIGGER trg_orders_calculate_commissions
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_calculate_order_commissions();

-- Marcar pedido de teste ord_jx82g7quq_1254 (Kit Lançamento) como processado sem comissões
UPDATE public.orders SET commission_calculated = true WHERE id = 'ord_jx82g7quq_1254';
