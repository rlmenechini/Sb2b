-- Production migration: product flags for adhesion kits / marketing kits / one-time purchase
-- Safe to run multiple times (idempotent).

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_marketing_kit     BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_one_time_purchase BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_adhesion_kit      BOOLEAN NOT NULL DEFAULT false;

-- Keep the legacy default kit visible on pre-registration
UPDATE public.products SET is_adhesion_kit = true WHERE id = 'p_kit_adesao';

-- Speeds up the pre-registration kit lookup
CREATE INDEX IF NOT EXISTS idx_products_is_adhesion_kit
  ON public.products (is_adhesion_kit) WHERE is_adhesion_kit = true;

-- Refresh PostgREST schema cache so the API sees the new columns immediately
NOTIFY pgrst, 'reload schema';
