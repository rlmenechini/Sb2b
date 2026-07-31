-- ============================================================
-- ONBIO — WhatsApp Cron Job
-- Execute APÓS deploy das Edge Functions no Supabase
-- Substitua YOUR_PROJECT_REF e YOUR_SERVICE_ROLE_KEY
-- ============================================================

-- Habilita extensões necessárias (já ativas na maioria dos projetos Supabase)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove cron anterior se existir
SELECT cron.unschedule('run-notification-rules-daily')
  WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'run-notification-rules-daily'
  );

-- Cron: executa todo dia às 08:00 Brasília (11:00 UTC)
-- O motor avalia internamente se cada regra deve rodar hoje
SELECT cron.schedule(
  'run-notification-rules-daily',
  '0 11 * * *',
  $$
  SELECT net.http_post(
    url     := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/run-notification-rules',
    headers := jsonb_build_object(
      'Authorization', 'Bearer YOUR_SERVICE_ROLE_KEY',
      'Content-Type',  'application/json'
    ),
    body    := '{"mode": "cron"}'::jsonb
  );
  $$
);

-- Verifique que o job foi criado:
-- SELECT * FROM cron.job WHERE jobname = 'run-notification-rules-daily';

-- ============================================================
-- INSTRUÇÕES DE PREENCHIMENTO:
-- YOUR_PROJECT_REF  → Supabase > Settings > API > Project URL
--                     (ex: cnftwklhxknbrncezwgi)
-- YOUR_SERVICE_ROLE_KEY → Supabase > Settings > API > service_role key
-- ============================================================
