-- ==============================================================================
-- Migration: Super Admin Tenant Payment History RPCs
-- Target DB: ppnjfawmeayynawqodkv
-- ==============================================================================

-- 1. Fetch complete payment/billing history for a specific tenant (SUPER_ADMIN only)
CREATE OR REPLACE FUNCTION public.super_admin_get_tenant_payment_history(
  p_tenant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant record;
  v_total_paid numeric := 0;
  v_total_pending numeric := 0;
  v_total_cancelled numeric := 0;
  v_paid_count integer := 0;
  v_pending_count integer := 0;
  v_cancelled_count integer := 0;
  v_last_paid_at timestamptz;
  v_items jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  SELECT id, name, slug, next_due_date, database_cost_amount
    INTO v_tenant
    FROM public.tenants
   WHERE id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente não encontrado.';
  END IF;

  SELECT
    COALESCE(SUM(i.total_amount) FILTER (WHERE i.status = 'PAID'), 0),
    COALESCE(SUM(i.total_amount) FILTER (WHERE i.status = 'PENDING'), 0),
    COALESCE(SUM(i.total_amount) FILTER (WHERE i.status = 'CANCELLED'), 0),
    COUNT(*) FILTER (WHERE i.status = 'PAID'),
    COUNT(*) FILTER (WHERE i.status = 'PENDING'),
    COUNT(*) FILTER (WHERE i.status = 'CANCELLED'),
    MAX(i.paid_at) FILTER (WHERE i.status = 'PAID')
  INTO
    v_total_paid, v_total_pending, v_total_cancelled,
    v_paid_count, v_pending_count, v_cancelled_count, v_last_paid_at
  FROM public.platform_billing_invoices i
  WHERE i.tenant_id = p_tenant_id;

  SELECT COALESCE(jsonb_agg(row_to_json(hist)), '[]'::jsonb)
  INTO v_items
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
      i.orders_count AS "ordersCount",
      i.retentions_count AS "retentionsCount",
      i.status,
      i.pix_key AS "pixKey",
      i.bank_name AS "bankName",
      i.beneficiary_name AS "beneficiaryName",
      i.created_at AS "createdAt",
      COALESCE(i.paid_at, w.processed_at) AS "paidAt",
      w.invoice_url AS "receiptUrl",
      w.reject_reason AS "rejectReason"
    FROM public.platform_billing_invoices i
    LEFT JOIN public.withdrawal_requests w ON w.id = i.withdrawal_request_id
    WHERE i.tenant_id = p_tenant_id
    ORDER BY i.due_date DESC, i.created_at DESC
    LIMIT 100
  ) hist;

  RETURN jsonb_build_object(
    'tenantId', v_tenant.id,
    'tenantName', v_tenant.name,
    'nextDueDate', v_tenant.next_due_date,
    'totalPaid', v_total_paid,
    'totalPending', v_total_pending,
    'totalCancelled', v_total_cancelled,
    'paidCount', v_paid_count,
    'pendingCount', v_pending_count,
    'cancelledCount', v_cancelled_count,
    'lastPaidAt', v_last_paid_at,
    'items', v_items
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.super_admin_get_tenant_payment_history(uuid) TO authenticated, service_role;

-- 2. Mark a pending platform invoice as PAID or CANCELLED directly from Master Panel
CREATE OR REPLACE FUNCTION public.super_admin_update_billing_invoice_status(
  p_invoice_id uuid,
  p_status text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv record;
  v_clean_status text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas SUPER_ADMIN.';
  END IF;

  v_clean_status := upper(btrim(COALESCE(p_status, '')));
  IF v_clean_status NOT IN ('PAID', 'CANCELLED') THEN
    RAISE EXCEPTION 'Status inválido: use PAID ou CANCELLED.';
  END IF;

  SELECT * INTO v_inv
    FROM public.platform_billing_invoices
   WHERE id = p_invoice_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cobrança não encontrada.';
  END IF;

  IF v_inv.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Apenas cobranças pendentes podem ser alteradas (status atual: %).', v_inv.status;
  END IF;

  IF v_inv.withdrawal_request_id IS NOT NULL THEN
    -- Updating withdrawal_requests triggers trg_withdrawal_sync_platform_billing automatically!
    UPDATE public.withdrawal_requests
       SET status = CASE WHEN v_clean_status = 'PAID' THEN 'APPROVED' ELSE 'REJECTED' END,
           processed_at = NOW(),
           reject_reason = CASE WHEN v_clean_status = 'CANCELLED' THEN COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'Cancelado pelo Super Admin') ELSE NULL END,
           updated_at = NOW()
     WHERE id = v_inv.withdrawal_request_id;
  ELSE
    UPDATE public.platform_billing_invoices
       SET status = v_clean_status,
           paid_at = CASE WHEN v_clean_status = 'PAID' THEN NOW() ELSE NULL END
     WHERE id = p_invoice_id;

    IF v_clean_status = 'CANCELLED' THEN
      UPDATE public.orders SET platform_billing_id = NULL WHERE platform_billing_id = p_invoice_id;
      UPDATE public.platform_commission_retentions SET platform_billing_id = NULL WHERE platform_billing_id = p_invoice_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'invoice_id', p_invoice_id,
    'status', v_clean_status,
    'tenant_id', v_inv.tenant_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.super_admin_update_billing_invoice_status(uuid, text, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
