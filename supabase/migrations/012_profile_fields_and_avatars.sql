-- ============================================================
-- DAKAKEEN — Profile fields (city, bio) + avatars storage RLS
--
-- 1. Adds the two profile columns the edit screen now writes.
-- 2. Ensures the `avatars` storage bucket exists and is public-read.
-- 3. Adds owner-scoped RLS so only the authenticated user can
--    upload / overwrite / delete THEIR OWN avatar object. We key
--    on the first path segment, which the client uses as the
--    user id (`<uid>/avatar_<ts>.jpg`). Any other user's avatar
--    is read-only to the world but write-protected to the owner.
--
-- Idempotent — safe to re-run.
-- ============================================================

-- ── Profile columns ──────────────────────────────────────────────────────────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS bio  TEXT;

-- Light length constraint on bio so a malicious client can't blow up the row.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_bio_length_chk'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_bio_length_chk
      CHECK (bio IS NULL OR char_length(bio) <= 500);
  END IF;
END $$;

-- ── Bucket ───────────────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- ── Storage RLS for avatars ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "Public read on avatars"               ON storage.objects;
DROP POLICY IF EXISTS "Owners can upload their own avatar"   ON storage.objects;
DROP POLICY IF EXISTS "Owners can update their own avatar"   ON storage.objects;
DROP POLICY IF EXISTS "Owners can delete their own avatar"   ON storage.objects;

-- World-readable so other screens can render review/comment author avatars.
CREATE POLICY "Public read on avatars"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

-- Write paths gated on `<auth.uid()>/...` — the client must store avatars
-- under a folder named after the user id. Any object outside that prefix
-- is rejected at the database level.
CREATE POLICY "Owners can upload their own avatar"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Owners can update their own avatar"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Owners can delete their own avatar"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ── Realtime — make sure favorites + reviews fire postgres_changes ───────────
-- Reviews and favorites already added in migration 009; this is belt-and-
-- braces for environments that skipped that one.
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY['favorites', 'reviews']) LOOP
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
