-- ============================================================
-- SUPABASE CRON JOB - Sync Order Tracking Status Automatically
-- Run this in: Supabase Dashboard → SQL Editor
-- ============================================================

-- 1. Enable pg_cron and pg_net extensions (if not already enabled)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 2. Create the cron job to sync order tracking every 4 hours
SELECT cron.schedule(
  'sync-order-tracking-job',        -- Job name (unique)
  '0 */4 * * *',                    -- Every 4 hours
  $$
  SELECT net.http_post(
    url     := 'https://kvidtdqphevzxbpbkadq.supabase.co/functions/v1/sync-order-tracking',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2aWR0ZHFwaGV2enhicGJrYWRxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3MzMyMTcsImV4cCI6MjA4NjMwOTIxN30.KFT6tRunlVxwfs1K-qvkSa0YgWJ68ED4sT2dzzM0r2s"}'::jsonb,
    body    := '{}'::jsonb
  ) AS request_id;
  $$
);

-- 3. Verify the cron job was created
SELECT jobid, jobname, schedule, command FROM cron.job WHERE jobname = 'sync-order-tracking-job';

-- ============================================================
-- OPTIONAL: Run sync immediately (test)
-- ============================================================
-- SELECT net.http_post(
--   url     := 'https://kvidtdqphevzxbpbkadq.supabase.co/functions/v1/sync-order-tracking',
--   headers := '{"Content-Type": "application/json"}'::jsonb,
--   body    := '{}'::jsonb
-- );

-- ============================================================
-- To REMOVE the cron job later:
-- SELECT cron.unschedule('sync-order-tracking-job');
-- ============================================================
