-- ============================================================================
-- SB2B Multi-Tenant Architecture Migration v1 (Fase 1)
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

-- SECTION 1: ENUM UPDATES (must run outside explicit transaction)
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';

DO $$ BEGIN
  CREATE TYPE public.tenant_status AS ENUM ('ACTIVE', 'TRIAL', 'SUSPENDED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- SECTION 2: TENANTS TABLE & DEFAULT TENANT SEED
CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  legal_name text,
  cnpj text,
  slug text NOT NULL,
  custom_domain text,
  logo_url text,
  owner_name text,
  owner_email text,
  owner_phone text,
  status public.tenant_status NOT NULL DEFAULT 'ACTIVE',
  platform_fee_percent numeric(5,2) NOT NULL DEFAULT 0.00 CHECK (platform_fee_percent >= 0 AND platform_fee_percent <= 100),
  billing_cycle_day integer NOT NULL DEFAULT 5 CHECK (billing_cycle_day >= 1 AND billing_cycle_day <= 28),
  trial_ends_at timestamptz,
  next_due_date date,
  notes text,
  enabled_modules jsonb NOT NULL DEFAULT '{"affiliates":true,"bling":true,"whatsapp":true,"mercadopago":true,"superfrete":true,"campaigns":true,"contracts":true}'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS tenants_slug_lower_idx ON public.tenants (lower(slug));
CREATE UNIQUE INDEX IF NOT EXISTS tenants_custom_domain_lower_idx ON public.tenants (lower(custom_domain)) WHERE custom_domain IS NOT NULL AND btrim(custom_domain) <> '';
CREATE UNIQUE INDEX IF NOT EXISTS tenants_single_default_idx ON public.tenants (is_default) WHERE is_default = true;

-- Trigger to keep updated_at fresh on tenants
CREATE OR REPLACE FUNCTION public.trg_tenants_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.slug IS NOT NULL THEN
    NEW.slug := lower(btrim(NEW.slug));
  END IF;
  IF NEW.custom_domain IS NOT NULL THEN
    NEW.custom_domain := NULLIF(lower(regexp_replace(btrim(NEW.custom_domain), '^https?://|^www\.|/.*$', '', 'gi')), '');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenants_updated_at ON public.tenants;
CREATE TRIGGER trg_tenants_updated_at
  BEFORE INSERT OR UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.trg_tenants_updated_at();

-- Seed default tenant (slug = 'principal')
INSERT INTO public.tenants (name, legal_name, slug, status, platform_fee_percent, is_default, owner_name, owner_email)
VALUES ('Empresa Padrão', 'Empresa Padrão', 'principal', 'ACTIVE', 0.00, true, 'Administrador', 'rmenechini@gmail.com')
ON CONFLICT ((lower(slug))) DO NOTHING;

-- Promote rmenechini@gmail.com to SUPER_ADMIN
UPDATE public.users
SET role = 'SUPER_ADMIN'::public.user_role, updated_at = now()
WHERE lower(email) = 'rmenechini@gmail.com';

UPDATE auth.users
SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || '{"role":"SUPER_ADMIN"}'::jsonb,
    updated_at = now()
WHERE lower(email) = 'rmenechini@gmail.com';

-- SECTION 3: ADD tenant_id TO ALL 31 TABLES + INDEXES + TENANT-SCOPED CONSTRAINTS
DO $$
DECLARE
  v_default_tenant uuid;
  v_tbl text;
  v_tables text[] := ARRAY[
    'affiliate_requests',
    'app_settings',
    'bling_config',
    'bling_order_queue',
    'campaigns',
    'cart_items',
    'categories',
    'commission_tiers',
    'commissions',
    'contract_acceptances',
    'contracts',
    'coupons',
    'home_comercial_versions',
    'invitation_links',
    'logistics_config',
    'notification_rules',
    'order_items',
    'orders',
    'payment_config',
    'payment_queue',
    'performance_tracking',
    'products',
    'site_customization',
    'site_events',
    'stock_movements',
    'testimonials',
    'user_cards',
    'users',
    'whatsapp_config',
    'whatsapp_notification_log',
    'withdrawal_requests'
  ];
BEGIN
  SELECT id INTO v_default_tenant FROM public.tenants WHERE is_default = true LIMIT 1;
  IF v_default_tenant IS NULL THEN
    RAISE EXCEPTION 'Default tenant not found';
  END IF;

  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE', v_tbl);
    EXECUTE format('UPDATE public.%I SET tenant_id = $1 WHERE tenant_id IS NULL', v_tbl) USING v_default_tenant;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN tenant_id SET NOT NULL', v_tbl);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (tenant_id)', 'idx_' || v_tbl || '_tenant_id', v_tbl);
  END LOOP;
END $$;

-- Scope UNIQUE constraints by tenant_id so tenants never collide
ALTER TABLE public.coupons DROP CONSTRAINT IF EXISTS coupons_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS coupons_tenant_code_key ON public.coupons (tenant_id, lower(code));

ALTER TABLE public.invitation_links DROP CONSTRAINT IF EXISTS invitation_links_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS invitation_links_tenant_code_key ON public.invitation_links (tenant_id, code);

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_affiliate_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS users_tenant_affiliate_code_key ON public.users (tenant_id, affiliate_code) WHERE affiliate_code IS NOT NULL;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_cpf_key;
DROP INDEX IF EXISTS public.users_cpf_active_key;
CREATE UNIQUE INDEX IF NOT EXISTS users_tenant_cpf_active_key ON public.users (tenant_id, cpf) WHERE deleted_at IS NULL AND cpf IS NOT NULL;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_email_key;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_tenant_email_key;
ALTER TABLE public.users ADD CONSTRAINT users_tenant_email_key UNIQUE (tenant_id, email);

DROP INDEX IF EXISTS public.contracts_version_null_role_idx;
DROP INDEX IF EXISTS public.contracts_version_role_idx;
CREATE UNIQUE INDEX IF NOT EXISTS contracts_tenant_version_null_role_idx ON public.contracts (tenant_id, version) WHERE target_role IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS contracts_tenant_version_role_idx ON public.contracts (tenant_id, version, target_role) WHERE target_role IS NOT NULL;

-- Ensure singleton config tables have at most 1 row per tenant
CREATE UNIQUE INDEX IF NOT EXISTS app_settings_tenant_uq ON public.app_settings (tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS bling_config_tenant_uq ON public.bling_config (tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS logistics_config_tenant_uq ON public.logistics_config (tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS payment_config_tenant_uq ON public.payment_config (tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS site_customization_tenant_uq ON public.site_customization (tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_config_tenant_uq ON public.whatsapp_config (tenant_id);

-- Seed initial site_customization and app_settings for default tenant
DO $$
DECLARE v_def uuid;
BEGIN
  SELECT id INTO v_def FROM public.tenants WHERE is_default = true LIMIT 1;
  INSERT INTO public.site_customization (tenant_id, logo, banners, primary_color, secondary_color)
  VALUES (v_def, '', '[]'::jsonb, '#002b5c', '#004a99')
  ON CONFLICT (tenant_id) DO NOTHING;

  INSERT INTO public.app_settings (id, tenant_id, rules, global_payment_days)
  VALUES (v_def::text, v_def, '{}'::jsonb, 15)
  ON CONFLICT (tenant_id) DO NOTHING;
END $$;

-- SECTION 4: SECURITY & TENANT CONTEXT HELPERS
CREATE OR REPLACE FUNCTION public.default_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.tenants WHERE is_default = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.request_tenant_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_headers jsonb;
  v_raw text;
BEGIN
  v_headers := NULLIF(current_setting('request.headers', true), '')::jsonb;
  IF v_headers IS NULL THEN
    RETURN NULL;
  END IF;
  v_raw := NULLIF(btrim(v_headers->>'x-tenant-id'), '');
  IF v_raw IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN v_raw::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.auth_user_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id
  FROM public.users
  WHERE auth_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.users
  WHERE auth_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT role = 'SUPER_ADMIN'::public.user_role FROM public.users WHERE auth_id = auth.uid() LIMIT 1),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT role IN ('ADMIN'::public.user_role, 'SUPER_ADMIN'::public.user_role) FROM public.users WHERE auth_id = auth.uid() LIMIT 1),
    false
  );
$$;

-- Active tenant for the current request:
-- * Regular authenticated users: ALWAYS locked to their own auth_user_tenant_id() (immune to header spoofing!)
-- * SUPER_ADMIN: respects x-tenant-id header if provided, else own tenant_id, else default_tenant_id()
-- * Anonymous visitors: respects x-tenant-id header if valid tenant, else default_tenant_id()
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_user_tenant uuid;
  v_req_tenant uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    SELECT role, tenant_id INTO v_role, v_user_tenant
    FROM public.users
    WHERE auth_id = auth.uid()
    LIMIT 1;

    IF v_role = 'SUPER_ADMIN'::public.user_role THEN
      v_req_tenant := public.request_tenant_id();
      RETURN COALESCE(v_req_tenant, v_user_tenant, public.default_tenant_id());
    END IF;

    IF v_user_tenant IS NOT NULL THEN
      RETURN v_user_tenant;
    END IF;
  END IF;

  v_req_tenant := public.request_tenant_id();
  RETURN COALESCE(v_req_tenant, public.default_tenant_id());
END;
$$;

-- Public-safe tenant resolver (hybrid: ?tenant=slug -> custom_domain -> subdomain -> default)
CREATE OR REPLACE FUNCTION public.resolve_tenant_public(
  p_host text DEFAULT NULL,
  p_slug text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  name text,
  legal_name text,
  slug text,
  custom_domain text,
  logo_url text,
  status public.tenant_status,
  enabled_modules jsonb,
  is_default boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_host text;
  v_clean_slug text;
  v_subdomain text;
  v_dot_count integer;
BEGIN
  v_clean_slug := NULLIF(lower(btrim(COALESCE(p_slug, ''))), '');
  v_clean_host := NULLIF(lower(regexp_replace(btrim(COALESCE(p_host, '')), ':\d+$', '')), '');
  v_clean_host := NULLIF(regexp_replace(COALESCE(v_clean_host, ''), '^www\.', ''), '');

  -- 1. Explicit slug (?tenant=slug)
  IF v_clean_slug IS NOT NULL THEN
    RETURN QUERY
    SELECT t.id, t.name, t.legal_name, t.slug, t.custom_domain, t.logo_url, t.status, t.enabled_modules, t.is_default
    FROM public.tenants t
    WHERE lower(t.slug) = v_clean_slug
    LIMIT 1;
    IF FOUND THEN RETURN; END IF;
  END IF;

  -- 2. Custom domain exact match
  IF v_clean_host IS NOT NULL AND v_clean_host NOT IN ('localhost', '127.0.0.1') THEN
    RETURN QUERY
    SELECT t.id, t.name, t.legal_name, t.slug, t.custom_domain, t.logo_url, t.status, t.enabled_modules, t.is_default
    FROM public.tenants t
    WHERE lower(t.custom_domain) = v_clean_host
    LIMIT 1;
    IF FOUND THEN RETURN; END IF;

    -- 3. Subdomain match (e.g. empresa-a.sb2b.com.br)
    v_dot_count := length(v_clean_host) - length(replace(v_clean_host, '.', ''));
    IF v_dot_count >= 2 THEN
      v_subdomain := split_part(v_clean_host, '.', 1);
      IF v_subdomain NOT IN ('www', 'app', 'api', 'admin') THEN
        RETURN QUERY
        SELECT t.id, t.name, t.legal_name, t.slug, t.custom_domain, t.logo_url, t.status, t.enabled_modules, t.is_default
        FROM public.tenants t
        WHERE lower(t.slug) = v_subdomain
        LIMIT 1;
        IF FOUND THEN RETURN; END IF;
      END IF;
    END IF;
  END IF;

  -- 4. Default tenant fallback
  RETURN QUERY
  SELECT t.id, t.name, t.legal_name, t.slug, t.custom_domain, t.logo_url, t.status, t.enabled_modules, t.is_default
  FROM public.tenants t
  WHERE t.is_default = true
  LIMIT 1;
END;
$$;

-- SECTION 5: AUTO-SET tenant_id BEFORE INSERT TRIGGER ON ALL 31 TABLES
CREATE OR REPLACE FUNCTION public.trg_fn_ensure_tenant_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_parent_tenant uuid;
  v_row jsonb;
BEGIN
  IF NEW.tenant_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  v_row := to_jsonb(NEW);

  -- Inherit from parent order if order_id exists
  IF v_row ? 'order_id' AND NULLIF(v_row->>'order_id', '') IS NOT NULL THEN
    SELECT o.tenant_id INTO v_parent_tenant FROM public.orders o WHERE o.id = v_row->>'order_id' LIMIT 1;
    IF v_parent_tenant IS NOT NULL THEN
      NEW.tenant_id := v_parent_tenant;
      RETURN NEW;
    END IF;
  END IF;

  -- Inherit from parent user if user_id or customer_id exists
  IF v_row ? 'user_id' AND NULLIF(v_row->>'user_id', '') IS NOT NULL THEN
    SELECT u.tenant_id INTO v_parent_tenant FROM public.users u WHERE u.id = v_row->>'user_id' LIMIT 1;
    IF v_parent_tenant IS NOT NULL THEN
      NEW.tenant_id := v_parent_tenant;
      RETURN NEW;
    END IF;
  END IF;

  IF v_row ? 'customer_id' AND NULLIF(v_row->>'customer_id', '') IS NOT NULL THEN
    SELECT u.tenant_id INTO v_parent_tenant FROM public.users u WHERE u.id = v_row->>'customer_id' LIMIT 1;
    IF v_parent_tenant IS NOT NULL THEN
      NEW.tenant_id := v_parent_tenant;
      RETURN NEW;
    END IF;
  END IF;

  NEW.tenant_id := public.current_tenant_id();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  v_tbl text;
  v_tables text[] := ARRAY[
    'affiliate_requests', 'app_settings', 'bling_config', 'bling_order_queue',
    'campaigns', 'cart_items', 'categories', 'commission_tiers', 'commissions',
    'contract_acceptances', 'contracts', 'coupons', 'home_comercial_versions',
    'invitation_links', 'logistics_config', 'notification_rules', 'order_items',
    'orders', 'payment_config', 'payment_queue', 'performance_tracking',
    'products', 'site_customization', 'site_events', 'stock_movements',
    'testimonials', 'user_cards', 'users', 'whatsapp_config',
    'whatsapp_notification_log', 'withdrawal_requests'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_ensure_tenant_id ON public.%I', v_tbl);
    EXECUTE format('CREATE TRIGGER trg_ensure_tenant_id BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.trg_fn_ensure_tenant_id()', v_tbl);
  END LOOP;
END $$;

-- SECTION 6: UPDATE EXISTING FUNCTIONS TO BE TENANT-AWARE
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid;
BEGIN
  BEGIN
    v_tenant_id := NULLIF(NEW.raw_user_meta_data->>'tenant_id', '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    v_tenant_id := NULL;
  END;

  IF v_tenant_id IS NULL THEN
    v_tenant_id := public.default_tenant_id();
  END IF;

  INSERT INTO public.users (
    id,
    auth_id,
    tenant_id,
    email,
    name,
    role,
    must_reset_password,
    joined_at
  )
  VALUES (
    'u_auth_' || substring(NEW.id::text, 1, 12),
    NEW.id,
    v_tenant_id,
    lower(NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'CUSTOMER'::public.user_role),
    false,
    NOW()
  )
  ON CONFLICT (tenant_id, email) DO UPDATE
    SET auth_id = EXCLUDED.auth_id,
        name = COALESCE(public.users.name, EXCLUDED.name)
  WHERE public.users.auth_id IS NULL;

  RETURN NEW;
END;
$$;

DROP FUNCTION IF EXISTS public.get_all_users_for_admin();
CREATE OR REPLACE FUNCTION public.get_all_users_for_admin(p_tenant_id uuid DEFAULT NULL)
RETURNS SETOF public.users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_tenant uuid;
BEGIN
  IF NOT (public.is_super_admin() OR public.current_user_role() IN ('ADMIN'::public.user_role, 'MANAGER'::public.user_role)) THEN
    RETURN;
  END IF;

  IF public.is_super_admin() THEN
    v_target_tenant := COALESCE(p_tenant_id, public.current_tenant_id());
  ELSE
    v_target_tenant := public.auth_user_tenant_id();
  END IF;

  RETURN QUERY SELECT * FROM public.users WHERE tenant_id = v_target_tenant;
END;
$$;

DROP FUNCTION IF EXISTS public.get_all_withdrawals();
CREATE OR REPLACE FUNCTION public.get_all_withdrawals(p_tenant_id uuid DEFAULT NULL)
RETURNS SETOF public.withdrawal_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_tenant uuid;
BEGIN
  IF NOT (public.is_super_admin() OR public.current_user_role() = 'ADMIN'::public.user_role) THEN
    RETURN;
  END IF;

  IF public.is_super_admin() THEN
    v_target_tenant := COALESCE(p_tenant_id, public.current_tenant_id());
  ELSE
    v_target_tenant := public.auth_user_tenant_id();
  END IF;

  RETURN QUERY SELECT * FROM public.withdrawal_requests WHERE tenant_id = v_target_tenant ORDER BY created_at DESC;
END;
$$;

DROP FUNCTION IF EXISTS public.get_logistics_config_safely();
CREATE OR REPLACE FUNCTION public.get_logistics_config_safely(p_tenant_id uuid DEFAULT NULL)
RETURNS SETOF public.logistics_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_tenant uuid;
BEGIN
  v_target_tenant := CASE
    WHEN public.is_super_admin() THEN COALESCE(p_tenant_id, public.current_tenant_id())
    WHEN auth.uid() IS NOT NULL THEN public.auth_user_tenant_id()
    ELSE COALESCE(p_tenant_id, public.current_tenant_id())
  END;

  RETURN QUERY SELECT * FROM public.logistics_config WHERE tenant_id = v_target_tenant LIMIT 1;
END;
$$;

DROP FUNCTION IF EXISTS public.update_logistics_config(jsonb);
CREATE OR REPLACE FUNCTION public.update_logistics_config(new_config jsonb, p_tenant_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_tenant uuid;
BEGIN
  IF NOT public.is_tenant_admin() THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  v_target_tenant := CASE
    WHEN public.is_super_admin() THEN COALESCE(p_tenant_id, public.current_tenant_id())
    ELSE public.auth_user_tenant_id()
  END;

  INSERT INTO public.logistics_config (tenant_id, super_frete_token, origin_zip_code, enabled, is_sandbox, updated_at)
  VALUES (
    v_target_tenant,
    new_config->>'superfrete_token',
    COALESCE(new_config->>'origin_zip_code', ''),
    COALESCE((new_config->>'enabled')::boolean, true),
    COALESCE((new_config->>'is_sandbox')::boolean, false),
    now()
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    super_frete_token = EXCLUDED.super_frete_token,
    origin_zip_code   = EXCLUDED.origin_zip_code,
    enabled           = EXCLUDED.enabled,
    is_sandbox        = EXCLUDED.is_sandbox,
    updated_at        = EXCLUDED.updated_at;
END;
$$;

DROP FUNCTION IF EXISTS public.get_payment_config_safely();
CREATE OR REPLACE FUNCTION public.get_payment_config_safely(p_tenant_id uuid DEFAULT NULL)
RETURNS TABLE(id uuid, mercadopago_enabled boolean, mercadopago_public_key text, mercadopago_access_token text, mercadopago_webhook_secret text, direct_pix_key text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
  v_target_tenant uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    v_is_admin := public.is_tenant_admin();
  END IF;

  v_target_tenant := CASE
    WHEN public.is_super_admin() THEN COALESCE(p_tenant_id, public.current_tenant_id())
    WHEN auth.uid() IS NOT NULL THEN public.auth_user_tenant_id()
    ELSE COALESCE(p_tenant_id, public.current_tenant_id())
  END;

  IF v_is_admin THEN
    RETURN QUERY
    SELECT p.id, p.mercadopago_enabled, p.mercadopago_public_key, p.mercadopago_access_token, p.mercadopago_webhook_secret, p.direct_pix_key
    FROM public.payment_config p
    WHERE p.tenant_id = v_target_tenant
    LIMIT 1;
  ELSE
    RETURN QUERY
    SELECT p.id, p.mercadopago_enabled, p.mercadopago_public_key, NULL::text, NULL::text, p.direct_pix_key
    FROM public.payment_config p
    WHERE p.tenant_id = v_target_tenant
    LIMIT 1;
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.get_user_by_email(text);
CREATE OR REPLACE FUNCTION public.get_user_by_email(email_input text, p_tenant_id uuid DEFAULT NULL)
RETURNS SETOF public.users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_tenant uuid;
BEGIN
  v_target_tenant := COALESCE(p_tenant_id, public.current_tenant_id());
  RETURN QUERY
  SELECT * FROM public.users
  WHERE lower(email) = lower(email_input)
    AND (tenant_id = v_target_tenant OR role = 'SUPER_ADMIN'::public.user_role)
  LIMIT 1;
END;
$$;

-- SECTION 7: STRICT MULTI-TENANT RLS POLICIES ON public.tenants + ALL 31 TABLES
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mt_tenants_super_admin_all ON public.tenants;
DROP POLICY IF EXISTS mt_tenants_own_read ON public.tenants;

CREATE POLICY mt_tenants_super_admin_all ON public.tenants
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY mt_tenants_own_read ON public.tenants
  FOR SELECT TO authenticated
  USING (id = public.auth_user_tenant_id());

-- Replace legacy single-tenant policies across all 31 tables with strict multi-tenant RLS
DO $$
DECLARE
  r record;
  v_tbl text;
  -- Public-readable catalog/storefront tables (scoped to current_tenant_id() for anon & authenticated)
  v_public_read_tables text[] := ARRAY[
    'products', 'categories', 'site_customization', 'testimonials',
    'campaigns', 'home_comercial_versions', 'coupons', 'app_settings',
    'commission_tiers', 'contracts', 'invitation_links', 'logistics_config'
  ];
  -- Authenticated tenant-isolated tables (user/admin operations strictly inside tenant)
  v_auth_tables text[] := ARRAY[
    'affiliate_requests', 'bling_config', 'bling_order_queue',
    'cart_items', 'commissions', 'contract_acceptances',
    'notification_rules', 'order_items', 'orders',
    'payment_config', 'payment_queue', 'performance_tracking',
    'site_events', 'stock_movements', 'user_cards', 'users',
    'whatsapp_config', 'whatsapp_notification_log', 'withdrawal_requests'
  ];
  v_all_tables text[];
BEGIN
  v_all_tables := v_public_read_tables || v_auth_tables;

  -- Drop ALL legacy policies on public tables
  FOR r IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = ANY(v_all_tables)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;

  -- Enable RLS on all 31 tables
  FOREACH v_tbl IN ARRAY v_all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
  END LOOP;

  -- 1) Public-readable storefront tables: SELECT scoped to current_tenant_id(), WRITE for tenant ADMIN or SUPER_ADMIN
  FOREACH v_tbl IN ARRAY v_public_read_tables LOOP
    EXECUTE format(
      'CREATE POLICY mt_select ON public.%I FOR SELECT TO anon, authenticated USING (public.is_super_admin() OR tenant_id = public.current_tenant_id())',
      v_tbl
    );
    EXECUTE format(
      'CREATE POLICY mt_admin_write ON public.%I FOR ALL TO authenticated USING (public.is_super_admin() OR (public.is_tenant_admin() AND tenant_id = public.auth_user_tenant_id())) WITH CHECK (public.is_super_admin() OR (public.is_tenant_admin() AND tenant_id = public.auth_user_tenant_id()))',
      v_tbl
    );
  END LOOP;

  -- Allow public/anon read of basic affiliate info on users (for ?ref= affiliate links) strictly within current_tenant_id()
  CREATE POLICY mt_users_select ON public.users FOR SELECT TO anon, authenticated
    USING (
      public.is_super_admin()
      OR (auth.uid() IS NOT NULL AND tenant_id = public.auth_user_tenant_id())
      OR (auth.uid() IS NULL AND tenant_id = public.current_tenant_id() AND affiliate_code IS NOT NULL)
    );
  CREATE POLICY mt_users_insert ON public.users FOR INSERT TO anon, authenticated
    WITH CHECK (
      public.is_super_admin()
      OR (auth.uid() IS NOT NULL AND tenant_id = public.auth_user_tenant_id())
      OR (auth.uid() IS NULL AND tenant_id = public.current_tenant_id())
    );
  CREATE POLICY mt_users_update ON public.users FOR UPDATE TO authenticated
    USING (
      public.is_super_admin()
      OR (tenant_id = public.auth_user_tenant_id() AND (auth_id = auth.uid() OR public.is_tenant_admin()))
    )
    WITH CHECK (
      public.is_super_admin()
      OR (tenant_id = public.auth_user_tenant_id() AND (auth_id = auth.uid() OR public.is_tenant_admin()))
    );
  CREATE POLICY mt_users_delete ON public.users FOR DELETE TO authenticated
    USING (
      public.is_super_admin()
      OR (public.is_tenant_admin() AND tenant_id = public.auth_user_tenant_id())
    );

  -- Allow public checkout/site_events/affiliate_requests/testimonials submissions within current_tenant_id()
  CREATE POLICY mt_site_events_all ON public.site_events FOR ALL TO anon, authenticated
    USING (public.is_super_admin() OR tenant_id = public.current_tenant_id())
    WITH CHECK (public.is_super_admin() OR tenant_id = public.current_tenant_id());

  CREATE POLICY mt_testimonials_insert ON public.testimonials FOR INSERT TO authenticated
    WITH CHECK (public.is_super_admin() OR tenant_id = public.auth_user_tenant_id());

  -- Strict tenant-isolated policies for all remaining operational tables
  FOREACH v_tbl IN ARRAY ARRAY[
    'affiliate_requests', 'bling_config', 'bling_order_queue',
    'cart_items', 'commissions', 'contract_acceptances',
    'notification_rules', 'order_items', 'orders',
    'payment_config', 'payment_queue', 'performance_tracking',
    'stock_movements', 'user_cards',
    'whatsapp_config', 'whatsapp_notification_log', 'withdrawal_requests'
  ] LOOP
    -- For tables that may receive guest checkout / pre-cadastro inserts (orders, order_items, affiliate_requests, payment_queue)
    IF v_tbl IN ('orders', 'order_items', 'affiliate_requests', 'payment_queue') THEN
      EXECUTE format(
        'CREATE POLICY mt_tenant_rw ON public.%I FOR ALL TO anon, authenticated USING (public.is_super_admin() OR (auth.uid() IS NOT NULL AND tenant_id = public.auth_user_tenant_id()) OR (auth.uid() IS NULL AND tenant_id = public.current_tenant_id())) WITH CHECK (public.is_super_admin() OR (auth.uid() IS NOT NULL AND tenant_id = public.auth_user_tenant_id()) OR (auth.uid() IS NULL AND tenant_id = public.current_tenant_id()))',
        v_tbl
      );
    -- Sensitive config tables: ONLY tenant ADMIN or SUPER_ADMIN
    ELSIF v_tbl IN ('bling_config', 'payment_config', 'whatsapp_config') THEN
      EXECUTE format(
        'CREATE POLICY mt_admin_only ON public.%I FOR ALL TO authenticated USING (public.is_super_admin() OR (public.is_tenant_admin() AND tenant_id = public.auth_user_tenant_id())) WITH CHECK (public.is_super_admin() OR (public.is_tenant_admin() AND tenant_id = public.auth_user_tenant_id()))',
        v_tbl
      );
    ELSE
      EXECUTE format(
        'CREATE POLICY mt_tenant_auth_rw ON public.%I FOR ALL TO authenticated USING (public.is_super_admin() OR tenant_id = public.auth_user_tenant_id()) WITH CHECK (public.is_super_admin() OR tenant_id = public.auth_user_tenant_id())',
        v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- SECTION 8: SUPER ADMIN PROVISIONING & METRICS RPCS
CREATE OR REPLACE FUNCTION public.super_admin_create_tenant_with_admin(
  p_name text,
  p_slug text,
  p_admin_email text,
  p_admin_password text,
  p_admin_name text DEFAULT 'Administrador',
  p_legal_name text DEFAULT NULL,
  p_cnpj text DEFAULT NULL,
  p_custom_domain text DEFAULT NULL,
  p_logo_url text DEFAULT NULL,
  p_owner_name text DEFAULT NULL,
  p_owner_email text DEFAULT NULL,
  p_owner_phone text DEFAULT NULL,
  p_status public.tenant_status DEFAULT 'ACTIVE',
  p_platform_fee_percent numeric DEFAULT 0.00,
  p_billing_cycle_day integer DEFAULT 5,
  p_next_due_date date DEFAULT NULL,
  p_enabled_modules jsonb DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_tenant_id uuid;
  v_auth_user_id uuid;
  v_clean_slug text;
  v_clean_email text;
  v_clean_domain text;
  v_modules jsonb;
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

  v_clean_domain := NULLIF(lower(regexp_replace(btrim(COALESCE(p_custom_domain, '')), '^https?://|^www\.|/.*$', '', 'gi')), '');
  v_modules := COALESCE(
    p_enabled_modules,
    '{"affiliates":true,"bling":true,"whatsapp":true,"mercadopago":true,"superfrete":true,"campaigns":true,"contracts":true}'::jsonb
  );

  -- 1. Create Tenant
  INSERT INTO public.tenants (
    name, legal_name, cnpj, slug, custom_domain, logo_url,
    owner_name, owner_email, owner_phone,
    status, platform_fee_percent, billing_cycle_day, next_due_date,
    enabled_modules, notes, is_default
  )
  VALUES (
    btrim(p_name), NULLIF(btrim(COALESCE(p_legal_name, '')), ''), NULLIF(btrim(COALESCE(p_cnpj, '')), ''),
    v_clean_slug, v_clean_domain, NULLIF(btrim(COALESCE(p_logo_url, '')), ''),
    COALESCE(NULLIF(btrim(COALESCE(p_owner_name, '')), ''), btrim(p_admin_name)),
    COALESCE(NULLIF(lower(btrim(COALESCE(p_owner_email, ''))), ''), v_clean_email),
    NULLIF(btrim(COALESCE(p_owner_phone, '')), ''),
    COALESCE(p_status, 'ACTIVE'::public.tenant_status),
    COALESCE(p_platform_fee_percent, 0.00),
    COALESCE(p_billing_cycle_day, 5),
    p_next_due_date,
    v_modules,
    p_notes,
    false
  )
  RETURNING id INTO v_tenant_id;

  -- 2. Provision initial site_customization & app_settings
  INSERT INTO public.site_customization (tenant_id, logo, banners, primary_color, secondary_color)
  VALUES (v_tenant_id, COALESCE(NULLIF(btrim(COALESCE(p_logo_url, '')), ''), ''), '[]'::jsonb, '#002b5c', '#004a99')
  ON CONFLICT (tenant_id) DO NOTHING;

  INSERT INTO public.app_settings (id, tenant_id, rules, global_payment_days)
  VALUES (v_tenant_id::text, v_tenant_id, '{}'::jsonb, 15)
  ON CONFLICT (tenant_id) DO NOTHING;

  -- 3. Provision 1st Tenant ADMIN in auth.users + auth.identities + public.users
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

  -- Ensure public.users row has exact ADMIN role and tenant_id (trigger handle_new_auth_user also runs)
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
$$;

CREATE OR REPLACE FUNCTION public.super_admin_update_tenant(
  p_tenant_id uuid,
  p_name text,
  p_slug text,
  p_legal_name text DEFAULT NULL,
  p_cnpj text DEFAULT NULL,
  p_custom_domain text DEFAULT NULL,
  p_logo_url text DEFAULT NULL,
  p_owner_name text DEFAULT NULL,
  p_owner_email text DEFAULT NULL,
  p_owner_phone text DEFAULT NULL,
  p_status public.tenant_status DEFAULT 'ACTIVE',
  p_platform_fee_percent numeric DEFAULT 0.00,
  p_billing_cycle_day integer DEFAULT 5,
  p_next_due_date date DEFAULT NULL,
  p_enabled_modules jsonb DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS public.tenants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated public.tenants;
  v_clean_slug text;
  v_clean_domain text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN pode editar clientes.';
  END IF;

  v_clean_slug := lower(regexp_replace(btrim(COALESCE(p_slug, '')), '[^a-z0-9-]+', '-', 'g'));
  v_clean_slug := trim(both '-' from v_clean_slug);
  v_clean_domain := NULLIF(lower(regexp_replace(btrim(COALESCE(p_custom_domain, '')), '^https?://|^www\.|/.*$', '', 'gi')), '');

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

  -- Sync logo to tenant's site_customization when provided
  IF p_logo_url IS NOT NULL THEN
    INSERT INTO public.site_customization (tenant_id, logo, banners, primary_color, secondary_color)
    VALUES (p_tenant_id, btrim(p_logo_url), '[]'::jsonb, '#002b5c', '#004a99')
    ON CONFLICT (tenant_id) DO UPDATE SET logo = EXCLUDED.logo, updated_at = now();
  END IF;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_tenants_overview(
  p_start_date timestamptz DEFAULT NULL,
  p_end_date timestamptz DEFAULT NULL
)
RETURNS TABLE (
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
  status public.tenant_status,
  platform_fee_percent numeric,
  billing_cycle_day integer,
  next_due_date date,
  notes text,
  enabled_modules jsonb,
  is_default boolean,
  created_at timestamptz,
  users_count bigint,
  products_count bigint,
  orders_count bigint,
  paid_orders_count bigint,
  gmv_total numeric,
  platform_fee_due numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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
    ROUND(COALESCE(o_agg.gmv, 0) * t.platform_fee_percent / 100.0, 2)::numeric AS platform_fee_due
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
  ORDER BY t.is_default DESC, t.created_at DESC;
END;
$$;

-- Grants for new tables & functions
GRANT ALL ON public.tenants TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_tenant_public(text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.super_admin_create_tenant_with_admin(text, text, text, text, text, text, text, text, text, text, text, text, public.tenant_status, numeric, integer, date, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.super_admin_update_tenant(uuid, text, text, text, text, text, text, text, text, text, public.tenant_status, numeric, integer, date, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_tenants_overview(timestamptz, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_all_users_for_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_all_withdrawals(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_logistics_config_safely(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_logistics_config(jsonb, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_payment_config_safely(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_by_email(text, uuid) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
