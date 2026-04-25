-- ============================================================
-- Migration 001: Add promotion fields to businesses
-- Run this in your Supabase SQL Editor
-- ============================================================

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS promotion_text TEXT,
  ADD COLUMN IF NOT EXISTS promotion_expires_at TIMESTAMPTZ;

-- Index to quickly find businesses with active promotions
CREATE INDEX IF NOT EXISTS businesses_promotion_idx
  ON public.businesses (promotion_expires_at)
  WHERE promotion_text IS NOT NULL;
