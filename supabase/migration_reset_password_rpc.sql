-- ============================================================================
-- Secure Multi-Tenant Admin & Super Admin Password Reset RPCs
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

CREATE OR REPLACE FUNCTION public.super_admin_get_tenant_admins(p_tenant_id uuid)
RETURNS TABLE (
  id text,
  auth_id uuid,
  name text,
  email text,
  role public.user_role,
  must_reset_password boolean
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
  SELECT u.id, u.auth_id, u.name, u.email, u.role, COALESCE(u.must_reset_password, false)
  FROM public.users u
  WHERE u.tenant_id = p_tenant_id
    AND u.role IN ('ADMIN'::public.user_role, 'SUPER_ADMIN'::public.user_role)
    AND u.deleted_at IS NULL
  ORDER BY (u.role = 'ADMIN'::public.user_role) DESC, u.created_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_reset_user_password(
  p_target_user_id text,
  p_new_password text,
  p_require_reset boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_role public.user_role;
  v_caller_tenant uuid;
  v_target public.users%ROWTYPE;
  v_auth_id uuid;
  v_clean_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória.';
  END IF;

  SELECT role, tenant_id INTO v_caller_role, v_caller_tenant
  FROM public.users
  WHERE auth_id = auth.uid()
  LIMIT 1;

  IF v_caller_role NOT IN ('ADMIN'::public.user_role, 'SUPER_ADMIN'::public.user_role) THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores podem resetar senhas.';
  END IF;

  IF length(COALESCE(p_new_password, '')) < 8 THEN
    RAISE EXCEPTION 'A nova senha deve ter no mínimo 8 caracteres.';
  END IF;

  SELECT * INTO v_target
  FROM public.users
  WHERE id = p_target_user_id
     OR auth_id::text = p_target_user_id
  LIMIT 1;

  IF v_target.id IS NULL THEN
    RAISE EXCEPTION 'Usuário não encontrado.';
  END IF;

  -- Tenant & privilege boundary enforcement
  IF v_caller_role <> 'SUPER_ADMIN'::public.user_role THEN
    IF v_target.role = 'SUPER_ADMIN'::public.user_role THEN
      RAISE EXCEPTION 'Acesso negado: não é permitido alterar senha de Super Admin.';
    END IF;
    IF v_target.tenant_id <> v_caller_tenant THEN
      RAISE EXCEPTION 'Acesso negado: usuário pertence a outra empresa.';
    END IF;
  END IF;

  v_clean_email := lower(btrim(v_target.email));
  v_auth_id := v_target.auth_id;

  -- Try matching existing auth.users row by auth_id or email
  IF v_auth_id IS NULL THEN
    SELECT au.id INTO v_auth_id
    FROM auth.users au
    WHERE lower(au.email) = v_clean_email
    LIMIT 1;
  END IF;

  IF v_auth_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users WHERE id = v_auth_id) THEN
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = v_auth_id;
  ELSE
    -- Create missing auth.users + auth.identities for legacy user records
    v_auth_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_auth_id,
      'authenticated',
      'authenticated',
      v_clean_email,
      extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('name', COALESCE(v_target.name, 'Usuário'), 'role', v_target.role::text, 'tenant_id', v_target.tenant_id::text),
      now(),
      now(),
      '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    )
    VALUES (
      gen_random_uuid(),
      v_auth_id,
      v_auth_id::text,
      jsonb_build_object('sub', v_auth_id::text, 'email', v_clean_email, 'email_verified', true, 'phone_verified', false),
      'email',
      now(),
      now(),
      now()
    );
  END IF;

  UPDATE public.users
  SET auth_id = v_auth_id,
      must_reset_password = COALESCE(p_require_reset, true),
      updated_at = now()
  WHERE id = v_target.id;

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', v_target.id,
    'auth_id', v_auth_id,
    'email', v_clean_email,
    'name', v_target.name,
    'must_reset_password', COALESCE(p_require_reset, true)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.super_admin_get_tenant_admins(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_user_password(text, text, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
