-- ============================================================
-- DAKAKEEN — MVP Features Migration
-- Paste into Supabase SQL Editor and click Run.
-- Safe on existing production DB — fully idempotent.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. PROMOTIONS — new columns on businesses
-- ============================================================
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS promotion_text       TEXT,
  ADD COLUMN IF NOT EXISTS promotion_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS businesses_promotion_idx
  ON public.businesses (promotion_expires_at)
  WHERE promotion_text IS NOT NULL;

-- ============================================================
-- 2. REVIEWS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.reviews (
  id          UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id     UUID        NOT NULL REFERENCES public.profiles(id)   ON DELETE CASCADE,
  business_id UUID        NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  rating      INT         NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  is_approved BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, business_id)
);

CREATE INDEX IF NOT EXISTS reviews_business_id_idx ON public.reviews (business_id);
CREATE INDEX IF NOT EXISTS reviews_user_id_idx     ON public.reviews (user_id);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "Approved reviews are viewable by everyone" ON public.reviews;
  DROP POLICY IF EXISTS "Authenticated users can create reviews"    ON public.reviews;
  DROP POLICY IF EXISTS "Users can update their own reviews"        ON public.reviews;
  DROP POLICY IF EXISTS "Users can delete their own reviews"        ON public.reviews;
END $$;

CREATE POLICY "Approved reviews are viewable by everyone"
  ON public.reviews FOR SELECT USING (is_approved = TRUE);

CREATE POLICY "Authenticated users can create reviews"
  ON public.reviews FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own reviews"
  ON public.reviews FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own reviews"
  ON public.reviews FOR DELETE USING (auth.uid() = user_id);

-- ============================================================
-- 3. RATING TRIGGER (auto-recalculates on every review change)
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_business_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_id UUID;
BEGIN
  target_id := COALESCE(NEW.business_id, OLD.business_id);

  UPDATE public.businesses
  SET
    rating = COALESCE((
      SELECT AVG(rating)::DECIMAL(3,2)
      FROM   public.reviews
      WHERE  business_id = target_id AND is_approved = TRUE
    ), 0),
    review_count = (
      SELECT COUNT(*)
      FROM   public.reviews
      WHERE  business_id = target_id AND is_approved = TRUE
    )
  WHERE id = target_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS on_review_change ON public.reviews;
CREATE TRIGGER on_review_change
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.update_business_rating();

-- ============================================================
-- 4. REPORTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.reports (
  id          UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id     UUID        NOT NULL REFERENCES public.profiles(id)   ON DELETE CASCADE,
  business_id UUID        REFERENCES public.businesses(id) ON DELETE SET NULL,
  product_id  UUID        REFERENCES public.products(id)   ON DELETE SET NULL,
  reason      TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'reviewed', 'dismissed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reports_target_check CHECK (
    business_id IS NOT NULL OR product_id IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS reports_status_idx      ON public.reports (status);
CREATE INDEX IF NOT EXISTS reports_business_id_idx ON public.reports (business_id);
CREATE INDEX IF NOT EXISTS reports_user_id_idx     ON public.reports (user_id);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  DROP POLICY IF EXISTS "Users can create reports"    ON public.reports;
  DROP POLICY IF EXISTS "Admins can view all reports" ON public.reports;
  DROP POLICY IF EXISTS "Admins can update reports"   ON public.reports;
END $$;

CREATE POLICY "Users can create reports"
  ON public.reports FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all reports"
  ON public.reports FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  ));

CREATE POLICY "Admins can update reports"
  ON public.reports FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  ));

-- ============================================================
-- 5. VIEWS  (drop first — CREATE OR REPLACE cannot reorder
--    columns when b.* now includes the new promotion columns)
-- ============================================================
DROP VIEW IF EXISTS public.products_with_details   CASCADE;
DROP VIEW IF EXISTS public.businesses_with_category CASCADE;

CREATE VIEW public.businesses_with_category AS
SELECT
  b.*,
  c.name    AS category_name,
  c.name_ar AS category_name_ar,
  c.icon    AS category_icon,
  c.color   AS category_color
FROM  public.businesses b
LEFT  JOIN public.categories c ON c.id = b.category_id
WHERE b.is_approved = TRUE;

CREATE VIEW public.products_with_details AS
SELECT
  p.*,
  b.shop_name,
  b.city       AS business_city,
  b.country    AS business_country,
  b.logo_url   AS business_logo,
  b.whatsapp   AS business_whatsapp,
  c.name       AS category_name,
  c.icon       AS category_icon
FROM  public.products p
JOIN  public.businesses b ON b.id = p.business_id
LEFT  JOIN public.categories c ON c.id = p.category_id
WHERE p.is_approved = TRUE
  AND b.is_approved = TRUE;

-- ============================================================
-- 6. NEARBY BUSINESSES FUNCTION (Haversine distance sort)
-- ============================================================
CREATE OR REPLACE FUNCTION public.businesses_nearby(
  p_lat   FLOAT8,
  p_lng   FLOAT8,
  p_limit INT DEFAULT 10
)
RETURNS SETOF public.businesses
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM   public.businesses
  WHERE  is_approved = TRUE
    AND  latitude    IS NOT NULL
    AND  longitude   IS NOT NULL
    AND  latitude  BETWEEN p_lat - 0.5 AND p_lat + 0.5
    AND  longitude BETWEEN p_lng - 0.5 AND p_lng + 0.5
  ORDER BY (
    6371 * 2 * ASIN(SQRT(
      POWER(SIN(RADIANS((latitude  - p_lat) / 2)), 2) +
      COS(RADIANS(p_lat)) * COS(RADIANS(latitude)) *
      POWER(SIN(RADIANS((longitude - p_lng) / 2)), 2)
    ))
  )
  LIMIT p_limit;
$$;
