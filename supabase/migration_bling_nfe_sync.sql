-- ============================================================================
-- Bling V3 NF-e Sync Migration (PDF, XML, Chave de Acesso, Numero, Serie)
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS invoice_xml_url text,
  ADD COLUMN IF NOT EXISTS invoice_number text,
  ADD COLUMN IF NOT EXISTS invoice_series text,
  ADD COLUMN IF NOT EXISTS invoice_key text,
  ADD COLUMN IF NOT EXISTS invoice_bling_id text,
  ADD COLUMN IF NOT EXISTS invoice_issued_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_invoice_pending
  ON public.orders (tenant_id, created_at DESC)
  WHERE invoice_url IS NULL
    AND status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED');

CREATE INDEX IF NOT EXISTS idx_orders_invoice_key
  ON public.orders (invoice_key)
  WHERE invoice_key IS NOT NULL;

-- Schedule automatic Bling NF-e polling every 10 minutes (only runs when enabled & orders lack NF-e)
DO $$
DECLARE
  v_jobid bigint;
BEGIN
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'sincronizar-nfe-bling';
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;

  PERFORM cron.schedule(
    'sincronizar-nfe-bling',
    '*/10 * * * *',
    $cron$
      SELECT net.http_post(
        url := 'https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/bling-sync-invoices',
        headers := '{"Content-Type": "application/json", "Authorization": "Bearer sb_publishable_WwBEJgEAIdLna03VNofLkg_ppFnDl0N"}'::jsonb,
        body := '{"limit": 25}'::jsonb
      )
      WHERE EXISTS (
        SELECT 1
        FROM public.bling_config bc
        JOIN public.orders o ON o.tenant_id = bc.tenant_id
        WHERE bc.enabled = true
          AND bc.access_token IS NOT NULL
          AND o.invoice_url IS NULL
          AND o.status IN ('APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'SHIPPED', 'DELIVERED')
          AND o.created_at > NOW() - INTERVAL '30 days'
      );
    $cron$
  );
END $$;
