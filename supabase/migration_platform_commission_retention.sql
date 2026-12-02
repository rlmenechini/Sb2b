-- ============================================================================
-- Platform Billing Model: Monthly First-Commissions Retention per Affiliate/Manager
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

-- 1. Extend public.tenants with billing_model & monthly_commission_fee_amount
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS billing_model text NOT NULL DEFAULT 'PERCENT_SALES',
  ADD COLUMN IF NOT EXISTS monthly_commission_fee_amount numeric(10,2) NOT NULL DEFAULT 0.00;

DO $$ BEGIN
  ALTER TABLE public.tenants
    ADD CONSTRAINT tenants_billing_model_check
    CHECK (billing_model IN ('PERCENT_SALES', 'COMMISSION_RETENTION', 'HYBRID'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.tenants
    ADD CONSTRAINT tenants_monthly_commission_fee_check
    CHECK (monthly_commission_fee_amount >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Extend public.commissions with gross_amount & platform_fee_retained for transparent statements
ALTER TABLE public.commissions
  ADD COLUMN IF NOT EXISTS gross_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS platform_fee_retained numeric(12,2) NOT NULL DEFAULT 0.00;

-- Backfill gross_amount for any existing rows
UPDATE public.commissions
SET gross_amount = amount
WHERE gross_amount IS NULL;

-- 3. Auditable retention ledger: public.platform_commission_retentions
CREATE TABLE IF NOT EXISTS public.platform_commission_retentions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id text NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  commission_id text,
  commission_type text NOT NULL DEFAULT 'DIRECT',
  reference_month text NOT NULL, -- YYYY-MM in America/Sao_Paulo
  gross_commission_amount numeric(12,2) NOT NULL,
  retained_amount numeric(12,2) NOT NULL CHECK (retained_amount > 0),
  net_commission_amount numeric(12,2) NOT NULL CHECK (net_commission_amount >= 0),
  monthly_cap_amount numeric(12,2) NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVERSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reversed_at timestamptz,
  CONSTRAINT uq_platform_retention_order_user UNIQUE (order_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_platform_retentions_tenant_user_month
  ON public.platform_commission_retentions (tenant_id, user_id, reference_month)
  WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_platform_retentions_tenant_created
  ON public.platform_commission_retentions (tenant_id, created_at DESC)
  WHERE status = 'ACTIVE';

ALTER TABLE public.platform_commission_retentions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mt_tenant_rw ON public.platform_commission_retentions;
CREATE POLICY mt_tenant_rw ON public.platform_commission_retentions
  FOR ALL
  USING (public.is_super_admin() OR tenant_id = public.current_tenant_id())
  WITH CHECK (public.is_super_admin() OR tenant_id = public.current_tenant_id());

-- 4. Trigger: auto-reverse platform retentions when an order is CANCELLED or REFUNDED
CREATE OR REPLACE FUNCTION public.trg_reverse_platform_retentions_on_order_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('CANCELLED', 'REFUNDED') AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.platform_commission_retentions
    SET status = 'REVERSED',
        reversed_at = NOW()
    WHERE order_id = NEW.id
      AND status = 'ACTIVE';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_reverse_platform_retentions ON public.orders;
CREATE TRIGGER trg_orders_reverse_platform_retentions
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_reverse_platform_retentions_on_order_cancel();

-- 5. Update calculate_order_commissions_for_order to apply monthly platform commission retention atomically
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

    v_billing_model          text := 'PERCENT_SALES';
    v_monthly_fee_cap        numeric := 0;
    v_ref_month              text;
    v_already_retained       numeric := 0;
    v_remaining_fee          numeric := 0;
    v_gross_comm             numeric := 0;
    v_retained_now           numeric := 0;
    v_net_comm               numeric := 0;
    v_comm_id                text;
    v_comm_type              text;
    v_comm_status            public.commission_status;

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

    -- Read tenant billing config (for monthly first-commissions retention)
    SELECT COALESCE(billing_model, 'PERCENT_SALES'), COALESCE(monthly_commission_fee_amount, 0)
      INTO v_billing_model, v_monthly_fee_cap
      FROM public.tenants
     WHERE id = v_order.tenant_id;

    v_ref_month := to_char(v_order.created_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM');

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
            v_comm_type := 'DIRECT';
            v_gross_comm := round((v_net_sales * v_affiliate_pct)::numeric, 2);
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
            v_comm_type := 'INDIRECT';
            v_gross_comm := round((v_net_sales * v_team_rate)::numeric, 2);
        END IF;

        SELECT EXISTS (
            SELECT 1 FROM public.commissions
            WHERE order_id = v_order.id AND user_id = v_current_user_id AND type = v_comm_type::public.commission_type
        ) INTO v_exists;

        IF NOT v_exists AND v_gross_comm > 0 THEN
            v_retained_now := 0;
            v_net_comm := v_gross_comm;

            -- Apply monthly first-commissions retention for AFFILIATE and MANAGER roles
            IF v_billing_model IN ('COMMISSION_RETENTION', 'HYBRID')
               AND v_monthly_fee_cap > 0
               AND v_current_role IN ('AFFILIATE', 'MANAGER') THEN
                -- Serialize per (tenant, user, month) to avoid concurrent cap race conditions
                PERFORM pg_advisory_xact_lock(hashtext(v_order.tenant_id::text || ':' || v_current_user_id || ':' || v_ref_month));

                SELECT COALESCE(SUM(retained_amount), 0)
                  INTO v_already_retained
                  FROM public.platform_commission_retentions
                 WHERE tenant_id = v_order.tenant_id
                   AND user_id = v_current_user_id
                   AND reference_month = v_ref_month
                   AND status = 'ACTIVE';

                v_remaining_fee := GREATEST(0, round((v_monthly_fee_cap - v_already_retained)::numeric, 2));
                IF v_remaining_fee > 0 THEN
                    v_retained_now := LEAST(v_gross_comm, v_remaining_fee);
                    v_net_comm := round((v_gross_comm - v_retained_now)::numeric, 2);
                END IF;
            END IF;

            v_comm_id := 'comm_' || replace(gen_random_uuid()::text, '-', '');
            v_comm_status := CASE WHEN v_net_comm <= 0 THEN 'RELEASED'::public.commission_status ELSE 'PENDING'::public.commission_status END;

            INSERT INTO public.commissions
                (id, tenant_id, order_id, user_id, amount, gross_amount, platform_fee_retained, type, status, release_date, payment_date)
            VALUES (
                v_comm_id,
                v_order.tenant_id,
                v_order.id,
                v_current_user_id,
                v_net_comm,
                v_gross_comm,
                v_retained_now,
                v_comm_type::public.commission_type,
                v_comm_status,
                v_order.created_at::timestamptz + (v_release_days || ' days')::interval,
                v_payment_date
            );

            IF v_retained_now > 0 THEN
                INSERT INTO public.platform_commission_retentions (
                    tenant_id, order_id, user_id, commission_id, commission_type,
                    reference_month, gross_commission_amount, retained_amount, net_commission_amount,
                    monthly_cap_amount, status
                )
                VALUES (
                    v_order.tenant_id, v_order.id, v_current_user_id, v_comm_id, v_comm_type,
                    v_ref_month, v_gross_comm, v_retained_now, v_net_comm,
                    v_monthly_fee_cap, 'ACTIVE'
                )
                ON CONFLICT (order_id, user_id) DO NOTHING;
            END IF;
        END IF;

        v_current_user_id := v_current_manager_id;
    END LOOP;

    UPDATE public.orders SET commission_calculated = true WHERE id = v_order.id;
    RETURN true;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.calculate_order_commissions_for_order(text) TO authenticated, anon, service_role;

-- 6. Update Super Admin RPCs to support billing_model & monthly_commission_fee_amount
DROP FUNCTION IF EXISTS public.super_admin_create_tenant_with_admin(text, text, text, text, text, text, text, text, text, text, text, text, tenant_status, numeric, integer, date, jsonb, text);

CREATE OR REPLACE FUNCTION public.super_admin_create_tenant_with_admin(
  p_name text,
  p_slug text,
  p_admin_email text,
  p_admin_password text,
  p_admin_name text DEFAULT 'Administrador'::text,
  p_legal_name text DEFAULT NULL::text,
  p_cnpj text DEFAULT NULL::text,
  p_custom_domain text DEFAULT NULL::text,
  p_logo_url text DEFAULT NULL::text,
  p_owner_name text DEFAULT NULL::text,
  p_owner_email text DEFAULT NULL::text,
  p_owner_phone text DEFAULT NULL::text,
  p_status tenant_status DEFAULT 'ACTIVE'::tenant_status,
  p_platform_fee_percent numeric DEFAULT 0.00,
  p_billing_cycle_day integer DEFAULT 5,
  p_next_due_date date DEFAULT NULL::date,
  p_enabled_modules jsonb DEFAULT NULL::jsonb,
  p_notes text DEFAULT NULL::text,
  p_billing_model text DEFAULT 'PERCENT_SALES'::text,
  p_monthly_commission_fee_amount numeric DEFAULT 0.00
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  v_tenant_id uuid;
  v_auth_user_id uuid;
  v_clean_slug text;
  v_clean_email text;
  v_clean_domain text;
  v_modules jsonb;
  v_model text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN pode criar clientes.';
  END IF;

  v_clean_slug := lower(regexp_replace(btrim(COALESCE(p_slug, '')), '[^a-z0-9-]+', '-', 'g'));
  v_clean_slug := trim(both '-' from v_clean_slug);
  IF v_clean_slug = '' THEN
    RAISE EXCEPTION 'Slug inválido.';
  END IF;

  v_clean_email := lower(btrim(COALESCE(p_admin_email, '')));
  IF v_clean_email = '' OR position('@' in v_clean_email) = 0 THEN
    RAISE EXCEPTION 'E-mail do administrador inválido.';
  END IF;

  IF length(COALESCE(p_admin_password, '')) < 8 THEN
    RAISE EXCEPTION 'A senha do administrador deve ter no mínimo 8 caracteres.';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_clean_email) THEN
    RAISE EXCEPTION 'Já existe um usuário cadastrado com o e-mail %.', v_clean_email;
  END IF;

  v_model := COALESCE(NULLIF(upper(btrim(COALESCE(p_billing_model, ''))), ''), 'PERCENT_SALES');
  IF v_model NOT IN ('PERCENT_SALES', 'COMMISSION_RETENTION', 'HYBRID') THEN
    RAISE EXCEPTION 'Modelo de cobrança inválido: %.', v_model;
  END IF;

  v_clean_domain := NULLIF(lower(regexp_replace(btrim(COALESCE(p_custom_domain, '')), '^https?://|^www\.|/.*$', '', 'gi')), '');
  v_modules := COALESCE(
    p_enabled_modules,
    '{"affiliates":true,"bling":true,"whatsapp":true,"mercadopago":true,"superfrete":true,"campaigns":true,"contracts":true}'::jsonb
  );

  INSERT INTO public.tenants (
    name, legal_name, cnpj, slug, custom_domain, logo_url,
    owner_name, owner_email, owner_phone,
    status, platform_fee_percent, billing_model, monthly_commission_fee_amount,
    billing_cycle_day, next_due_date, enabled_modules, notes, is_default
  )
  VALUES (
    btrim(p_name), NULLIF(btrim(COALESCE(p_legal_name, '')), ''), NULLIF(btrim(COALESCE(p_cnpj, '')), ''),
    v_clean_slug, v_clean_domain, NULLIF(btrim(COALESCE(p_logo_url, '')), ''),
    COALESCE(NULLIF(btrim(COALESCE(p_owner_name, '')), ''), btrim(p_admin_name)),
    COALESCE(NULLIF(lower(btrim(COALESCE(p_owner_email, ''))), ''), v_clean_email),
    NULLIF(btrim(COALESCE(p_owner_phone, '')), ''),
    COALESCE(p_status, 'ACTIVE'::public.tenant_status),
    COALESCE(p_platform_fee_percent, 0.00),
    v_model,
    GREATEST(0, COALESCE(p_monthly_commission_fee_amount, 0.00)),
    COALESCE(p_billing_cycle_day, 5),
    p_next_due_date,
    v_modules,
    p_notes,
    false
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.site_customization (tenant_id, logo, banners, primary_color, secondary_color)
  VALUES (v_tenant_id, COALESCE(NULLIF(btrim(COALESCE(p_logo_url, '')), ''), ''), '[]'::jsonb, '#002b5c', '#004a99')
  ON CONFLICT (tenant_id) DO NOTHING;

  INSERT INTO public.app_settings (id, tenant_id, rules, global_payment_days)
  VALUES (v_tenant_id::text, v_tenant_id, '{}'::jsonb, 15)
  ON CONFLICT (tenant_id) DO NOTHING;

  v_auth_user_id := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_auth_user_id,
    'authenticated',
    'authenticated',
    v_clean_email,
    extensions.crypt(p_admin_password, extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('name', COALESCE(NULLIF(btrim(p_admin_name), ''), 'Administrador'), 'role', 'ADMIN', 'tenant_id', v_tenant_id::text),
    now(),
    now(),
    '', '', '', ''
  );

  INSERT INTO auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(),
    v_auth_user_id,
    v_auth_user_id::text,
    jsonb_build_object('sub', v_auth_user_id::text, 'email', v_clean_email, 'email_verified', true, 'phone_verified', false),
    'email',
    now(),
    now(),
    now()
  );

  UPDATE public.users
  SET role = 'ADMIN'::public.user_role,
      tenant_id = v_tenant_id,
      name = COALESCE(NULLIF(btrim(p_admin_name), ''), 'Administrador'),
      must_reset_password = false,
      updated_at = now()
  WHERE auth_id = v_auth_user_id;

  RETURN jsonb_build_object(
    'tenant_id', v_tenant_id,
    'slug', v_clean_slug,
    'admin_user_id', v_auth_user_id,
    'admin_email', v_clean_email
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.super_admin_create_tenant_with_admin(text, text, text, text, text, text, text, text, text, text, text, text, tenant_status, numeric, integer, date, jsonb, text, text, numeric) TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.super_admin_update_tenant(uuid, text, text, text, text, text, text, text, text, text, tenant_status, numeric, integer, date, jsonb, text);

CREATE OR REPLACE FUNCTION public.super_admin_update_tenant(
  p_tenant_id uuid,
  p_name text,
  p_slug text,
  p_legal_name text DEFAULT NULL::text,
  p_cnpj text DEFAULT NULL::text,
  p_custom_domain text DEFAULT NULL::text,
  p_logo_url text DEFAULT NULL::text,
  p_owner_name text DEFAULT NULL::text,
  p_owner_email text DEFAULT NULL::text,
  p_owner_phone text DEFAULT NULL::text,
  p_status tenant_status DEFAULT 'ACTIVE'::tenant_status,
  p_platform_fee_percent numeric DEFAULT 0.00,
  p_billing_cycle_day integer DEFAULT 5,
  p_next_due_date date DEFAULT NULL::date,
  p_enabled_modules jsonb DEFAULT NULL::jsonb,
  p_notes text DEFAULT NULL::text,
  p_billing_model text DEFAULT NULL::text,
  p_monthly_commission_fee_amount numeric DEFAULT NULL::numeric
)
RETURNS tenants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_updated public.tenants;
  v_clean_slug text;
  v_clean_domain text;
  v_model text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN pode editar clientes.';
  END IF;

  v_clean_slug := lower(regexp_replace(btrim(COALESCE(p_slug, '')), '[^a-z0-9-]+', '-', 'g'));
  v_clean_slug := trim(both '-' from v_clean_slug);
  v_clean_domain := NULLIF(lower(regexp_replace(btrim(COALESCE(p_custom_domain, '')), '^https?://|^www\.|/.*$', '', 'gi')), '');

  IF p_billing_model IS NOT NULL THEN
    v_model := upper(btrim(p_billing_model));
    IF v_model NOT IN ('PERCENT_SALES', 'COMMISSION_RETENTION', 'HYBRID') THEN
      RAISE EXCEPTION 'Modelo de cobrança inválido: %.', v_model;
    END IF;
  END IF;

  UPDATE public.tenants
  SET name = btrim(p_name),
      slug = v_clean_slug,
      legal_name = NULLIF(btrim(COALESCE(p_legal_name, '')), ''),
      cnpj = NULLIF(btrim(COALESCE(p_cnpj, '')), ''),
      custom_domain = v_clean_domain,
      logo_url = NULLIF(btrim(COALESCE(p_logo_url, '')), ''),
      owner_name = NULLIF(btrim(COALESCE(p_owner_name, '')), ''),
      owner_email = NULLIF(lower(btrim(COALESCE(p_owner_email, ''))), ''),
      owner_phone = NULLIF(btrim(COALESCE(p_owner_phone, '')), ''),
      status = COALESCE(p_status, status),
      platform_fee_percent = COALESCE(p_platform_fee_percent, platform_fee_percent),
      billing_model = COALESCE(v_model, billing_model),
      monthly_commission_fee_amount = GREATEST(0, COALESCE(p_monthly_commission_fee_amount, monthly_commission_fee_amount)),
      billing_cycle_day = COALESCE(p_billing_cycle_day, billing_cycle_day),
      next_due_date = p_next_due_date,
      enabled_modules = COALESCE(p_enabled_modules, enabled_modules),
      notes = p_notes,
      updated_at = now()
  WHERE id = p_tenant_id
  RETURNING * INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'Cliente não encontrado.';
  END IF;

  IF p_logo_url IS NOT NULL THEN
    INSERT INTO public.site_customization (tenant_id, logo, banners, primary_color, secondary_color)
    VALUES (p_tenant_id, btrim(p_logo_url), '[]'::jsonb, '#002b5c', '#004a99')
    ON CONFLICT (tenant_id) DO UPDATE SET logo = EXCLUDED.logo, updated_at = now();
  END IF;

  RETURN v_updated;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.super_admin_update_tenant(uuid, text, text, text, text, text, text, text, text, text, tenant_status, numeric, integer, date, jsonb, text, text, numeric) TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_tenants_overview(timestamptz, timestamptz);

CREATE OR REPLACE FUNCTION public.get_tenants_overview(
  p_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS TABLE(
  id uuid,
  name text,
  legal_name text,
  cnpj text,
  slug text,
  custom_domain text,
  logo_url text,
  owner_name text,
  owner_email text,
  owner_phone text,
  status tenant_status,
  platform_fee_percent numeric,
  billing_model text,
  monthly_commission_fee_amount numeric,
  billing_cycle_day integer,
  next_due_date date,
  notes text,
  enabled_modules jsonb,
  is_default boolean,
  created_at timestamp with time zone,
  users_count bigint,
  products_count bigint,
  orders_count bigint,
  paid_orders_count bigint,
  gmv_total numeric,
  platform_fee_due numeric,
  platform_retention_due numeric,
  retained_partners_count bigint,
  total_platform_due numeric
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  RETURN QUERY
  SELECT
    t.id,
    t.name,
    t.legal_name,
    t.cnpj,
    t.slug,
    t.custom_domain,
    COALESCE(NULLIF(t.logo_url, ''), sc.logo) AS logo_url,
    t.owner_name,
    t.owner_email,
    t.owner_phone,
    t.status,
    t.platform_fee_percent,
    t.billing_model,
    t.monthly_commission_fee_amount,
    t.billing_cycle_day,
    t.next_due_date,
    t.notes,
    t.enabled_modules,
    t.is_default,
    t.created_at,
    COALESCE(u_agg.cnt, 0)::bigint AS users_count,
    COALESCE(p_agg.cnt, 0)::bigint AS products_count,
    COALESCE(o_agg.total_cnt, 0)::bigint AS orders_count,
    COALESCE(o_agg.paid_cnt, 0)::bigint AS paid_orders_count,
    COALESCE(o_agg.gmv, 0)::numeric AS gmv_total,
    (CASE
      WHEN t.billing_model IN ('PERCENT_SALES', 'HYBRID')
        THEN ROUND(COALESCE(o_agg.gmv, 0) * t.platform_fee_percent / 100.0, 2)
      ELSE 0
    END)::numeric AS platform_fee_due,
    COALESCE(r_agg.retained_total, 0)::numeric AS platform_retention_due,
    COALESCE(r_agg.partners_cnt, 0)::bigint AS retained_partners_count,
    (
      (CASE
        WHEN t.billing_model IN ('PERCENT_SALES', 'HYBRID')
          THEN ROUND(COALESCE(o_agg.gmv, 0) * t.platform_fee_percent / 100.0, 2)
        ELSE 0
      END) + COALESCE(r_agg.retained_total, 0)
    )::numeric AS total_platform_due
  FROM public.tenants t
  LEFT JOIN public.site_customization sc ON sc.tenant_id = t.id
  LEFT JOIN (
    SELECT u.tenant_id, count(*) AS cnt
    FROM public.users u
    WHERE u.deleted_at IS NULL
    GROUP BY u.tenant_id
  ) u_agg ON u_agg.tenant_id = t.id
  LEFT JOIN (
    SELECT p.tenant_id, count(*) AS cnt
    FROM public.products p
    GROUP BY p.tenant_id
  ) p_agg ON p_agg.tenant_id = t.id
  LEFT JOIN (
    SELECT
      o.tenant_id,
      count(*) AS total_cnt,
      count(*) FILTER (WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')) AS paid_cnt,
      COALESCE(SUM(o.total) FILTER (WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')), 0) AS gmv
    FROM public.orders o
    WHERE (p_start_date IS NULL OR o.created_at >= p_start_date)
      AND (p_end_date IS NULL OR o.created_at <= p_end_date)
    GROUP BY o.tenant_id
  ) o_agg ON o_agg.tenant_id = t.id
  LEFT JOIN (
    SELECT
      r.tenant_id,
      COALESCE(SUM(r.retained_amount), 0) AS retained_total,
      COUNT(DISTINCT r.user_id) AS partners_cnt
    FROM public.platform_commission_retentions r
    WHERE r.status = 'ACTIVE'
      AND (p_start_date IS NULL OR r.created_at >= p_start_date)
      AND (p_end_date IS NULL OR r.created_at <= p_end_date)
    GROUP BY r.tenant_id
  ) r_agg ON r_agg.tenant_id = t.id
  ORDER BY t.is_default DESC, t.created_at DESC;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_tenants_overview(timestamptz, timestamptz) TO authenticated, service_role;

-- 7. RPC for Affiliate / Manager Dashboard: monthly platform fee progress
CREATE OR REPLACE FUNCTION public.get_my_platform_fee_progress(p_month text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user record;
  v_tenant record;
  v_month text;
  v_retained numeric := 0;
  v_entries jsonb := '[]'::jsonb;
BEGIN
  SELECT id, tenant_id, role::text AS role
    INTO v_user
    FROM public.users
   WHERE auth_id = auth.uid()
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('enabled', false);
  END IF;

  SELECT billing_model, monthly_commission_fee_amount
    INTO v_tenant
    FROM public.tenants
   WHERE id = v_user.tenant_id;

  IF NOT FOUND
     OR v_tenant.billing_model NOT IN ('COMMISSION_RETENTION', 'HYBRID')
     OR COALESCE(v_tenant.monthly_commission_fee_amount, 0) <= 0
     OR v_user.role NOT IN ('AFFILIATE', 'MANAGER') THEN
    RETURN jsonb_build_object('enabled', false);
  END IF;

  v_month := COALESCE(NULLIF(btrim(COALESCE(p_month, '')), ''), to_char(NOW() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM'));

  SELECT
    COALESCE(SUM(retained_amount), 0),
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', id,
          'orderId', order_id,
          'commissionType', commission_type,
          'grossAmount', gross_commission_amount,
          'retainedAmount', retained_amount,
          'netAmount', net_commission_amount,
          'createdAt', created_at
        ) ORDER BY created_at DESC
      ),
      '[]'::jsonb
    )
  INTO v_retained, v_entries
  FROM public.platform_commission_retentions
  WHERE tenant_id = v_user.tenant_id
    AND user_id = v_user.id
    AND reference_month = v_month
    AND status = 'ACTIVE';

  RETURN jsonb_build_object(
    'enabled', true,
    'billingModel', v_tenant.billing_model,
    'referenceMonth', v_month,
    'monthlyCap', v_tenant.monthly_commission_fee_amount,
    'retainedThisMonth', v_retained,
    'remainingThisMonth', GREATEST(0, round((v_tenant.monthly_commission_fee_amount - v_retained)::numeric, 2)),
    'isCompleted', v_retained >= v_tenant.monthly_commission_fee_amount,
    'entries', v_entries
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_platform_fee_progress(text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
