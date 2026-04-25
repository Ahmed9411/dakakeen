-- ============================================================
-- DAKAKEEN — Analytics Tracking
-- Adds view_count and whatsapp_click_count to businesses.
-- Adds push_tokens table for push notifications.
-- Safe to run on existing production DB — fully idempotent.
-- ============================================================

-- ── 1. Analytics columns on businesses ───────────────────────────────────────

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS view_count            BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS whatsapp_click_count  BIGINT NOT NULL DEFAULT 0;

-- ── 2. Increment functions (security definer so anon can call them) ───────────

CREATE OR REPLACE FUNCTION public.increment_business_view(p_business_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.businesses
  SET view_count = view_count + 1
  WHERE id = p_business_id AND is_approved = TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_whatsapp_click(p_business_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.businesses
  SET whatsapp_click_count = whatsapp_click_count + 1
  WHERE id = p_business_id AND is_approved = TRUE;
END;
$$;

-- ── 3. Push tokens table ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.push_tokens (
  id         UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES auth.users(id)  ON DELETE CASCADE,
  token      TEXT        NOT NULL,
  platform   TEXT        NOT NULL DEFAULT 'unknown', -- 'ios' | 'android' | 'unknown'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, token)
);

CREATE INDEX IF NOT EXISTS push_tokens_user_id_idx ON public.push_tokens (user_id);

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own push tokens" ON public.push_tokens;
CREATE POLICY "Users can manage their own push tokens"
  ON public.push_tokens
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Allow service role (admin) to read all tokens for sending notifications
DROP POLICY IF EXISTS "Service role can read all push tokens" ON public.push_tokens;
CREATE POLICY "Service role can read all push tokens"
  ON public.push_tokens FOR SELECT
  USING (true);
