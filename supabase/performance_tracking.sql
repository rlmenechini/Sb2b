-- ============================================================
-- PERFORMANCE TRACKING — Rastreamento de Performance de Metas
-- Executar no Supabase SQL Editor
-- ============================================================

-- 1. Tabela principal de rastreamento
CREATE TABLE IF NOT EXISTS public.performance_tracking (
  id                 text PRIMARY KEY DEFAULT 'pt_' || replace(gen_random_uuid()::text, '-', ''),
  user_id            text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  year               int  NOT NULL,
  month              int  NOT NULL CHECK (month BETWEEN 1 AND 12),
  personal_sales     numeric DEFAULT 0,
  personal_goal      numeric DEFAULT 0,
  team_sales         numeric DEFAULT 0,
  team_goal          numeric DEFAULT 0,
  missed_personal    boolean DEFAULT false,
  missed_team        boolean DEFAULT false,
  consecutive_misses int  DEFAULT 0,
  flagged_at         timestamptz,
  resolved_at        timestamptz,
  resolved_by        text,
  created_at         timestamptz DEFAULT now(),
  updated_at         timestamptz DEFAULT now(),
  UNIQUE (user_id, year, month)
);

-- 2. Índices de performance
CREATE INDEX IF NOT EXISTS idx_perf_user      ON public.performance_tracking(user_id);
CREATE INDEX IF NOT EXISTS idx_perf_year_month ON public.performance_tracking(year, month);
CREATE INDEX IF NOT EXISTS idx_perf_flagged   ON public.performance_tracking(flagged_at) WHERE flagged_at IS NOT NULL;

-- 3. RLS
ALTER TABLE public.performance_tracking ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_all_perf" ON public.performance_tracking;
CREATE POLICY "admin_all_perf" ON public.performance_tracking USING (true) WITH CHECK (true);

-- 4. Adicionar limiares de performance por cargo ao app_settings (se não existirem)
-- Executar apenas se a linha 'default' já existir
UPDATE public.app_settings
SET rules = rules || jsonb_build_object(
  'PERFORMANCE_THRESHOLD_AFFILIATE',        3,
  'PERFORMANCE_THRESHOLD_MANAGER',          3,
  'PERFORMANCE_THRESHOLD_SUPERVISORA',      3,
  'PERFORMANCE_THRESHOLD_EMBAIXADORA',      4,
  'PERFORMANCE_THRESHOLD_DIRETORA_EXECUTIVA', 4
)
WHERE id = 'default'
  AND NOT (rules ? 'PERFORMANCE_THRESHOLD_AFFILIATE');

SELECT 'performance_tracking criada com sucesso!' as resultado;
