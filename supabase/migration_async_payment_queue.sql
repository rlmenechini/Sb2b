-- ============================================================================
-- Async Payment Queue Architecture Migration (Multi-Tenant + Split + Reconciler)
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

-- 1. Evolve public.payment_queue with production queue-control columns
ALTER TABLE public.payment_queue
  ADD COLUMN IF NOT EXISTS job_type text NOT NULL DEFAULT 'SINGLE',
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS priority smallint NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS max_retries smallint NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS locked_by text,
  ADD COLUMN IF NOT EXISTS result jsonb,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

DO $$ BEGIN
  ALTER TABLE public.payment_queue
    ADD CONSTRAINT payment_queue_job_type_check
    CHECK (job_type IN ('SINGLE', 'SPLIT'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Guarantee at most 1 active (PENDING or PROCESSING) job per order_id
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_queue_active_order
  ON public.payment_queue (order_id)
  WHERE status IN ('PENDING'::public.payment_job_status, 'PROCESSING'::public.payment_job_status);

CREATE INDEX IF NOT EXISTS idx_payment_queue_claim
  ON public.payment_queue (priority ASC, created_at ASC)
  WHERE status = 'PENDING'::public.payment_job_status;

CREATE INDEX IF NOT EXISTS idx_payment_queue_stale_processing
  ON public.payment_queue (locked_at)
  WHERE status = 'PROCESSING'::public.payment_job_status;

CREATE INDEX IF NOT EXISTS idx_payment_queue_tenant_created
  ON public.payment_queue (tenant_id, created_at DESC);

-- 2. Atomic batch-claim RPC with FOR UPDATE SKIP LOCKED + stale lock recovery
CREATE OR REPLACE FUNCTION public.claim_payment_jobs(
  p_batch_size integer DEFAULT 10,
  p_worker_id text DEFAULT 'payment-worker',
  p_job_id uuid DEFAULT NULL
)
RETURNS SETOF public.payment_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 2a. Recover orphan jobs stuck in PROCESSING for > 60 seconds
  UPDATE public.payment_queue
  SET
    status = CASE
      WHEN retry_count < COALESCE(max_retries, 3) THEN 'PENDING'::public.payment_job_status
      ELSE 'FAILED'::public.payment_job_status
    END,
    retry_count = retry_count + 1,
    next_retry_at = CASE
      WHEN retry_count < COALESCE(max_retries, 3) THEN NOW()
      ELSE next_retry_at
    END,
    locked_at = NULL,
    locked_by = NULL,
    error_log = COALESCE(error_log || E'\n', '') || 'Worker timeout (>60s) — job recovered automatically',
    updated_at = NOW()
  WHERE status = 'PROCESSING'::public.payment_job_status
    AND COALESCE(locked_at, updated_at) < NOW() - INTERVAL '60 seconds';

  -- 2b. Claim up to p_batch_size ready PENDING jobs atomically
  RETURN QUERY
  WITH picked AS (
    SELECT q.id
    FROM public.payment_queue q
    WHERE q.status = 'PENDING'::public.payment_job_status
      AND (q.next_retry_at IS NULL OR q.next_retry_at <= NOW())
      AND (p_job_id IS NULL OR q.id = p_job_id)
    ORDER BY q.priority ASC, q.created_at ASC
    LIMIT GREATEST(1, LEAST(COALESCE(p_batch_size, 10), 25))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.payment_queue q
  SET
    status = 'PROCESSING'::public.payment_job_status,
    locked_at = NOW(),
    locked_by = p_worker_id,
    updated_at = NOW()
  FROM picked
  WHERE q.id = picked.id
  RETURNING q.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_payment_jobs(integer, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_payment_jobs(integer, text, uuid) TO service_role;

-- 3. Safe polling RPC for Checkout (never exposes sensitive card tokens in payload)
CREATE OR REPLACE FUNCTION public.get_payment_job_status(p_job_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.payment_queue%ROWTYPE;
BEGIN
  SELECT * INTO v_job
  FROM public.payment_queue
  WHERE id = p_job_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_job.id,
    'orderId', v_job.order_id,
    'jobType', v_job.job_type,
    'paymentMethod', v_job.payment_method,
    'amount', v_job.amount,
    'status', v_job.status,
    'retryCount', v_job.retry_count,
    'maxRetries', v_job.max_retries,
    'result', v_job.result,
    'errorLog', v_job.error_log,
    'createdAt', v_job.created_at,
    'updatedAt', v_job.updated_at,
    'completedAt', v_job.completed_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_payment_job_status(uuid) TO anon, authenticated, service_role;

-- 4. Admin RPC to manually requeue a failed/stuck job for their own tenant
CREATE OR REPLACE FUNCTION public.requeue_payment_job(p_job_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role text;
  v_caller_tenant uuid;
  v_job public.payment_queue%ROWTYPE;
BEGIN
  SELECT role::text, tenant_id INTO v_caller_role, v_caller_tenant
  FROM public.users
  WHERE auth_id = auth.uid()
  LIMIT 1;

  IF v_caller_role NOT IN ('ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores podem reprocessar a fila.';
  END IF;

  SELECT * INTO v_job FROM public.payment_queue WHERE id = p_job_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Job não encontrado.';
  END IF;

  IF v_caller_role <> 'SUPER_ADMIN' AND v_job.tenant_id <> v_caller_tenant THEN
    RAISE EXCEPTION 'Acesso negado: job pertence a outra empresa.';
  END IF;

  UPDATE public.payment_queue
  SET
    status = 'PENDING'::public.payment_job_status,
    retry_count = 0,
    next_retry_at = NOW(),
    locked_at = NULL,
    locked_by = NULL,
    error_log = NULL,
    updated_at = NOW()
  WHERE id = p_job_id;

  RETURN jsonb_build_object('ok', true, 'jobId', p_job_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.requeue_payment_job(uuid) TO authenticated, service_role;

-- 5. Protect auto_cancel_pending_orders() so it NEVER cancels orders still active in payment_queue
CREATE OR REPLACE FUNCTION public.auto_cancel_pending_orders()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_order RECORD;
    v_item RECORD;
BEGIN
    FOR v_order IN
        SELECT o.id
        FROM public.orders o
        WHERE o.status = 'PENDING'
          AND o.created_at < NOW() - INTERVAL '24 hours'
          AND NOT EXISTS (
            SELECT 1 FROM public.payment_queue pq
            WHERE pq.order_id = o.id
              AND pq.status IN ('PENDING'::public.payment_job_status, 'PROCESSING'::public.payment_job_status)
          )
    LOOP
        FOR v_item IN
            SELECT product_id, quantity
            FROM public.order_items
            WHERE order_id = v_order.id
        LOOP
            IF v_item.product_id IS NOT NULL AND v_item.quantity IS NOT NULL THEN
                UPDATE public.products
                SET stock = stock + v_item.quantity
                WHERE id::text = v_item.product_id;
            END IF;
        END LOOP;

        UPDATE public.orders
        SET status = 'CANCELLED'
        WHERE id = v_order.id;
    END LOOP;
END;
$function$;

-- 6. Update pg_cron schedules: batch queue drainer + 2-min reconciler
DO $$
DECLARE
  v_jobid bigint;
BEGIN
  -- Remove legacy row-by-row retry cron if present
  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'processar-retentativas-pagamento';
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;

  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'processar-fila-pagamentos';
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;

  PERFORM cron.schedule(
    'processar-fila-pagamentos',
    '* * * * *',
    $cron$
      SELECT net.http_post(
        url := 'https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/payment-worker',
        headers := '{"Content-Type": "application/json", "Authorization": "Bearer sb_publishable_WwBEJgEAIdLna03VNofLkg_ppFnDl0N"}'::jsonb,
        body := '{"mode": "BATCH", "batchSize": 10}'::jsonb
      )
      WHERE EXISTS (
        SELECT 1 FROM public.payment_queue
        WHERE (status = 'PENDING'::public.payment_job_status AND (next_retry_at IS NULL OR next_retry_at <= NOW()))
           OR (status = 'PROCESSING'::public.payment_job_status AND COALESCE(locked_at, updated_at) < NOW() - INTERVAL '60 seconds')
      );
    $cron$
  );

  SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = 'reconciliar-pagamentos-mp';
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.unschedule(v_jobid);
  END IF;

  PERFORM cron.schedule(
    'reconciliar-pagamentos-mp',
    '*/2 * * * *',
    $cron$
      SELECT net.http_post(
        url := 'https://ppnjfawmeayynawqodkv.supabase.co/functions/v1/reconcile-payments',
        headers := '{"Content-Type": "application/json", "Authorization": "Bearer sb_publishable_WwBEJgEAIdLna03VNofLkg_ppFnDl0N"}'::jsonb,
        body := '{"limit": 30}'::jsonb
      )
      WHERE EXISTS (
        SELECT 1 FROM public.orders
        WHERE status = 'PENDING'
          AND created_at < NOW() - INTERVAL '2 minutes'
          AND created_at > NOW() - INTERVAL '24 hours'
          AND payment_method IN ('PIX', 'CARD', 'MERCADO_PAGO', 'CARD_PIX', 'CARD_CARD')
      );
    $cron$
  );
END $$;
