-- =========================================================================
-- ONBIO v5: TRIGGER DE COMISSÕES — LÓGICA POR GERAÇÃO (v2)
-- =========================================================================
-- MUDANÇAS vs v1:
--   • Comissão DIRETA: sempre AFFILIATE_FIXED_PERCENTAGE (15%) para qualquer
--     vendedor, independente do cargo (MANAGER ou AFFILIATE).
--   • Comissão INDIRETA: baseada na GERAÇÃO (distância do vendedor na cadeia),
--     não mais no cargo do líder. Isso permite hierarquias onde todos são
--     MANAGER e ainda receberem as taxas corretas por nível.
--     Geração 1 → 5% | Geração 2 → 2,5% | Geração 3 → 2% | Geração 4 → 1%
--     Geração 5+ → 0% (loop encerra imediatamente)
-- =========================================================================

-- -------------------------------------------------------------------------
-- PASSO 1: RECRIAR A FUNÇÃO PRINCIPAL COM A NOVA LÓGICA DE GERAÇÃO
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_order_commissions_for_order(p_order_id text)
RETURNS boolean AS $$
DECLARE
    v_order          record;
    v_rules          jsonb;
    v_affiliate_pct  numeric;
    v_net_sales      numeric;
    v_release_days   integer;

    v_current_user_id  text;
    v_current_role     text;
    v_current_manager_id text;

    v_team_rate      numeric;
    v_generation     integer := 0;   -- quantos níveis acima do vendedor
    v_is_first_node  boolean := true;
    v_safety_counter integer := 0;
    v_exists         boolean;
    v_paid_users     text[] := ARRAY[]::text[];
BEGIN
    -- -----------------------------------------------------------------------
    -- Validações iniciais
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
                WHEN lower(COALESCE(p.name, '')) LIKE '%adesão%' THEN 0
                WHEN lower(COALESCE(p.name, '')) LIKE '%adesao%' THEN 0
                WHEN lower(COALESCE(oi.selected_variation, '')) LIKE '%adesão%' THEN 0
                WHEN lower(COALESCE(oi.selected_variation, '')) LIKE '%adesao%' THEN 0
                -- Excluir Lançamento / Kit
                WHEN COALESCE(p.is_marketing_kit, false) = true THEN 0
                WHEN lower(COALESCE(p.name, '')) LIKE '%lançamento%' THEN 0
                WHEN lower(COALESCE(p.name, '')) LIKE '%lancamento%' THEN 0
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
    -- Buscar regras configuradas no app_settings
    -- -----------------------------------------------------------------------
    SELECT rules INTO v_rules FROM public.app_settings WHERE id = 'default';

    -- Comissão do vendedor direto (sempre 15% para qualquer cargo)
    v_affiliate_pct := COALESCE((v_rules->>'AFFILIATE_FIXED_PERCENTAGE')::numeric, 0.15);
    v_release_days  := COALESCE((v_rules->>'RELEASE_DAYS')::integer, 7);

    -- -----------------------------------------------------------------------
    -- Percorrer a cadeia de liderança (vendedor -> gestor -> gestor do gestor...)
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
        -- 1º NÓ: O próprio vendedor recebe comissão DIRETA
        -- Sempre AFFILIATE_FIXED_PERCENTAGE (15%), independente do cargo.
        -- ===================================================================
        IF v_is_first_node THEN
            -- Verifica se já existe comissão DIRECT para este vendedor neste pedido
            SELECT EXISTS (
                SELECT 1 FROM public.commissions
                WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = 'DIRECT'
            ) INTO v_exists;

            IF NOT v_exists THEN
                INSERT INTO public.commissions
                    (id, order_id, user_id, amount, type, status, release_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.id,
                    v_current_user_id,
                    round((v_net_sales * v_affiliate_pct)::numeric, 2),
                    'DIRECT',
                    'PENDING',
                    v_order.created_at::timestamptz + (v_release_days || ' days')::interval
                );
            END IF;

            v_is_first_node := false;

        -- ===================================================================
        -- NÓS SEGUINTES: Gestores acima do vendedor recebem comissão INDIRETA
        -- A taxa é determinada pela GERAÇÃO (distância do vendedor), não pelo cargo.
        --
        --   Geração 1 (gestor direto do vendedor) -> MANAGER_BASE_PERCENTAGE   (5%)
        --   Geração 2                              -> SUPERVISOR_PERCENTAGE     (2,5%)
        --   Geração 3                              -> AMBASSADOR_PERCENTAGE     (2%)
        --   Geração 4                              -> EXECUTIVE_DIRECTOR_PERCENTAGE (1%)
        --   Geração 5+                             -> 0% — encerra o loop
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
                    -- Geração 5 ou superior: nenhuma comissão, encerra
                    v_team_rate := 0;
            END CASE;

            -- Atingiu o limite de gerações — sai do loop imediatamente
            IF v_team_rate = 0 THEN EXIT; END IF;

            -- Verifica se já existe comissão INDIRECT para este gestor neste pedido
            SELECT EXISTS (
                SELECT 1 FROM public.commissions
                WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = 'INDIRECT'
            ) INTO v_exists;

            IF NOT v_exists THEN
                INSERT INTO public.commissions
                    (id, order_id, user_id, amount, type, status, release_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.id,
                    v_current_user_id,
                    round((v_net_sales * v_team_rate)::numeric, 2),
                    'INDIRECT',
                    'PENDING',
                    v_order.created_at::timestamptz + (v_release_days || ' days')::interval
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
-- PASSO 2: RECRIAR TRIGGER FUNCTION (sem alterações na lógica do trigger)
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_fn_calculate_order_commissions()
RETURNS TRIGGER AS $$
BEGIN
    IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;

    IF NEW.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
       AND NEW.affiliate_id IS NOT NULL THEN
        PERFORM public.calculate_order_commissions_for_order(NEW.id);
    END IF;

    IF NEW.status IN ('CANCELLED', 'REFUNDED') THEN
        -- 1. Bloquear comissões pendentes do pedido
        UPDATE public.commissions SET status = 'BLOCKED' WHERE order_id = NEW.id AND status = 'PENDING';

        -- 2. Estornar o saldo de comissões usado no pagamento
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

    -- Se pedido cancelado for reaberto como APPROVED: reverter o estorno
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

-- Recriar o trigger no banco
DROP TRIGGER IF EXISTS trg_orders_calculate_commissions ON public.orders;
CREATE TRIGGER trg_orders_calculate_commissions
AFTER INSERT OR UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_calculate_order_commissions();

-- =========================================================================
-- VALIDAÇÃO — Cenário 2: Clayton -> Monique -> João -> Pedro (todos MANAGER)
-- Venda de Pedro = R$ 1.000,00 (sem frete):
--
--   Pedro    DIRECT    15%    R$ 150,00
--   João     INDIRECT   5%    R$  50,00  (geração 1)
--   Monique  INDIRECT   2,5%  R$  25,00  (geração 2)
--   Clayton  INDIRECT   2%    R$  20,00  (geração 3)
--
-- Total distribuído: R$ 245,00
--
-- Para validar no SQL Editor do Supabase:
-- SELECT c.user_id, u.name, c.type, c.amount
-- FROM public.commissions c
-- JOIN public.users u ON u.id = c.user_id
-- WHERE c.order_id = '<ID_DO_PEDIDO_DO_PEDRO>';
-- =========================================================================
