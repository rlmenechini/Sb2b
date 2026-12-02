-- ============================================================================
-- Bling V3 Automatic Stock Sync Migration (saldoVirtualTotal + Webhook + Cron)
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

ALTER TABLE public.bling_config
  ADD COLUMN IF NOT EXISTS stock_last_synced_at timestamptz,
  ADD COLUMN IF NOT EXISTS stock_sync_summary jsonb;

CREATE INDEX IF NOT EXISTS idx_products_tenant_sku_lower
  ON public.products (tenant_id, lower(sku))
  WHERE sku IS NOT NULL AND sku <> '';

-- Schedule automatic Bling stock sync every 10 minutes
DO $$
DECLARE
  v_jobid bigint;
BEGIN
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'sincronizar-estoque-bling';
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;

  PERFORM cron.schedule(
    'sincronizar-estoque-bling',
    '*/10 * * * *',
    $cron$
      SELECT net.http_post(
        url := 'https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/bling-sync-stock',
        headers := '{"Content-Type": "application/json", "Authorization": "Bearer sb_publishable_WwBEJgEAIdLna03VNofLkg_ppFnDl0N"}'::jsonb,
        body := '{}'::jsonb
      )
      WHERE EXISTS (
        SELECT 1
        FROM public.bling_config bc
        WHERE bc.enabled = true
          AND bc.access_token IS NOT NULL
      );
    $cron$
  );
END $$;
