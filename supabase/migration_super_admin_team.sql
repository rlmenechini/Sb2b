-- ==============================================================================
-- Migration: Super Admin Team Management (Create, List, Toggle Status)
-- Target DB: ppnjfawmeayynawqodkv
-- ==============================================================================

-- 1. List all SUPER_ADMIN users (strictly SUPER_ADMIN only)
CREATE OR REPLACE FUNCTION public.super_admin_list_super_admins()
RETURNS TABLE(
  id text,
  auth_id uuid,
  name text,
  email text,
  phone text,
  joined_at timestamptz,
  deleted_at timestamptz,
  is_self boolean
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  RETURN QUERY
  SELECT
    u.id,
    u.auth_id,
    u.name,
    u.email,
    u.phone,
    u.joined_at,
    u.deleted_at,
    (u.auth_id = auth.uid()) AS is_self
  FROM public.users u
  WHERE u.role = 'SUPER_ADMIN'::public.user_role
  ORDER BY (u.deleted_at IS NOT NULL) ASC, u.joined_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.super_admin_list_super_admins() TO authenticated, service_role;

-- 2. Create a new SUPER_ADMIN user (Auth + public.users linked to default tenant)
CREATE OR REPLACE FUNCTION public.super_admin_create_super_admin(
  p_name text,
  p_email text,
  p_password text,
  p_phone text DEFAULT NULL,
  p_require_reset boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_clean_name text;
  v_clean_email text;
  v_default_tenant_id uuid;
  v_auth_user_id uuid;
  v_public_user_id text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN pode criar outro Super Admin.';
  END IF;

  v_clean_name := btrim(COALESCE(p_name, ''));
  IF v_clean_name = '' THEN
    RAISE EXCEPTION 'Informe o nome do Super Admin.';
  END IF;

  v_clean_email := lower(btrim(COALESCE(p_email, '')));
  IF v_clean_email = '' OR position('@' in v_clean_email) = 0 THEN
    RAISE EXCEPTION 'E-mail inválido.';
  END IF;

  IF length(COALESCE(p_password, '')) < 8 THEN
    RAISE EXCEPTION 'A senha deve ter no mínimo 8 caracteres.';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_clean_email) THEN
    RAISE EXCEPTION 'Já existe um usuário cadastrado com o e-mail %.', v_clean_email;
  END IF;

  SELECT id INTO v_default_tenant_id
    FROM public.tenants
   WHERE is_default = true
   ORDER BY created_at ASC
   LIMIT 1;

  IF v_default_tenant_id IS NULL THEN
    SELECT id INTO v_default_tenant_id FROM public.tenants ORDER BY created_at ASC LIMIT 1;
  END IF;

  IF v_default_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Nenhum tenant padrão encontrado para vincular o Super Admin.';
  END IF;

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
    extensions.crypt(p_password, extensions.gen_salt('bf')),
    now(), now(),
    '', '', '', '',
    '', '', '', '',
    jsonb_build_object('provider', 'email', 'providers', ARRAY['email']),
    jsonb_build_object('name', v_clean_name, 'role', 'SUPER_ADMIN', 'tenant_id', v_default_tenant_id::text),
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

  -- Update the profile auto-created by auth.users trigger (if present), or insert directly
  UPDATE public.users
     SET role = 'SUPER_ADMIN'::public.user_role,
         name = v_clean_name,
         email = v_clean_email,
         phone = NULLIF(btrim(COALESCE(p_phone, '')), ''),
         tenant_id = v_default_tenant_id,
         must_reset_password = COALESCE(p_require_reset, true),
         deleted_at = NULL
   WHERE auth_id = v_auth_user_id
      OR (tenant_id = v_default_tenant_id AND lower(email) = v_clean_email)
  RETURNING id INTO v_public_user_id;

  IF v_public_user_id IS NULL THEN
    v_public_user_id := v_auth_user_id::text;
    INSERT INTO public.users (id, auth_id, tenant_id, name, email, phone, role, must_reset_password, joined_at)
    VALUES (
      v_public_user_id,
      v_auth_user_id,
      v_default_tenant_id,
      v_clean_name,
      v_clean_email,
      NULLIF(btrim(COALESCE(p_phone, '')), ''),
      'SUPER_ADMIN'::public.user_role,
      COALESCE(p_require_reset, true),
      now()
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_public_user_id,
    'auth_id', v_auth_user_id,
    'name', v_clean_name,
    'email', v_clean_email,
    'role', 'SUPER_ADMIN'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.super_admin_create_super_admin(text, text, text, text, boolean) TO authenticated, service_role;

-- 3. Activate or deactivate another SUPER_ADMIN (never self, always keep >= 1 active)
CREATE OR REPLACE FUNCTION public.super_admin_toggle_super_admin_status(
  p_target_user_id text,
  p_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_target record;
  v_active_count integer;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  SELECT id, auth_id, name, email, role, deleted_at
    INTO v_target
    FROM public.users
   WHERE id = p_target_user_id
     AND role = 'SUPER_ADMIN'::public.user_role
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário Super Admin não encontrado.';
  END IF;

  IF NOT p_active THEN
    IF v_target.auth_id = auth.uid() THEN
      RAISE EXCEPTION 'Você não pode desativar o seu próprio usuário Super Admin.';
    END IF;

    SELECT COUNT(*) INTO v_active_count
      FROM public.users
     WHERE role = 'SUPER_ADMIN'::public.user_role
       AND deleted_at IS NULL
       AND id <> v_target.id;

    IF v_active_count < 1 THEN
      RAISE EXCEPTION 'É obrigatório manter pelo menos 1 Super Admin ativo na plataforma.';
    END IF;

    UPDATE public.users SET deleted_at = NOW() WHERE id = v_target.id;
    IF v_target.auth_id IS NOT NULL THEN
      UPDATE auth.users SET banned_until = 'infinity'::timestamptz, updated_at = NOW() WHERE id = v_target.auth_id;
    END IF;
  ELSE
    UPDATE public.users SET deleted_at = NULL WHERE id = v_target.id;
    IF v_target.auth_id IS NOT NULL THEN
      UPDATE auth.users SET banned_until = NULL, updated_at = NOW() WHERE id = v_target.auth_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'id', v_target.id,
    'email', v_target.email,
    'active', p_active
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.super_admin_toggle_super_admin_status(text, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
