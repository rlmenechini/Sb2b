-- ============================================================================
-- Split Payment Enum Migration (CARD_PIX & CARD_CARD)
-- Target DB ONLY: ppnjfawmeayynawqodkv
-- ============================================================================

ALTER TYPE public.payment_method ADD VALUE IF NOT EXISTS 'CARD_PIX';
ALTER TYPE public.payment_method ADD VALUE IF NOT EXISTS 'CARD_CARD';
