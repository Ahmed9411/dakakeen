-- ============================================================
-- DAKAKEEN — Ensure storage buckets exist and are public
-- Safe to run multiple times (idempotent).
-- ============================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('product-images',   'product-images',   true),
  ('business-logos',   'business-logos',   true),
  ('business-covers',  'business-covers',  true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Allow authenticated users to upload to these buckets
DROP POLICY IF EXISTS "Authenticated users can upload product images"  ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload business logos"  ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload business covers" ON storage.objects;
DROP POLICY IF EXISTS "Public read on product images"  ON storage.objects;
DROP POLICY IF EXISTS "Public read on business logos"  ON storage.objects;
DROP POLICY IF EXISTS "Public read on business covers" ON storage.objects;

CREATE POLICY "Public read on product images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

CREATE POLICY "Public read on business logos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'business-logos');

CREATE POLICY "Public read on business covers"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'business-covers');

CREATE POLICY "Authenticated users can upload product images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'product-images' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can upload business logos"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'business-logos' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can upload business covers"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'business-covers' AND auth.role() = 'authenticated');
