-- ==============================================================================
-- Migration: Platform Payment Due Alerts (Banner + Email/WhatsApp + Grace Notice)
-- Target DB: ppnjfawmeayynawqodkv
-- Policy: Informative / Critical alerts ONLY (no automatic tenant suspension)
-- ==============================================================================

-- 1. Extend platform_billing_settings with configurable alert & grace day settings
ALTER TABLE public.platform_billing_settings
  ADD COLUMN IF NOT EXISTS alert_days_before_due integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS grace_days_after_due integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS alert_email_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS alert_whatsapp_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS alert_sender_email text;

ALTER TABLE public.platform_billing_settings
  DROP CONSTRAINT IF EXISTS platform_billing_alert_days_chk,
  DROP CONSTRAINT IF EXISTS platform_billing_grace_days_chk;

ALTER TABLE public.platform_billing_settings
  ADD CONSTRAINT platform_billing_alert_days_chk CHECK (alert_days_before_due BETWEEN 1 AND 30),
  ADD CONSTRAINT platform_billing_grace_days_chk CHECK (grace_days_after_due BETWEEN 0 AND 30);

-- 2. Auditable delivery log with daily deduplication per (tenant, due_date, channel, sent_date)
CREATE TABLE IF NOT EXISTS public.platform_billing_alert_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  due_date date NOT NULL,
  alert_stage text NOT NULL CHECK (alert_stage IN ('UPCOMING', 'DUE_TODAY', 'OVERDUE', 'DEACTIVATION_RISK')),
  channel text NOT NULL CHECK (channel IN ('EMAIL', 'WHATSAPP', 'IN_APP')),
  recipient text,
  amount_due numeric(12,2) NOT NULL DEFAULT 0.00,
  days_to_due integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'SENT' CHECK (status IN ('SENT', 'FAILED', 'SKIPPED')),
  error_message text,
  sent_date date NOT NULL DEFAULT ((NOW() AT TIME ZONE 'America/Sao_Paulo')::date),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_alert_logs_tenant_date
  ON public.platform_billing_alert_logs (tenant_id, sent_date DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_alert_daily_sent
  ON public.platform_billing_alert_logs (tenant_id, due_date, channel, sent_date)
  WHERE status = 'SENT';

ALTER TABLE public.platform_billing_alert_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super admin manages platform billing alert logs" ON public.platform_billing_alert_logs;
CREATE POLICY "Super admin manages platform billing alert logs"
  ON public.platform_billing_alert_logs
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 3. Update get_platform_billing_settings & upsert_platform_billing_settings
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
    ),
    'alertDaysBeforeDue', COALESCE(v_cfg.alert_days_before_due, 5),
    'graceDaysAfterDue', COALESCE(v_cfg.grace_days_after_due, 3),
    'alertEmailEnabled', COALESCE(v_cfg.alert_email_enabled, true),
    'alertWhatsappEnabled', COALESCE(v_cfg.alert_whatsapp_enabled, true),
    'alertSenderEmail', COALESCE(v_cfg.alert_sender_email, '')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_platform_billing_settings() TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.upsert_platform_billing_settings(text, text, text, text, text);

CREATE OR REPLACE FUNCTION public.upsert_platform_billing_settings(
  p_beneficiary_name text DEFAULT NULL,
  p_pix_key text DEFAULT NULL,
  p_bank_name text DEFAULT NULL,
  p_agency text DEFAULT NULL,
  p_account text DEFAULT NULL,
  p_alert_days_before_due integer DEFAULT 5,
  p_grace_days_after_due integer DEFAULT 3,
  p_alert_email_enabled boolean DEFAULT true,
  p_alert_whatsapp_enabled boolean DEFAULT true,
  p_alert_sender_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alert_days integer;
  v_grace_days integer;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  v_alert_days := LEAST(30, GREATEST(1, COALESCE(p_alert_days_before_due, 5)));
  v_grace_days := LEAST(30, GREATEST(0, COALESCE(p_grace_days_after_due, 3)));

  INSERT INTO public.platform_billing_settings (
    id, beneficiary_name, pix_key, bank_name, agency, account,
    alert_days_before_due, grace_days_after_due,
    alert_email_enabled, alert_whatsapp_enabled, alert_sender_email,
    updated_at
  )
  VALUES (
    'default',
    COALESCE(NULLIF(btrim(COALESCE(p_beneficiary_name, '')), ''), 'Plataforma SB2B'),
    NULLIF(btrim(COALESCE(p_pix_key, '')), ''),
    NULLIF(btrim(COALESCE(p_bank_name, '')), ''),
    NULLIF(btrim(COALESCE(p_agency, '')), ''),
    NULLIF(btrim(COALESCE(p_account, '')), ''),
    v_alert_days,
    v_grace_days,
    COALESCE(p_alert_email_enabled, true),
    COALESCE(p_alert_whatsapp_enabled, true),
    NULLIF(btrim(COALESCE(p_alert_sender_email, '')), ''),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    beneficiary_name = EXCLUDED.beneficiary_name,
    pix_key = EXCLUDED.pix_key,
    bank_name = EXCLUDED.bank_name,
    agency = EXCLUDED.agency,
    account = EXCLUDED.account,
    alert_days_before_due = EXCLUDED.alert_days_before_due,
    grace_days_after_due = EXCLUDED.grace_days_after_due,
    alert_email_enabled = EXCLUDED.alert_email_enabled,
    alert_whatsapp_enabled = EXCLUDED.alert_whatsapp_enabled,
    alert_sender_email = EXCLUDED.alert_sender_email,
    updated_at = NOW();

  RETURN public.get_platform_billing_settings();
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_platform_billing_settings(text, text, text, text, text, integer, integer, boolean, boolean, text) TO authenticated, service_role;

-- 4. Core evaluator: returns payment alert payload for a given tenant (ADMIN & SUPER_ADMIN)
CREATE OR REPLACE FUNCTION public.get_tenant_platform_payment_alert(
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
  v_today_br date := (NOW() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_alert_days integer;
  v_grace_days integer;
  v_open_amount numeric := 0;
  v_open_count integer := 0;
  v_open_due_date date;
  v_sales_avail numeric := 0;
  v_ret_avail numeric := 0;
  v_db_cost numeric := 0;
  v_upcoming_amount numeric := 0;
  v_due_date date;
  v_amount_due numeric := 0;
  v_has_open boolean := false;
  v_days_to_due integer;
  v_days_overdue integer := 0;
  v_grace_limit_date date;
  v_stage text;
  v_title text;
  v_message text;
  v_deactivation_notice text;
  v_pix_key text;
  v_bank_name text;
  v_beneficiary text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (public.is_super_admin() OR public.current_user_role() = 'ADMIN'::public.user_role) THEN
    RETURN jsonb_build_object('showAlert', false);
  END IF;

  IF auth.uid() IS NULL OR public.is_super_admin() THEN
    v_target_tenant := COALESCE(p_tenant_id, public.current_tenant_id());
  ELSE
    v_target_tenant := public.auth_user_tenant_id();
  END IF;

  IF v_target_tenant IS NULL THEN
    RETURN jsonb_build_object('showAlert', false);
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_target_tenant;
  IF NOT FOUND OR v_tenant.status NOT IN ('ACTIVE', 'TRIAL') THEN
    RETURN jsonb_build_object('showAlert', false);
  END IF;

  SELECT * INTO v_cfg FROM public.platform_billing_settings WHERE id = 'default' LIMIT 1;
  v_alert_days := COALESCE(v_cfg.alert_days_before_due, 5);
  v_grace_days := COALESCE(v_cfg.grace_days_after_due, 3);

  -- 1) Check if there are OPEN (PENDING) platform billing withdrawals already generated
  SELECT
    COALESCE(SUM(w.amount), 0),
    COUNT(*),
    MIN(COALESCE(w.billing_due_date, w.created_at::date))
  INTO v_open_amount, v_open_count, v_open_due_date
  FROM public.withdrawal_requests w
  WHERE w.tenant_id = v_tenant.id
    AND w.is_platform_billing = true
    AND w.status = 'PENDING';

  IF v_open_count > 0 AND v_open_amount > 0 THEN
    v_has_open := true;
    v_amount_due := v_open_amount;
    v_due_date := COALESCE(v_open_due_date, v_tenant.next_due_date, v_today_br);
  ELSE
    -- 2) Otherwise evaluate upcoming next_due_date + currently available (>7d) + DB cost
    IF v_tenant.next_due_date IS NULL THEN
      RETURN jsonb_build_object('showAlert', false);
    END IF;

    IF v_tenant.billing_model IN ('PERCENT_SALES', 'HYBRID') AND COALESCE(v_tenant.platform_fee_percent, 0) > 0 THEN
      SELECT ROUND(COALESCE(SUM(o.total), 0) * v_tenant.platform_fee_percent / 100.0, 2)
        INTO v_sales_avail
        FROM public.orders o
       WHERE o.tenant_id = v_tenant.id
         AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
         AND o.platform_billing_id IS NULL
         AND o.created_at <= NOW() - INTERVAL '7 days';
    END IF;

    IF v_tenant.billing_model IN ('COMMISSION_RETENTION', 'HYBRID') THEN
      SELECT COALESCE(SUM(r.retained_amount), 0)
        INTO v_ret_avail
        FROM public.platform_commission_retentions r
        JOIN public.orders o ON o.id = r.order_id
       WHERE r.tenant_id = v_tenant.id
         AND r.status = 'ACTIVE'
         AND r.platform_billing_id IS NULL
         AND o.status IN ('APPROVED','LABEL_GENERATED','PRINT_LABEL','SHIPPED','DELIVERED')
         AND o.created_at <= NOW() - INTERVAL '7 days';
    END IF;

    v_db_cost := GREATEST(0, COALESCE(v_tenant.database_cost_amount, 0));
    v_upcoming_amount := ROUND((v_sales_avail + v_ret_avail + v_db_cost)::numeric, 2);

    IF v_upcoming_amount <= 0 THEN
      RETURN jsonb_build_object('showAlert', false);
    END IF;

    v_amount_due := v_upcoming_amount;
    v_due_date := v_tenant.next_due_date;
  END IF;

  v_days_to_due := (v_due_date - v_today_br);
  IF v_days_to_due > v_alert_days THEN
    RETURN jsonb_build_object(
      'showAlert', false,
      'daysToDue', v_days_to_due,
      'dueDate', v_due_date,
      'amountDue', v_amount_due
    );
  END IF;

  v_grace_limit_date := v_due_date + v_grace_days;

  IF v_days_to_due > 0 THEN
    v_stage := 'UPCOMING';
    v_title := format('Pagamento da Plataforma vence em %s %s (%s)',
      v_days_to_due,
      CASE WHEN v_days_to_due = 1 THEN 'dia' ELSE 'dias' END,
      to_char(v_due_date, 'DD/MM/YYYY')
    );
    v_message := format('O valor previsto para o vencimento %s é de R$ %s.',
      to_char(v_due_date, 'DD/MM/YYYY'),
      replace(to_char(v_amount_due, 'FM999G999G990D00'), '.', ',')
    );
    v_deactivation_notice := format(
      'Atenção: caso o pagamento não seja identificado após o vencimento (carência de %s %s, até %s), o acesso à sua plataforma poderá ser desativado até a regularização.',
      v_grace_days,
      CASE WHEN v_grace_days = 1 THEN 'dia' ELSE 'dias' END,
      to_char(v_grace_limit_date, 'DD/MM/YYYY')
    );
  ELSIF v_days_to_due = 0 THEN
    v_stage := 'DUE_TODAY';
    v_title := format('Pagamento da Plataforma vence HOJE (%s)', to_char(v_due_date, 'DD/MM/YYYY'));
    v_message := format('Regularize hoje o pagamento de R$ %s para manter sua loja e painel operando sem interrupções.',
      replace(to_char(v_amount_due, 'FM999G999G990D00'), '.', ',')
    );
    v_deactivation_notice := format(
      'Importante: caso o pagamento não ocorra até o fim do prazo de carência (%s %s — %s), a plataforma poderá ser desativada.',
      v_grace_days,
      CASE WHEN v_grace_days = 1 THEN 'dia' ELSE 'dias' END,
      to_char(v_grace_limit_date, 'DD/MM/YYYY')
    );
  ELSE
    v_days_overdue := ABS(v_days_to_due);
    IF v_days_overdue >= v_grace_days THEN
      v_stage := 'DEACTIVATION_RISK';
      v_title := format('URGENTE: Pagamento em atraso há %s %s — Risco de Desativação',
        v_days_overdue,
        CASE WHEN v_days_overdue = 1 THEN 'dia' ELSE 'dias' END
      );
      v_message := format('Consta pagamento em aberto de R$ %s vencido em %s.',
        replace(to_char(v_amount_due, 'FM999G999G990D00'), '.', ','),
        to_char(v_due_date, 'DD/MM/YYYY')
      );
      v_deactivation_notice := format(
        'O prazo de carência de %s %s foi excedido. Sua plataforma está sujeita à desativação a qualquer momento caso o pagamento não seja regularizado imediatamente.',
        v_grace_days,
        CASE WHEN v_grace_days = 1 THEN 'dia' ELSE 'dias' END
      );
    ELSE
      v_stage := 'OVERDUE';
      v_title := format('Pagamento da Plataforma em atraso há %s %s',
        v_days_overdue,
        CASE WHEN v_days_overdue = 1 THEN 'dia' ELSE 'dias' END
      );
      v_message := format('Consta valor de R$ %s vencido em %s.',
        replace(to_char(v_amount_due, 'FM999G999G990D00'), '.', ','),
        to_char(v_due_date, 'DD/MM/YYYY')
      );
      v_deactivation_notice := format(
        'Aviso de desativação: regularize até %s (restam %s %s de carência) para evitar a desativação da plataforma.',
        to_char(v_grace_limit_date, 'DD/MM/YYYY'),
        (v_grace_days - v_days_overdue),
        CASE WHEN (v_grace_days - v_days_overdue) = 1 THEN 'dia' ELSE 'dias' END
      );
    END IF;
  END IF;

  -- Resolve Platform PIX/Bank
  SELECT id, name, bank_account INTO v_sa
    FROM public.users
   WHERE role = 'SUPER_ADMIN' AND deleted_at IS NULL
   ORDER BY created_at ASC LIMIT 1;

  v_beneficiary := COALESCE(NULLIF(btrim(COALESCE(v_cfg.beneficiary_name, '')), ''), v_sa.name, 'Plataforma SB2B');
  v_pix_key := COALESCE(
    NULLIF(btrim(COALESCE(v_cfg.pix_key, '')), ''),
    NULLIF(btrim(COALESCE(v_sa.bank_account->>'pixKey', '')), ''),
    ''
  );
  v_bank_name := COALESCE(
    NULLIF(btrim(COALESCE(v_cfg.bank_name, '')), ''),
    NULLIF(btrim(COALESCE(v_sa.bank_account->>'bankName', '')), ''),
    'Plataforma SB2B'
  );

  RETURN jsonb_build_object(
    'showAlert', true,
    'tenantId', v_tenant.id,
    'tenantName', v_tenant.name,
    'stage', v_stage,
    'daysToDue', v_days_to_due,
    'daysOverdue', v_days_overdue,
    'dueDate', v_due_date,
    'graceLimitDate', v_grace_limit_date,
    'alertDaysBeforeDue', v_alert_days,
    'graceDaysAfterDue', v_grace_days,
    'amountDue', v_amount_due,
    'hasOpenWithdrawal', v_has_open,
    'openCount', v_open_count,
    'title', v_title,
    'message', v_message,
    'deactivationNotice', v_deactivation_notice,
    'beneficiaryName', v_beneficiary,
    'pixKey', v_pix_key,
    'bankName', v_bank_name
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tenant_platform_payment_alert(uuid) TO authenticated, service_role;

-- 5. Batch RPC for Edge Function & Super Admin: lists tenants needing alerts today
CREATE OR REPLACE FUNCTION public.get_tenants_pending_billing_alerts(
  p_tenant_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg record;
  v_today_br date := (NOW() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_tenant record;
  v_alert jsonb;
  v_admin record;
  v_email_sent boolean;
  v_wa_sent boolean;
  v_items jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  SELECT * INTO v_cfg FROM public.platform_billing_settings WHERE id = 'default' LIMIT 1;

  FOR v_tenant IN
    SELECT *
      FROM public.tenants
     WHERE status IN ('ACTIVE', 'TRIAL')
       AND (p_tenant_id IS NULL OR id = p_tenant_id)
     ORDER BY is_default DESC, created_at ASC
  LOOP
    v_alert := public.get_tenant_platform_payment_alert(v_tenant.id);
    IF COALESCE((v_alert->>'showAlert')::boolean, false) THEN
      SELECT email, phone, name
        INTO v_admin
        FROM public.users
       WHERE tenant_id = v_tenant.id
         AND role = 'ADMIN'::public.user_role
         AND deleted_at IS NULL
       ORDER BY created_at ASC
       LIMIT 1;

      SELECT EXISTS (
        SELECT 1 FROM public.platform_billing_alert_logs l
         WHERE l.tenant_id = v_tenant.id
           AND l.due_date = (v_alert->>'dueDate')::date
           AND l.channel = 'EMAIL'
           AND l.sent_date = v_today_br
           AND l.status = 'SENT'
      ) INTO v_email_sent;

      SELECT EXISTS (
        SELECT 1 FROM public.platform_billing_alert_logs l
         WHERE l.tenant_id = v_tenant.id
           AND l.due_date = (v_alert->>'dueDate')::date
           AND l.channel = 'WHATSAPP'
           AND l.sent_date = v_today_br
           AND l.status = 'SENT'
      ) INTO v_wa_sent;

      v_items := v_items || jsonb_build_array(
        jsonb_build_object(
          'tenantId', v_tenant.id,
          'tenantName', v_tenant.name,
          'tenantSlug', v_tenant.slug,
          'ownerName', COALESCE(NULLIF(btrim(COALESCE(v_tenant.owner_name, '')), ''), v_admin.name, v_tenant.name),
          'ownerEmail', COALESCE(NULLIF(btrim(COALESCE(v_tenant.owner_email, '')), ''), v_admin.email, ''),
          'ownerPhone', COALESCE(NULLIF(btrim(COALESCE(v_tenant.owner_phone, '')), ''), v_admin.phone, ''),
          'emailSentToday', v_email_sent,
          'whatsappSentToday', v_wa_sent,
          'alert', v_alert
        )
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'date', v_today_br,
    'alertEmailEnabled', COALESCE(v_cfg.alert_email_enabled, true),
    'alertWhatsappEnabled', COALESCE(v_cfg.alert_whatsapp_enabled, true),
    'alertSenderEmail', COALESCE(v_cfg.alert_sender_email, ''),
    'items', v_items
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tenants_pending_billing_alerts(uuid) TO authenticated, service_role;

-- 6. Daily Cron Job: 11:00 UTC (08:00 America/Sao_Paulo) invoking send-platform-billing-alerts Edge Function
DO $$
DECLARE
  v_jobid bigint;
BEGIN
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'alertar-vencimento-plataforma-diario' LIMIT 1;
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;
  PERFORM cron.schedule(
    'alertar-vencimento-plataforma-diario',
    '0 11 * * *',
    $cron$
    SELECT net.http_post(
      url := 'https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/send-platform-billing-alerts',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{"source":"pg_cron"}'::jsonb
    );
    $cron$
  );
END $$;

NOTIFY pgrst, 'reload schema';
