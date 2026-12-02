-- ============================================================================
-- Multi-Niche Product Catalog Upgrade Migration
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

-- 1. Add multi-niche columns to public.products (100% backward-compatible)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS product_type text NOT NULL DEFAULT 'SIMPLE',
  ADD COLUMN IF NOT EXISTS brand text,
  ADD COLUMN IF NOT EXISTS gtin_ean text,
  ADD COLUMN IF NOT EXISTS short_description text,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS variation_labels jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS attributes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS custom_badge text,
  ADD COLUMN IF NOT EXISTS compare_at_price numeric,
  ADD COLUMN IF NOT EXISTS cost_price numeric,
  ADD COLUMN IF NOT EXISTS commissionable boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS custom_commission_percent numeric(5,2),
  ADD COLUMN IF NOT EXISTS cest text,
  ADD COLUMN IF NOT EXISTS origin_code smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unit_of_measure text NOT NULL DEFAULT 'UN',
  ADD COLUMN IF NOT EXISTS min_order_qty integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS max_order_qty integer,
  ADD COLUMN IF NOT EXISTS wholesale_tiers jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS track_stock boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS allow_backorder boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS min_stock_alert integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS handling_days integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS requires_shipping boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS free_shipping boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS digital_file_url text,
  ADD COLUMN IF NOT EXISTS kit_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS video_url text,
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS seo_title text,
  ADD COLUMN IF NOT EXISTS seo_description text,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0;

-- Check constraints (idempotent)
DO $$ BEGIN
  ALTER TABLE public.products
    ADD CONSTRAINT products_product_type_check
    CHECK (product_type IN ('SIMPLE', 'VARIABLE', 'KIT', 'DIGITAL', 'SERVICE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.products
    ADD CONSTRAINT products_min_order_qty_check
    CHECK (min_order_qty >= 1);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Helpful indexes per tenant
CREATE UNIQUE INDEX IF NOT EXISTS products_tenant_slug_uq
  ON public.products (tenant_id, lower(slug))
  WHERE slug IS NOT NULL AND btrim(slug) <> '';

CREATE INDEX IF NOT EXISTS idx_products_tenant_featured_order
  ON public.products (tenant_id, is_featured DESC, display_order ASC);

CREATE INDEX IF NOT EXISTS idx_products_tenant_brand
  ON public.products (tenant_id, lower(brand))
  WHERE brand IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_tags_gin
  ON public.products USING gin (tags);

-- 2. Update calculate_order_commissions_for_order to respect products.commissionable = false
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

    IF v_order.id LIKE 'ord_kit_%'
       OR (v_order.payment_data IS NOT NULL AND v_order.payment_data->>'affiliate_request_id' IS NOT NULL) THEN
        UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
        RETURN false;
    END IF;

    -- Calcular valor dos itens comissionáveis (respeitando products.commissionable + flags de kit)
    SELECT
        COALESCE(SUM(oi.price * oi.quantity), 0),
        COALESCE(SUM(
            CASE
                WHEN COALESCE(p.commissionable, true) = false THEN 0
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

NOTIFY pgrst, 'reload schema';
