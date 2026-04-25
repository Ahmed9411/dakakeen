-- ============================================================
-- DAKAKEEN — Real-time + display-name improvements
-- 1. Backfill profiles where full_name is null / empty / literal
--    'User' → use the email prefix instead.
-- 2. Update handle_new_user() so future signups derive full_name
--    from email when no metadata is provided.
-- 3. Add product_comments, comment_likes, reviews, favorites and
--    businesses tables to the supabase_realtime publication so
--    postgres_changes subscriptions actually fire.
-- Safe to run multiple times.
-- ============================================================

-- ── 1. Backfill bad / generic display names ──────────────────────────────────
UPDATE public.profiles
SET    full_name = split_part(email, '@', 1)
WHERE  (full_name IS NULL OR full_name = '' OR full_name = 'User')
  AND  email IS NOT NULL
  AND  email <> '';

-- ── 2. Replace the trigger to use email prefix as the fallback ───────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      split_part(NEW.email, '@', 1),
      'Anonymous'
    ),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'role', 'customer')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ── 3. Enable realtime publication for the tables we subscribe to ────────────
DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN
    SELECT unnest(ARRAY[
      'product_comments',
      'comment_likes',
      'reviews',
      'favorites',
      'businesses'
    ])
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE  pubname    = 'supabase_realtime'
        AND  schemaname = 'public'
        AND  tablename  = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
