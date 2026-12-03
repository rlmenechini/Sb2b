-- ==============================================================================
-- Migration: Persist full profile metadata (CPF, phone, gender, birth_date,
--            address, marketing_opt_in, etc.) inside handle_new_auth_user()
--            + Backfill existing users whose data is in auth.users.raw_user_meta_data
-- Target DB: ppnjfawmeayynawqodkv
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant_id uuid;
  v_role public.user_role := 'CUSTOMER'::public.user_role;
  v_birth_date date := NULL;
  v_address jsonb := NULL;
  v_bank_account jsonb := NULL;
  v_marketing boolean := false;
  v_cpf text;
  v_rg text;
  v_gender text;
  v_phone text;
  v_manager_id text;
  v_affiliate_code text;
BEGIN
  BEGIN
    v_tenant_id := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'tenant_id', '')), '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    v_tenant_id := NULL;
  END;

  IF v_tenant_id IS NULL THEN
    v_tenant_id := public.default_tenant_id();
  END IF;

  BEGIN
    IF NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'role', '')), '') IS NOT NULL THEN
      v_role := (NEW.raw_user_meta_data->>'role')::public.user_role;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_role := 'CUSTOMER'::public.user_role;
  END;

  BEGIN
    IF NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'birth_date', '')), '') IS NOT NULL THEN
      v_birth_date := (NEW.raw_user_meta_data->>'birth_date')::date;
    ELSIF NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'birthDate', '')), '') IS NOT NULL THEN
      v_birth_date := (NEW.raw_user_meta_data->>'birthDate')::date;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_birth_date := NULL;
  END;

  IF NEW.raw_user_meta_data ? 'address' AND jsonb_typeof(NEW.raw_user_meta_data->'address') = 'object' THEN
    v_address := NEW.raw_user_meta_data->'address';
  END IF;

  IF NEW.raw_user_meta_data ? 'bank_account' AND jsonb_typeof(NEW.raw_user_meta_data->'bank_account') = 'object' THEN
    v_bank_account := NEW.raw_user_meta_data->'bank_account';
  ELSIF NEW.raw_user_meta_data ? 'bankAccount' AND jsonb_typeof(NEW.raw_user_meta_data->'bankAccount') = 'object' THEN
    v_bank_account := NEW.raw_user_meta_data->'bankAccount';
  END IF;

  BEGIN
    v_marketing := COALESCE((NEW.raw_user_meta_data->>'marketing_opt_in')::boolean, false);
  EXCEPTION WHEN OTHERS THEN
    v_marketing := false;
  END;

  v_cpf := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'cpf', '')), '');
  v_rg := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'rg', '')), '');
  v_gender := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'gender', '')), '');
  v_phone := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '');
  v_manager_id := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'manager_id', NEW.raw_user_meta_data->>'managerId', '')), '');
  v_affiliate_code := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'affiliate_code', NEW.raw_user_meta_data->>'affiliateCode', '')), '');

  INSERT INTO public.users (
    id,
    auth_id,
    tenant_id,
    email,
    name,
    role,
    cpf,
    rg,
    gender,
    birth_date,
    phone,
    address,
    bank_account,
    manager_id,
    affiliate_code,
    marketing_opt_in,
    must_reset_password,
    joined_at
  )
  VALUES (
    'u_auth_' || substring(NEW.id::text, 1, 12),
    NEW.id,
    v_tenant_id,
    lower(NEW.email),
    COALESCE(NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'name', '')), ''), split_part(NEW.email, '@', 1)),
    v_role,
    v_cpf,
    v_rg,
    v_gender,
    v_birth_date,
    v_phone,
    v_address,
    v_bank_account,
    v_manager_id,
    v_affiliate_code,
    v_marketing,
    false,
    NOW()
  )
  ON CONFLICT (tenant_id, email) DO UPDATE
    SET auth_id = COALESCE(public.users.auth_id, EXCLUDED.auth_id),
        name = COALESCE(NULLIF(btrim(public.users.name), ''), EXCLUDED.name),
        cpf = COALESCE(NULLIF(btrim(public.users.cpf), ''), EXCLUDED.cpf),
        rg = COALESCE(NULLIF(btrim(public.users.rg), ''), EXCLUDED.rg),
        gender = COALESCE(NULLIF(btrim(public.users.gender), ''), EXCLUDED.gender),
        birth_date = COALESCE(public.users.birth_date, EXCLUDED.birth_date),
        phone = COALESCE(NULLIF(btrim(public.users.phone), ''), EXCLUDED.phone),
        address = COALESCE(public.users.address, EXCLUDED.address),
        bank_account = COALESCE(public.users.bank_account, EXCLUDED.bank_account),
        marketing_opt_in = COALESCE(public.users.marketing_opt_in, EXCLUDED.marketing_opt_in),
        updated_at = NOW();

  RETURN NEW;
END;
$function$;

-- Backfill any existing public.users rows missing profile fields already present in auth.users.raw_user_meta_data
UPDATE public.users u
   SET cpf = COALESCE(NULLIF(btrim(u.cpf), ''), NULLIF(btrim(COALESCE(au.raw_user_meta_data->>'cpf', '')), '')),
       rg = COALESCE(NULLIF(btrim(u.rg), ''), NULLIF(btrim(COALESCE(au.raw_user_meta_data->>'rg', '')), '')),
       gender = COALESCE(NULLIF(btrim(u.gender), ''), NULLIF(btrim(COALESCE(au.raw_user_meta_data->>'gender', '')), '')),
       phone = COALESCE(NULLIF(btrim(u.phone), ''), NULLIF(btrim(COALESCE(au.raw_user_meta_data->>'phone', '')), '')),
       birth_date = COALESCE(
         u.birth_date,
         CASE
           WHEN COALESCE(au.raw_user_meta_data->>'birth_date', '') ~ '^\d{4}-\d{2}-\d{2}$'
             THEN (au.raw_user_meta_data->>'birth_date')::date
           ELSE NULL
         END
       ),
       address = COALESCE(
         u.address,
         CASE
           WHEN au.raw_user_meta_data ? 'address' AND jsonb_typeof(au.raw_user_meta_data->'address') = 'object'
             THEN au.raw_user_meta_data->'address'
           ELSE NULL
         END
       ),
       marketing_opt_in = COALESCE(
         NULLIF(u.marketing_opt_in, false),
         CASE
           WHEN au.raw_user_meta_data->>'marketing_opt_in' IN ('true', 'false')
             THEN (au.raw_user_meta_data->>'marketing_opt_in')::boolean
           ELSE u.marketing_opt_in
         END
       ),
       updated_at = NOW()
  FROM auth.users au
 WHERE u.auth_id = au.id
   AND (
     (u.cpf IS NULL AND NULLIF(btrim(COALESCE(au.raw_user_meta_data->>'cpf', '')), '') IS NOT NULL)
     OR (u.phone IS NULL AND NULLIF(btrim(COALESCE(au.raw_user_meta_data->>'phone', '')), '') IS NOT NULL)
     OR (u.gender IS NULL AND NULLIF(btrim(COALESCE(au.raw_user_meta_data->>'gender', '')), '') IS NOT NULL)
     OR (u.birth_date IS NULL AND COALESCE(au.raw_user_meta_data->>'birth_date', '') ~ '^\d{4}-\d{2}-\d{2}$')
     OR (u.address IS NULL AND au.raw_user_meta_data ? 'address' AND jsonb_typeof(au.raw_user_meta_data->'address') = 'object')
   );

NOTIFY pgrst, 'reload schema';
