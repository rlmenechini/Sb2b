-- ==============================================================================
-- Migration: Platform Database Cost + 7-Day CDC Pending/Available Split
--            + Automated Platform Billing to Partner Withdrawals (Saques Parceiros)
-- Target DB: ppnjfawmeayynawqodkv
-- ==============================================================================

-- 1. Add monthly database cost column to public.tenants
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS database_cost_amount numeric(10,2) NOT NULL DEFAULT 0.00;

ALTER TABLE public.tenants
  DROP CONSTRAINT IF EXISTS tenants_database_cost_nonneg;

ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_database_cost_nonneg
  CHECK (database_cost_amount >= 0);

-- 2. Singleton table for Master Platform PIX / Bank override
CREATE TABLE IF NOT EXISTS public.platform_billing_settings (
  id text PRIMARY KEY DEFAULT 'default',
  beneficiary_name text NOT NULL DEFAULT 'Plataforma SB2B',
  pix_key text,
  bank_name text,
  agency text,
  account text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_billing_settings (id, beneficiary_name)
VALUES ('default', 'Plataforma SB2B')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_billing_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super admin manages platform billing settings" ON public.platform_billing_settings;
CREATE POLICY "Super admin manages platform billing settings"
  ON public.platform_billing_settings
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 3. Auditable Platform Billing Invoices ledger
CREATE TABLE IF NOT EXISTS public.platform_billing_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  withdrawal_request_id text REFERENCES public.withdrawal_requests(id) ON DELETE SET NULL,
  reference_month text NOT NULL,
  due_date date NOT NULL,
  sales_fee_available numeric(12,2) NOT NULL DEFAULT 0.00,
  sales_fee_pending_snapshot numeric(12,2) NOT NULL DEFAULT 0.00,
  retention_fee_available numeric(12,2) NOT NULL DEFAULT 0.00,
  database_cost_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  total_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  orders_count integer NOT NULL DEFAULT 0,
  retentions_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'CANCELLED')),
  pix_key text,
  bank_name text,
  beneficiary_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_platform_billing_invoices_tenant_due
  ON public.platform_billing_invoices (tenant_id, due_date DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_billing_tenant_due_active
  ON public.platform_billing_invoices (tenant_id, due_date)
  WHERE status <> 'CANCELLED';

ALTER TABLE public.platform_billing_invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super admin manages all platform billing invoices" ON public.platform_billing_invoices;
CREATE POLICY "Super admin manages all platform billing invoices"
  ON public.platform_billing_invoices
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Tenant admins view own platform billing invoices" ON public.platform_billing_invoices;
CREATE POLICY "Tenant admins view own platform billing invoices"
  ON public.platform_billing_invoices
  FOR SELECT
  TO authenticated
  USING (
    tenant_id = public.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.auth_id = auth.uid()
        AND u.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- 4. Track billed orders & retentions (prevents double-billing across cycles)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS platform_billing_id uuid REFERENCES public.platform_billing_invoices(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_orders_platform_billing_unbilled
  ON public.orders (tenant_id, created_at)
  WHERE platform_billing_id IS NULL;

ALTER TABLE public.platform_commission_retentions
  ADD COLUMN IF NOT EXISTS platform_billing_id uuid REFERENCES public.platform_billing_invoices(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_retentions_platform_billing_unbilled
  ON public.platform_commission_retentions (tenant_id, created_at)
  WHERE platform_billing_id IS NULL AND status = 'ACTIVE';

-- 5. Extend withdrawal_requests to represent Platform Billing entries cleanly
ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS is_platform_billing boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS platform_billing_id uuid REFERENCES public.platform_billing_invoices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS billing_due_date date,
  ADD COLUMN IF NOT EXISTS billing_breakdown jsonb;

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_platform_billing
  ON public.withdrawal_requests (tenant_id, is_platform_billing, status);

-- Sync invoice status when a platform billing withdrawal is APPROVED or REJECTED
CREATE OR REPLACE FUNCTION public.sync_platform_billing_on_withdrawal_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.is_platform_billing, false) = true AND NEW.platform_billing_id IS NOT NULL THEN
    IF NEW.status = 'APPROVED' AND COALESCE(OLD.status, '') <> 'APPROVED' THEN
      UPDATE public.platform_billing_invoices
         SET status = 'PAID',
             paid_at = COALESCE(NEW.processed_at, NOW())
       WHERE id = NEW.platform_billing_id;
    ELSIF NEW.status = 'REJECTED' AND COALESCE(OLD.status, '') <> 'REJECTED' THEN
      UPDATE public.platform_billing_invoices
         SET status = 'CANCELLED'
       WHERE id = NEW.platform_billing_id;

      -- Release orders & retentions so they become available again for future billing
      UPDATE public.orders
         SET platform_billing_id = NULL
       WHERE platform_billing_id = NEW.platform_billing_id;

      UPDATE public.platform_commission_retentions
         SET platform_billing_id = NULL
       WHERE platform_billing_id = NEW.platform_billing_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_withdrawal_sync_platform_billing ON public.withdrawal_requests;
CREATE TRIGGER trg_withdrawal_sync_platform_billing
  AFTER UPDATE OF status ON public.withdrawal_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_platform_billing_on_withdrawal_update();

-- 6. RPCs for Master Platform PIX / Bank Settings (with Super Admin fallback)
CREATE OR REPLACE FUNCTION public.get_platform_billing_settings()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg record;
  v_sa record;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  SELECT * INTO v_cfg FROM public.platform_billing_settings WHERE id = 'default' LIMIT 1;

  SELECT id, name, email, bank_account
    INTO v_sa
    FROM public.users
   WHERE role = 'SUPER_ADMIN'
     AND deleted_at IS NULL
   ORDER BY created_at ASC
   LIMIT 1;

  RETURN jsonb_build_object(
    'beneficiaryName', COALESCE(NULLIF(btrim(COALESCE(v_cfg.beneficiary_name, '')), ''), v_sa.name, 'Plataforma SB2B'),
    'overridePixKey', COALESCE(v_cfg.pix_key, ''),
    'overrideBankName', COALESCE(v_cfg.bank_name, ''),
    'overrideAgency', COALESCE(v_cfg.agency, ''),
    'overrideAccount', COALESCE(v_cfg.account, ''),
    'superAdminPixKey', COALESCE(v_sa.bank_account->>'pixKey', ''),
    'superAdminBankName', COALESCE(v_sa.bank_account->>'bankName', ''),
    'superAdminAgency', COALESCE(v_sa.bank_account->>'agency', ''),
    'superAdminAccount', COALESCE(v_sa.bank_account->>'account', ''),
    'effectivePixKey', COALESCE(
      NULLIF(btrim(COALESCE(v_cfg.pix_key, '')), ''),
      NULLIF(btrim(COALESCE(v_sa.bank_account->>'pixKey', '')), ''),
      ''
    ),
    'effectiveBankName', COALESCE(
      NULLIF(btrim(COALESCE(v_cfg.bank_name, '')), ''),
      NULLIF(btrim(COALESCE(v_sa.bank_account->>'bankName', '')), ''),
      ''
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_platform_billing_settings() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.upsert_platform_billing_settings(
  p_beneficiary_name text DEFAULT NULL,
  p_pix_key text DEFAULT NULL,
  p_bank_name text DEFAULT NULL,
  p_agency text DEFAULT NULL,
  p_account text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  INSERT INTO public.platform_billing_settings (id, beneficiary_name, pix_key, bank_name, agency, account, updated_at)
  VALUES (
    'default',
    COALESCE(NULLIF(btrim(COALESCE(p_beneficiary_name, '')), ''), 'Plataforma SB2B'),
    NULLIF(btrim(COALESCE(p_pix_key, '')), ''),
    NULLIF(btrim(COALESCE(p_bank_name, '')), ''),
    NULLIF(btrim(COALESCE(p_agency, '')), ''),
    NULLIF(btrim(COALESCE(p_account, '')), ''),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    beneficiary_name = EXCLUDED.beneficiary_name,
    pix_key = EXCLUDED.pix_key,
    bank_name = EXCLUDED.bank_name,
    agency = EXCLUDED.agency,
    account = EXCLUDED.account,
    updated_at = NOW();

  RETURN public.get_platform_billing_settings();
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_platform_billing_settings(text, text, text, text, text) TO authenticated, service_role;

-- 7. Update Super Admin Tenant Create / Update RPCs with p_database_cost_amount
DROP FUNCTION IF EXISTS public.super_admin_create_tenant_with_admin(text, text, text, text, text, text, text, text, text, text, text, text, tenant_status, numeric, integer, date, jsonb, text, text, numeric);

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
  p_monthly_commission_fee_amount numeric DEFAULT 0.00,
  p_database_cost_amount numeric DEFAULT 0.00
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
    database_cost_amount, billing_cycle_day, next_due_date, enabled_modules, notes, is_default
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
    GREATEST(0, COALESCE(p_database_cost_amount, 0.00)),
    COALESCE(p_billing_cycle_day, 5),
    p_next_due_date,
    v_modules,
    NULLIF(btrim(COALESCE(p_notes, '')), ''),
    false
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.app_settings (tenant_id, rules, tiers)
  VALUES (
    v_tenant_id,
    '{"TYPE":"PERCENT","AFFILIATE_FIXED_PERCENTAGE":0.15,"MANAGER_BASE_PERCENTAGE":0.05,"SUPERVISOR_PERCENTAGE":0.025,"AMBASSADOR_PERCENTAGE":0.02,"EXECUTIVE_DIRECTOR_PERCENTAGE":0.01,"PLATFORM_COMMISSION_PERCENTAGE":0.03,"RELEASE_DAYS":7,"CYCLE_1_START":1,"CYCLE_1_END":15,"CYCLE_2_START":16,"CYCLE_2_END":31}'::jsonb,
    '[]'::jsonb
  );

  INSERT INTO public.site_customization (tenant_id, logo, banners, primary_color, secondary_color)
  VALUES (v_tenant_id, COALESCE(NULLIF(btrim(COALESCE(p_logo_url, '')), ''), ''), '[]'::jsonb, '#002b5c', '#004a99');

  v_auth_user_id := gen_random_uuid();

  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, confirmation_sent_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token, phone_change, phone_change_token,
    raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, is_sso_user, is_anonymous
  )
  VALUES (
    v_auth_user_id,
    '00000000-0000-0000-0000-000000000000'::uuid,
    'authenticated', 'authenticated', v_clean_email,
    extensions.crypt(p_admin_password, extensions.gen_salt('bf')),
    now(), now(),
    '', '', '', '',
    '', '', '', '',
    jsonb_build_object('provider', 'email', 'providers', ARRAY['email']),
    jsonb_build_object('name', btrim(p_admin_name), 'role', 'ADMIN', 'tenant_id', v_tenant_id::text),
    now(), now(), false, false
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(),
    v_auth_user_id,
    jsonb_build_object('sub', v_auth_user_id::text, 'email', v_clean_email, 'email_verified', true, 'phone_verified', false),
    'email',
    v_auth_user_id::text,
    now(), now(), now()
  );

  INSERT INTO public.users (id, auth_id, tenant_id, name, email, role, must_reset_password, joined_at)
  VALUES (v_auth_user_id::text, v_auth_user_id, v_tenant_id, btrim(p_admin_name), v_clean_email, 'ADMIN'::public.user_role, false, now())
  ON CONFLICT (id) DO UPDATE
    SET tenant_id = EXCLUDED.tenant_id,
        role = 'ADMIN'::public.user_role,
        name = EXCLUDED.name,
        email = EXCLUDED.email;

  RETURN jsonb_build_object(
    'tenant_id', v_tenant_id,
    'slug', v_clean_slug,
    'admin_user_id', v_auth_user_id,
    'admin_email', v_clean_email
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.super_admin_create_tenant_with_admin(text, text, text, text, text, text, text, text, text, text, text, text, tenant_status, numeric, integer, date, jsonb, text, text, numeric, numeric) TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.super_admin_update_tenant(uuid, text, text, text, text, text, text, text, text, text, tenant_status, numeric, integer, date, jsonb, text, text, numeric);

CREATE OR REPLACE FUNCTION public.super_admin_update_tenant(
  p_tenant_id uuid,
  p_name text DEFAULT NULL::text,
  p_slug text DEFAULT NULL::text,
  p_legal_name text DEFAULT NULL::text,
  p_cnpj text DEFAULT NULL::text,
  p_custom_domain text DEFAULT NULL::text,
  p_logo_url text DEFAULT NULL::text,
  p_owner_name text DEFAULT NULL::text,
  p_owner_email text DEFAULT NULL::text,
  p_owner_phone text DEFAULT NULL::text,
  p_status tenant_status DEFAULT NULL::tenant_status,
  p_platform_fee_percent numeric DEFAULT NULL::numeric,
  p_billing_cycle_day integer DEFAULT NULL::integer,
  p_next_due_date date DEFAULT NULL::date,
  p_enabled_modules jsonb DEFAULT NULL::jsonb,
  p_notes text DEFAULT NULL::text,
  p_billing_model text DEFAULT NULL::text,
  p_monthly_commission_fee_amount numeric DEFAULT NULL::numeric,
  p_database_cost_amount numeric DEFAULT NULL::numeric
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

  IF p_slug IS NOT NULL THEN
    v_clean_slug := lower(regexp_replace(btrim(p_slug), '[^a-z0-9-]+', '-', 'g'));
    v_clean_slug := trim(both '-' from v_clean_slug);
  END IF;

  IF p_custom_domain IS NOT NULL THEN
    v_clean_domain := NULLIF(lower(regexp_replace(btrim(p_custom_domain), '^https?://|^www\.|/.*$', '', 'gi')), '');
  END IF;

  IF p_billing_model IS NOT NULL THEN
    v_model := upper(btrim(p_billing_model));
    IF v_model NOT IN ('PERCENT_SALES', 'COMMISSION_RETENTION', 'HYBRID') THEN
      RAISE EXCEPTION 'Modelo de cobrança inválido: %.', v_model;
    END IF;
  END IF;

  UPDATE public.tenants
  SET name = COALESCE(NULLIF(btrim(COALESCE(p_name, '')), ''), name),
      slug = COALESCE(NULLIF(v_clean_slug, ''), slug),
      legal_name = p_legal_name,
      cnpj = p_cnpj,
      custom_domain = CASE WHEN p_custom_domain IS NULL THEN custom_domain ELSE v_clean_domain END,
      logo_url = CASE WHEN p_logo_url IS NULL THEN logo_url ELSE NULLIF(btrim(p_logo_url), '') END,
      owner_name = p_owner_name,
      owner_email = p_owner_email,
      owner_phone = p_owner_phone,
      status = COALESCE(p_status, status),
      platform_fee_percent = COALESCE(p_platform_fee_percent, platform_fee_percent),
      billing_model = COALESCE(v_model, billing_model),
      monthly_commission_fee_amount = GREATEST(0, COALESCE(p_monthly_commission_fee_amount, monthly_commission_fee_amount)),
      database_cost_amount = GREATEST(0, COALESCE(p_database_cost_amount, database_cost_amount)),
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

GRANT EXECUTE ON FUNCTION public.super_admin_update_tenant(uuid, text, text, text, text, text, text, text, text, text, tenant_status, numeric, integer, date, jsonb, text, text, numeric, numeric) TO authenticated, service_role;

-- 8. Update get_tenants_overview with 7-day CDC split (Pending <= 7d vs Available > 7d) + DB cost + open billings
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
  database_cost_amount numeric,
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
  platform_fee_pending numeric,
  platform_fee_available numeric,
  platform_retention_due numeric,
  platform_retention_pending numeric,
  platform_retention_available numeric,
  retained_partners_count bigint,
  total_platform_due numeric,
  next_billing_available_total numeric,
  open_billing_withdrawals_count bigint,
  open_billing_withdrawals_total numeric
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
    t.database_cost_amount,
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
    (CASE
      WHEN t.billing_model IN ('PERCENT_SALES', 'HYBRID')
        THEN ROUND(COALESCE(o_unbilled.gmv_pending_7d, 0) * t.platform_fee_percent / 100.0, 2)
      ELSE 0
    END)::numeric AS platform_fee_pending,
    (CASE
      WHEN t.billing_model IN ('PERCENT_SALES', 'HYBRID')
        THEN ROUND(COALESCE(o_unbilled.gmv_available_7d, 0) * t.platform_fee_percent / 100.0, 2)
      ELSE 0
    END)::numeric AS platform_fee_available,
    COALESCE(r_agg.retained_total, 0)::numeric AS platform_retention_due,
    (CASE
      WHEN t.billing_model IN ('COMMISSION_RETENTION', 'HYBRID')
        THEN COALESCE(r_unbilled.ret_pending_7d, 0)
      ELSE 0
    END)::numeric AS platform_retention_pending,
    (CASE
      WHEN t.billing_model IN ('COMMISSION_RETENTION', 'HYBRID')
        THEN COALESCE(r_unbilled.ret_available_7d, 0)
      ELSE 0
    END)::numeric AS platform_retention_available,
    COALESCE(r_agg.partners_cnt, 0)::bigint AS retained_partners_count,
    (
      (CASE
        WHEN t.billing_model IN ('PERCENT_SALES', 'HYBRID')
          THEN ROUND(COALESCE(o_agg.gmv, 0) * t.platform_fee_percent / 100.0, 2)
        ELSE 0
      END)
      + COALESCE(r_agg.retained_total, 0)
      + COALESCE(t.database_cost_amount, 0)
    )::numeric AS total_platform_due,
    (
      (CASE
        WHEN t.billing_model IN ('PERCENT_SALES', 'HYBRID')
          THEN ROUND(COALESCE(o_unbilled.gmv_available_7d, 0) * t.platform_fee_percent / 100.0, 2)
        ELSE 0
      END)
      + (CASE
        WHEN t.billing_model IN ('COMMISSION_RETENTION', 'HYBRID')
          THEN COALESCE(r_unbilled.ret_available_7d, 0)
        ELSE 0
      END)
      + COALESCE(t.database_cost_amount, 0)
    )::numeric AS next_billing_available_total,
    COALESCE(w_agg.open_cnt, 0)::bigint AS open_billing_withdrawals_count,
    COALESCE(w_agg.open_total, 0)::numeric AS open_billing_withdrawals_total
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
      o.tenant_id,
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at > NOW() - INTERVAL '7 days'), 0) AS gmv_pending_7d,
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at <= NOW() - INTERVAL '7 days'), 0) AS gmv_available_7d
    FROM public.orders o
    WHERE o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND o.platform_billing_id IS NULL
    GROUP BY o.tenant_id
  ) o_unbilled ON o_unbilled.tenant_id = t.id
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
  LEFT JOIN (
    SELECT
      r.tenant_id,
      COALESCE(SUM(r.retained_amount) FILTER (WHERE o.created_at > NOW() - INTERVAL '7 days'), 0) AS ret_pending_7d,
      COALESCE(SUM(r.retained_amount) FILTER (WHERE o.created_at <= NOW() - INTERVAL '7 days'), 0) AS ret_available_7d
    FROM public.platform_commission_retentions r
    JOIN public.orders o ON o.id = r.order_id
    WHERE r.status = 'ACTIVE'
      AND r.platform_billing_id IS NULL
      AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
    GROUP BY r.tenant_id
  ) r_unbilled ON r_unbilled.tenant_id = t.id
  LEFT JOIN (
    SELECT
      w.tenant_id,
      COUNT(*) AS open_cnt,
      COALESCE(SUM(w.amount), 0) AS open_total
    FROM public.withdrawal_requests w
    WHERE w.is_platform_billing = true
      AND w.status = 'PENDING'
    GROUP BY w.tenant_id
  ) w_agg ON w_agg.tenant_id = t.id
  ORDER BY t.is_default DESC, t.created_at DESC;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_tenants_overview(timestamptz, timestamptz) TO authenticated, service_role;

-- 9. Core Function: Generate Platform Billing & Insert into Tenant's Saques Parceiros (withdrawal_requests)
CREATE OR REPLACE FUNCTION public.generate_tenant_platform_billing(
  p_tenant_id uuid,
  p_force boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant record;
  v_cfg record;
  v_sa record;
  v_today_br date;
  v_due_date date;
  v_next_due date;
  v_next_month_first date;
  v_next_month_last_day integer;
  v_target_day integer;
  v_ref_month text;
  v_sales_gmv_avail numeric := 0;
  v_sales_orders_cnt integer := 0;
  v_sales_gmv_pend numeric := 0;
  v_sales_fee_avail numeric := 0;
  v_sales_fee_pend numeric := 0;
  v_ret_avail numeric := 0;
  v_ret_cnt integer := 0;
  v_db_cost numeric := 0;
  v_total numeric := 0;
  v_invoice_id uuid;
  v_withdrawal_id text;
  v_pix_key text;
  v_bank_name text;
  v_beneficiary text;
  v_agency text;
  v_account text;
  v_existing_invoice uuid;
  v_breakdown jsonb;
BEGIN
  -- If called via PostgREST by an authenticated user, require SUPER_ADMIN
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN pode gerar cobranças da plataforma.';
  END IF;

  v_today_br := (NOW() AT TIME ZONE 'America/Sao_Paulo')::date;

  SELECT * INTO v_tenant
    FROM public.tenants
   WHERE id = p_tenant_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente (tenant) não encontrado.';
  END IF;

  IF NOT p_force THEN
    IF v_tenant.status NOT IN ('ACTIVE', 'TRIAL') THEN
      RETURN jsonb_build_object('generated', false, 'reason', 'tenant_inactive');
    END IF;
    IF v_tenant.next_due_date IS NULL OR v_tenant.next_due_date > v_today_br THEN
      RETURN jsonb_build_object('generated', false, 'reason', 'not_due_yet');
    END IF;
  END IF;

  v_due_date := COALESCE(v_tenant.next_due_date, v_today_br);
  v_ref_month := to_char(v_due_date, 'YYYY-MM');

  -- Prevent duplicate active invoice for the exact same due_date
  SELECT id INTO v_existing_invoice
    FROM public.platform_billing_invoices
   WHERE tenant_id = v_tenant.id
     AND due_date = v_due_date
     AND status <> 'CANCELLED'
   LIMIT 1;

  IF v_existing_invoice IS NOT NULL THEN
    IF p_force THEN
      -- When forced on a date that already has an invoice, use today if different or raise clear notice
      IF v_due_date = v_today_br THEN
        RAISE EXCEPTION 'Já existe uma cobrança gerada para o vencimento % neste cliente.', to_char(v_due_date, 'DD/MM/YYYY');
      END IF;
    ELSE
      RETURN jsonb_build_object('generated', false, 'reason', 'already_billed_for_due_date', 'invoice_id', v_existing_invoice);
    END IF;
  END IF;

  -- 1) Available (> 7 days CDC) vs Pending (<= 7 days CDC) unbilled paid orders
  IF v_tenant.billing_model IN ('PERCENT_SALES', 'HYBRID') AND COALESCE(v_tenant.platform_fee_percent, 0) > 0 THEN
    SELECT
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at <= NOW() - INTERVAL '7 days'), 0),
      COUNT(*) FILTER (WHERE o.created_at <= NOW() - INTERVAL '7 days'),
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at > NOW() - INTERVAL '7 days'), 0)
    INTO v_sales_gmv_avail, v_sales_orders_cnt, v_sales_gmv_pend
    FROM public.orders o
    WHERE o.tenant_id = v_tenant.id
      AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND o.platform_billing_id IS NULL;

    v_sales_fee_avail := ROUND(v_sales_gmv_avail * v_tenant.platform_fee_percent / 100.0, 2);
    v_sales_fee_pend  := ROUND(v_sales_gmv_pend * v_tenant.platform_fee_percent / 100.0, 2);
  END IF;

  -- 2) Available (> 7 days CDC) unbilled active first-commission retentions
  IF v_tenant.billing_model IN ('COMMISSION_RETENTION', 'HYBRID') THEN
    SELECT
      COALESCE(SUM(r.retained_amount), 0),
      COUNT(*)
    INTO v_ret_avail, v_ret_cnt
    FROM public.platform_commission_retentions r
    JOIN public.orders o ON o.id = r.order_id
    WHERE r.tenant_id = v_tenant.id
      AND r.status = 'ACTIVE'
      AND r.platform_billing_id IS NULL
      AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND o.created_at <= NOW() - INTERVAL '7 days';
  END IF;

  -- 3) Fixed monthly Database Cost
  v_db_cost := GREATEST(0, COALESCE(v_tenant.database_cost_amount, 0));

  v_total := ROUND((v_sales_fee_avail + v_ret_avail + v_db_cost)::numeric, 2);

  -- Compute next due date (+1 month respecting billing_cycle_day)
  v_next_month_first := (date_trunc('month', v_due_date) + INTERVAL '1 month')::date;
  v_next_month_last_day := EXTRACT(DAY FROM (v_next_month_first + INTERVAL '1 month' - INTERVAL '1 day'))::integer;
  v_target_day := LEAST(GREATEST(1, COALESCE(v_tenant.billing_cycle_day, EXTRACT(DAY FROM v_due_date)::integer)), v_next_month_last_day);
  v_next_due := make_date(EXTRACT(YEAR FROM v_next_month_first)::integer, EXTRACT(MONTH FROM v_next_month_first)::integer, v_target_day);

  IF v_total <= 0 THEN
    IF p_force THEN
      RAISE EXCEPTION 'Não há valor disponível (> 7 dias) nem custo de banco de dados para gerar cobrança neste cliente (Pendente ≤ 7 dias: R$ %).', to_char(v_sales_fee_pend, 'FM999G999D00');
    END IF;
    UPDATE public.tenants SET next_due_date = v_next_due, updated_at = NOW() WHERE id = v_tenant.id;
    RETURN jsonb_build_object(
      'generated', false,
      'reason', 'zero_available_amount',
      'sales_fee_pending_snapshot', v_sales_fee_pend,
      'next_due_date', v_next_due
    );
  END IF;

  -- Resolve Platform PIX & Bank (Master Override -> Super Admin bank_account -> fallback)
  SELECT * INTO v_cfg FROM public.platform_billing_settings WHERE id = 'default' LIMIT 1;

  SELECT id, name, email, bank_account
    INTO v_sa
    FROM public.users
   WHERE role = 'SUPER_ADMIN'
     AND deleted_at IS NULL
   ORDER BY created_at ASC
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nenhum usuário SUPER_ADMIN encontrado para vincular a cobrança da plataforma.';
  END IF;

  v_beneficiary := COALESCE(NULLIF(btrim(COALESCE(v_cfg.beneficiary_name, '')), ''), v_sa.name, 'Plataforma SB2B');
  v_pix_key := COALESCE(
    NULLIF(btrim(COALESCE(v_cfg.pix_key, '')), ''),
    NULLIF(btrim(COALESCE(v_sa.bank_account->>'pixKey', '')), ''),
    'Configurar PIX no Painel Master'
  );
  v_bank_name := COALESCE(
    NULLIF(btrim(COALESCE(v_cfg.bank_name, '')), ''),
    NULLIF(btrim(COALESCE(v_sa.bank_account->>'bankName', '')), ''),
    'Plataforma SB2B'
  );
  v_agency := COALESCE(
    NULLIF(btrim(COALESCE(v_cfg.agency, '')), ''),
    NULLIF(btrim(COALESCE(v_sa.bank_account->>'agency', '')), ''),
    ''
  );
  v_account := COALESCE(
    NULLIF(btrim(COALESCE(v_cfg.account, '')), ''),
    NULLIF(btrim(COALESCE(v_sa.bank_account->>'account', '')), ''),
    ''
  );

  v_invoice_id := gen_random_uuid();
  v_withdrawal_id := 'wth_plat_' || replace(v_invoice_id::text, '-', '');

  v_breakdown := jsonb_build_object(
    'referenceMonth', v_ref_month,
    'dueDate', v_due_date,
    'salesFeeAvailable', v_sales_fee_avail,
    'salesFeePendingSnapshot', v_sales_fee_pend,
    'retentionFeeAvailable', v_ret_avail,
    'databaseCost', v_db_cost,
    'ordersCount', v_sales_orders_cnt,
    'retentionsCount', v_ret_cnt,
    'beneficiaryName', v_beneficiary,
    'agency', v_agency,
    'account', v_account
  );

  -- Create Invoice first (without withdrawal_request_id yet to avoid FK cycle)
  INSERT INTO public.platform_billing_invoices (
    id, tenant_id, reference_month, due_date,
    sales_fee_available, sales_fee_pending_snapshot, retention_fee_available,
    database_cost_amount, total_amount, orders_count, retentions_count,
    status, pix_key, bank_name, beneficiary_name
  )
  VALUES (
    v_invoice_id, v_tenant.id, v_ref_month, v_due_date,
    v_sales_fee_avail, v_sales_fee_pend, v_ret_avail,
    v_db_cost, v_total, v_sales_orders_cnt, v_ret_cnt,
    'PENDING', v_pix_key, v_bank_name, v_beneficiary
  );

  -- Create Withdrawal Request inside the client tenant's Saques Parceiros
  INSERT INTO public.withdrawal_requests (
    id, tenant_id, user_id, amount, status, pix_key, bank_name,
    declaration_commissions, declaration_taxes, declaration_no_employment,
    is_platform_billing, platform_billing_id, billing_due_date, billing_breakdown,
    created_at, updated_at
  )
  VALUES (
    v_withdrawal_id, v_tenant.id, v_sa.id, v_total, 'PENDING', v_pix_key, v_bank_name,
    true, true, true,
    true, v_invoice_id, v_due_date, v_breakdown,
    NOW(), NOW()
  );

  UPDATE public.platform_billing_invoices
     SET withdrawal_request_id = v_withdrawal_id
   WHERE id = v_invoice_id;

  -- Stamp billed orders (> 7 days) so they are never double-billed
  IF v_tenant.billing_model IN ('PERCENT_SALES', 'HYBRID') AND COALESCE(v_tenant.platform_fee_percent, 0) > 0 THEN
    UPDATE public.orders
       SET platform_billing_id = v_invoice_id
     WHERE tenant_id = v_tenant.id
       AND status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
       AND platform_billing_id IS NULL
       AND created_at <= NOW() - INTERVAL '7 days';
  END IF;

  -- Stamp billed active retentions (> 7 days)
  IF v_tenant.billing_model IN ('COMMISSION_RETENTION', 'HYBRID') THEN
    UPDATE public.platform_commission_retentions r
       SET platform_billing_id = v_invoice_id
      FROM public.orders o
     WHERE r.order_id = o.id
       AND r.tenant_id = v_tenant.id
       AND r.status = 'ACTIVE'
       AND r.platform_billing_id IS NULL
       AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
       AND o.created_at <= NOW() - INTERVAL '7 days';
  END IF;

  -- Advance tenant's next_due_date by +1 month
  UPDATE public.tenants
     SET next_due_date = v_next_due,
         updated_at = NOW()
   WHERE id = v_tenant.id;

  RETURN jsonb_build_object(
    'generated', true,
    'invoice_id', v_invoice_id,
    'withdrawal_id', v_withdrawal_id,
    'due_date', v_due_date,
    'next_due_date', v_next_due,
    'sales_fee_available', v_sales_fee_avail,
    'sales_fee_pending_snapshot', v_sales_fee_pend,
    'retention_fee_available', v_ret_avail,
    'database_cost_amount', v_db_cost,
    'total_amount', v_total,
    'orders_count', v_sales_orders_cnt,
    'retentions_count', v_ret_cnt
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_tenant_platform_billing(uuid, boolean) TO authenticated, service_role;

-- 10. Daily Cron Runner: processes all due tenants automatically
CREATE OR REPLACE FUNCTION public.process_due_tenant_platform_billings()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_br date := (NOW() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_tenant record;
  v_res jsonb;
  v_processed integer := 0;
  v_generated integer := 0;
BEGIN
  FOR v_tenant IN
    SELECT id
      FROM public.tenants
     WHERE status IN ('ACTIVE', 'TRIAL')
       AND next_due_date IS NOT NULL
       AND next_due_date <= v_today_br
  LOOP
    v_processed := v_processed + 1;
    BEGIN
      v_res := public.generate_tenant_platform_billing(v_tenant.id, false);
      IF COALESCE((v_res->>'generated')::boolean, false) THEN
        v_generated := v_generated + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING '[PlatformBillingCron] Falha ao processar tenant %: %', v_tenant.id, SQLERRM;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'date', v_today_br,
    'processed', v_processed,
    'generated', v_generated
  );
END;
$$;

-- Schedule daily cron job at 09:00 UTC (06:00 America/Sao_Paulo)
DO $$
DECLARE
  v_jobid bigint;
BEGIN
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'gerar-cobrancas-plataforma-diario' LIMIT 1;
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;
  PERFORM cron.schedule(
    'gerar-cobrancas-plataforma-diario',
    '0 9 * * *',
    'SELECT public.process_due_tenant_platform_billings();'
  );
END $$;

-- 11. RPC for Admin "Saque Plataforma" tab: full breakdown of what the client pays to the platform
CREATE OR REPLACE FUNCTION public.get_tenant_platform_billing_summary(
  p_tenant_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_tenant uuid;
  v_tenant record;
  v_cfg record;
  v_sa record;
  v_sales_gmv_pend numeric := 0;
  v_sales_gmv_avail numeric := 0;
  v_sales_fee_pend numeric := 0;
  v_sales_fee_avail numeric := 0;
  v_ret_pend numeric := 0;
  v_ret_avail numeric := 0;
  v_db_cost numeric := 0;
  v_open_total numeric := 0;
  v_open_count integer := 0;
  v_paid_total numeric := 0;
  v_orders_json jsonb := '[]'::jsonb;
  v_invoices_json jsonb := '[]'::jsonb;
  v_pix_key text;
  v_bank_name text;
  v_beneficiary text;
  v_agency text;
  v_account text;
BEGIN
  IF NOT (public.is_super_admin() OR public.current_user_role() = 'ADMIN'::public.user_role) THEN
    RAISE EXCEPTION 'Acesso negado: apenas Administrador ou Super Admin.';
  END IF;

  IF public.is_super_admin() THEN
    v_target_tenant := COALESCE(p_tenant_id, public.current_tenant_id());
  ELSE
    v_target_tenant := public.auth_user_tenant_id();
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_target_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Empresa (tenant) não encontrada.';
  END IF;

  -- Sales % fee (unbilled paid orders split by 7-day CDC rule)
  IF v_tenant.billing_model IN ('PERCENT_SALES', 'HYBRID') AND COALESCE(v_tenant.platform_fee_percent, 0) > 0 THEN
    SELECT
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at > NOW() - INTERVAL '7 days'), 0),
      COALESCE(SUM(o.total) FILTER (WHERE o.created_at <= NOW() - INTERVAL '7 days'), 0)
    INTO v_sales_gmv_pend, v_sales_gmv_avail
    FROM public.orders o
    WHERE o.tenant_id = v_tenant.id
      AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
      AND o.platform_billing_id IS NULL;

    v_sales_fee_pend  := ROUND(v_sales_gmv_pend * v_tenant.platform_fee_percent / 100.0, 2);
    v_sales_fee_avail := ROUND(v_sales_gmv_avail * v_tenant.platform_fee_percent / 100.0, 2);
  END IF;

  -- First-commissions monthly retention (unbilled active retentions split by 7-day CDC rule)
  IF v_tenant.billing_model IN ('COMMISSION_RETENTION', 'HYBRID') THEN
    SELECT
      COALESCE(SUM(r.retained_amount) FILTER (WHERE o.created_at > NOW() - INTERVAL '7 days'), 0),
      COALESCE(SUM(r.retained_amount) FILTER (WHERE o.created_at <= NOW() - INTERVAL '7 days'), 0)
    INTO v_ret_pend, v_ret_avail
    FROM public.platform_commission_retentions r
    JOIN public.orders o ON o.id = r.order_id
    WHERE r.tenant_id = v_tenant.id
      AND r.status = 'ACTIVE'
      AND r.platform_billing_id IS NULL
      AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED');
  END IF;

  v_db_cost := GREATEST(0, COALESCE(v_tenant.database_cost_amount, 0));

  -- Open & paid platform billing withdrawals
  SELECT
    COALESCE(SUM(w.amount) FILTER (WHERE w.status = 'PENDING'), 0),
    COUNT(*) FILTER (WHERE w.status = 'PENDING'),
    COALESCE(SUM(w.amount) FILTER (WHERE w.status = 'APPROVED'), 0)
  INTO v_open_total, v_open_count, v_paid_total
  FROM public.withdrawal_requests w
  WHERE w.tenant_id = v_tenant.id
    AND w.is_platform_billing = true;

  -- Resolve Platform PIX/Bank
  SELECT * INTO v_cfg FROM public.platform_billing_settings WHERE id = 'default' LIMIT 1;
  SELECT id, name, bank_account INTO v_sa
    FROM public.users
   WHERE role = 'SUPER_ADMIN' AND deleted_at IS NULL
   ORDER BY created_at ASC LIMIT 1;

  v_beneficiary := COALESCE(NULLIF(btrim(COALESCE(v_cfg.beneficiary_name, '')), ''), v_sa.name, 'Plataforma SB2B');
  v_pix_key := COALESCE(
    NULLIF(btrim(COALESCE(v_cfg.pix_key, '')), ''),
    NULLIF(btrim(COALESCE(v_sa.bank_account->>'pixKey', '')), ''),
    'Configurar PIX no Painel Master'
  );
  v_bank_name := COALESCE(
    NULLIF(btrim(COALESCE(v_cfg.bank_name, '')), ''),
    NULLIF(btrim(COALESCE(v_sa.bank_account->>'bankName', '')), ''),
    'Plataforma SB2B'
  );
  v_agency := COALESCE(NULLIF(btrim(COALESCE(v_cfg.agency, '')), ''), NULLIF(btrim(COALESCE(v_sa.bank_account->>'agency', '')), ''), '');
  v_account := COALESCE(NULLIF(btrim(COALESCE(v_cfg.account, '')), ''), NULLIF(btrim(COALESCE(v_sa.bank_account->>'account', '')), ''), '');

  -- Recent paid orders breakdown (last 20)
  SELECT COALESCE(jsonb_agg(row_to_json(sub)), '[]'::jsonb)
  INTO v_orders_json
  FROM (
    SELECT
      o.id AS "orderId",
      o.created_at AS "createdAt",
      COALESCE(o.customer_name, 'Cliente') AS "customerName",
      o.total AS "orderTotal",
      (CASE
        WHEN v_tenant.billing_model IN ('PERCENT_SALES', 'HYBRID')
          THEN ROUND(o.total * v_tenant.platform_fee_percent / 100.0, 2)
        ELSE 0
      END) AS "salesFeeAmount",
      COALESCE((
        SELECT SUM(r.retained_amount)
        FROM public.platform_commission_retentions r
        WHERE r.order_id = o.id AND r.status = 'ACTIVE'
      ), 0) AS "retentionAmount",
      (o.created_at <= NOW() - INTERVAL '7 days') AS "isAvailable7d",
      (o.platform_billing_id IS NOT NULL) AS "isBilled"
    FROM public.orders o
    WHERE o.tenant_id = v_tenant.id
      AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
    ORDER BY o.created_at DESC
    LIMIT 20
  ) sub;

  -- Platform billing invoices / withdrawals history
  SELECT COALESCE(jsonb_agg(row_to_json(inv)), '[]'::jsonb)
  INTO v_invoices_json
  FROM (
    SELECT
      i.id,
      i.withdrawal_request_id AS "withdrawalRequestId",
      i.reference_month AS "referenceMonth",
      i.due_date AS "dueDate",
      i.sales_fee_available AS "salesFeeAvailable",
      i.sales_fee_pending_snapshot AS "salesFeePendingSnapshot",
      i.retention_fee_available AS "retentionFeeAvailable",
      i.database_cost_amount AS "databaseCostAmount",
      i.total_amount AS "totalAmount",
      i.status,
      i.pix_key AS "pixKey",
      i.bank_name AS "bankName",
      i.created_at AS "createdAt",
      i.paid_at AS "paidAt"
    FROM public.platform_billing_invoices i
    WHERE i.tenant_id = v_tenant.id
    ORDER BY i.created_at DESC
    LIMIT 25
  ) inv;

  RETURN jsonb_build_object(
    'tenantId', v_tenant.id,
    'tenantName', v_tenant.name,
    'billingModel', v_tenant.billing_model,
    'platformFeePercent', COALESCE(v_tenant.platform_fee_percent, 0),
    'monthlyCommissionFeeAmount', COALESCE(v_tenant.monthly_commission_fee_amount, 0),
    'databaseCostAmount', v_db_cost,
    'billingCycleDay', COALESCE(v_tenant.billing_cycle_day, 5),
    'nextDueDate', v_tenant.next_due_date,
    'salesFeePending', v_sales_fee_pend,
    'salesFeeAvailable', v_sales_fee_avail,
    'retentionFeePending', v_ret_pend,
    'retentionFeeAvailable', v_ret_avail,
    'totalPending7d', ROUND((v_sales_fee_pend + v_ret_pend)::numeric, 2),
    'totalAvailableToPay', ROUND((v_sales_fee_avail + v_ret_avail + v_db_cost)::numeric, 2),
    'totalOpenToPay', v_open_total,
    'openCount', v_open_count,
    'totalPaidToPlatform', v_paid_total,
    'beneficiaryName', v_beneficiary,
    'pixKey', v_pix_key,
    'bankName', v_bank_name,
    'agency', v_agency,
    'account', v_account,
    'ordersBreakdown', v_orders_json,
    'invoices', v_invoices_json
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tenant_platform_billing_summary(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
