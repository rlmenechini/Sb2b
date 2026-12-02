-- ============================================================================
-- Multi-Tenant Commission Calculation Fix + Direct-Sale Affiliate Assignment RPC
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

-- 1. Update calculate_order_commissions_for_order to be 100% tenant-aware
CREATE OR REPLACE FUNCTION public.calculate_order_commissions_for_order(p_order_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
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
    v_generation     integer := 0;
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
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
    IF NOT FOUND THEN RETURN false; END IF;

    IF v_order.affiliate_id IS NULL THEN RETURN false; END IF;
    IF v_order.status NOT IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
        THEN RETURN false;
    END IF;

    -- Pedidos de pré-cadastro de adesão NÃO geram comissão
    IF v_order.id LIKE 'ord_kit_%'
       OR (v_order.payment_data IS NOT NULL AND v_order.payment_data->>'affiliate_request_id' IS NOT NULL) THEN
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false;
    END IF;

    -- Calcular valor dos itens comissionáveis (excluindo Kit Adesão e Lançamento)
    SELECT
        COALESCE(SUM(oi.price * oi.quantity), 0),
        COALESCE(SUM(
            CASE
                WHEN oi.product_id = 'p_kit_adesao' THEN 0
                WHEN COALESCE(p.is_adhesion_kit, false) = true THEN 0
                WHEN COALESCE(p.name, '') ~* '(ades[^a-z]{1,2}o|adesao)' THEN 0
                WHEN COALESCE(oi.selected_variation, '') ~* '(ades[^a-z]{1,2}o|adesao)' THEN 0
                WHEN COALESCE(p.is_marketing_kit, false) = true THEN 0
                WHEN COALESCE(p.name, '') ~* '(lan[^a-z]{1,2}amento|lancamento)' THEN 0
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

    IF v_has_order_items AND v_commissionable_items_sum <= 0 THEN
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false;
    END IF;

    IF v_has_order_items THEN
        IF v_total_items_sum > 0 THEN
            v_discount_ratio := LEAST(1.0, GREATEST(0.0, (v_order.total - COALESCE(v_order.shipping_cost, 0)) / v_total_items_sum));
        END IF;
        v_net_sales := round((v_commissionable_items_sum * COALESCE(v_discount_ratio, 1.0))::numeric, 2);
    ELSE
        v_net_sales := v_order.total - COALESCE(v_order.shipping_cost, 0);
    END IF;

    IF v_net_sales <= 0 THEN
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false;
    END IF;

    -- Multi-Tenant: buscar regras do tenant dono do pedido
    SELECT rules INTO v_rules
    FROM public.app_settings
    WHERE tenant_id = v_order.tenant_id
    LIMIT 1;

    v_affiliate_pct := COALESCE((v_rules->>'AFFILIATE_FIXED_PERCENTAGE')::numeric, 0.15);
    v_release_days  := COALESCE((v_rules->>'RELEASE_DAYS')::integer, 7);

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

    -- Percorrer toda a cadeia de liderança da afiliada (vendedora -> 1º nível -> 2º -> 3º -> 4º)
    v_current_user_id := v_order.affiliate_id;

    WHILE v_current_user_id IS NOT NULL AND v_safety_counter < 10 LOOP
        v_safety_counter := v_safety_counter + 1;

        SELECT role::text, manager_id
          INTO v_current_role, v_current_manager_id
          FROM public.users
         WHERE id = v_current_user_id
           AND tenant_id = v_order.tenant_id;

        IF NOT FOUND THEN EXIT; END IF;

        IF v_is_first_node AND v_current_manager_id IS NULL AND v_order.manager_id IS NOT NULL THEN
            v_current_manager_id := v_order.manager_id;
        END IF;

        IF v_current_user_id = ANY(v_paid_users) THEN EXIT; END IF;
        v_paid_users := array_append(v_paid_users, v_current_user_id);

        IF NOT v_is_first_node AND v_current_role = 'CUSTOMER' THEN
            v_current_user_id := v_current_manager_id;
            CONTINUE;
        END IF;

        IF v_is_first_node THEN
            SELECT EXISTS (
                SELECT 1 FROM public.commissions
                WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = 'DIRECT'
            ) INTO v_exists;

            IF NOT v_exists THEN
                INSERT INTO public.commissions
                    (id, tenant_id, order_id, user_id, amount, type, status, release_date, payment_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.tenant_id,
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

            SELECT EXISTS (
                SELECT 1 FROM public.commissions
                WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = 'INDIRECT'
            ) INTO v_exists;

            IF NOT v_exists THEN
                INSERT INTO public.commissions
                    (id, tenant_id, order_id, user_id, amount, type, status, release_date, payment_date)
                VALUES (
                    'comm_' || replace(gen_random_uuid()::text, '-', ''),
                    v_order.tenant_id,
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

        v_current_user_id := v_current_manager_id;
    END LOOP;

    UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
    RETURN true;
END;
$function$;

-- 2. RPC segura para atribuir afiliado a um pedido de Venda Direta e calcular comissões para toda a estrutura
CREATE OR REPLACE FUNCTION public.admin_assign_order_affiliate(
  p_order_id text,
  p_affiliate_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role public.user_role;
  v_caller_tenant uuid;
  v_order public.orders%ROWTYPE;
  v_affiliate public.users%ROWTYPE;
  v_calculated boolean := false;
  v_commissions jsonb := '[]'::jsonb;
  v_comm_count integer := 0;
  v_comm_total numeric := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória.';
  END IF;

  SELECT role, tenant_id INTO v_caller_role, v_caller_tenant
  FROM public.users
  WHERE auth_id = auth.uid()
  LIMIT 1;

  IF v_caller_role NOT IN ('ADMIN'::public.user_role, 'SUPER_ADMIN'::public.user_role) THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores podem atribuir afiliado a um pedido.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'Pedido não encontrado.';
  END IF;

  IF v_caller_role <> 'SUPER_ADMIN'::public.user_role AND v_order.tenant_id <> v_caller_tenant THEN
    RAISE EXCEPTION 'Acesso negado: pedido pertence a outra empresa.';
  END IF;

  -- REGRA ESTRITA: só permite atribuir se o pedido estiver como Venda Direta
  IF v_order.affiliate_id IS NOT NULL OR v_order.manager_id IS NOT NULL THEN
    RAISE EXCEPTION 'Este pedido já possui afiliado/gestor atribuído e não é mais uma Venda Direta.';
  END IF;

  IF v_order.status IN ('CANCELLED'::public.order_status, 'REFUNDED'::public.order_status) THEN
    RAISE EXCEPTION 'Não é possível atribuir afiliado a um pedido cancelado ou reembolsado.';
  END IF;

  SELECT * INTO v_affiliate
  FROM public.users
  WHERE id = p_affiliate_id
    AND tenant_id = v_order.tenant_id
    AND deleted_at IS NULL
  LIMIT 1;

  IF v_affiliate.id IS NULL THEN
    RAISE EXCEPTION 'Afiliado não encontrado ou inativo nesta empresa.';
  END IF;

  IF v_affiliate.role NOT IN (
    'AFFILIATE'::public.user_role,
    'MANAGER'::public.user_role,
    'SUPERVISORA'::public.user_role,
    'EMBAIXADORA'::public.user_role,
    'DIRETORA_EXECUTIVA'::public.user_role
  ) THEN
    RAISE EXCEPTION 'O usuário selecionado não possui perfil de afiliado ou gestor.';
  END IF;

  -- Vincula afiliado e seu gestor direto ao pedido
  UPDATE public.orders
  SET affiliate_id = v_affiliate.id,
      manager_id = v_affiliate.manager_id,
      commission_calculated = false,
      updated_at = now()
  WHERE id = v_order.id;

  -- Se o pedido já está pago/aprovado/em transporte/entregue, calcula imediatamente para toda a estrutura
  IF v_order.status IN ('APPROVED'::public.order_status, 'LABEL_GENERATED'::public.order_status, 'PRINT_LABEL'::public.order_status, 'SHIPPED'::public.order_status, 'DELIVERED'::public.order_status) THEN
    v_calculated := public.calculate_order_commissions_for_order(v_order.id);
  END IF;

  SELECT
    COALESCE(jsonb_agg(jsonb_build_object(
      'id', c.id,
      'orderId', c.order_id,
      'userId', c.user_id,
      'userName', u.name,
      'userRole', u.role,
      'amount', c.amount,
      'type', c.type,
      'status', c.status,
      'releaseDate', c.release_date,
      'paymentDate', c.payment_date
    ) ORDER BY (c.type = 'DIRECT') DESC, c.amount DESC), '[]'::jsonb),
    COUNT(*),
    COALESCE(SUM(c.amount), 0)
  INTO v_commissions, v_comm_count, v_comm_total
  FROM public.commissions c
  LEFT JOIN public.users u ON u.id = c.user_id
  WHERE c.order_id = v_order.id;

  RETURN jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'affiliate_id', v_affiliate.id,
    'affiliate_name', v_affiliate.name,
    'manager_id', v_affiliate.manager_id,
    'commissions_calculated', v_calculated,
    'commissions_count', v_comm_count,
    'total_commission_amount', v_comm_total,
    'commissions', v_commissions
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_assign_order_affiliate(text, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
