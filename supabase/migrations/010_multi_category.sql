-- ============================================================
-- DAKAKEEN — Multi-category support for products
--
-- Adds a join table so a product can belong to many categories.
-- The legacy products.category_id column is kept as the "primary"
-- category for backward compatibility (fallback when no rows in
-- the join table exist for a product).
--
-- Safe to run multiple times.
-- ============================================================

-- ── Join table ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.product_categories (
  product_id  UUID  REFERENCES public.products(id)   ON DELETE CASCADE NOT NULL,
  category_id TEXT  REFERENCES public.categories(id) ON DELETE CASCADE NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (product_id, category_id)
);

CREATE INDEX IF NOT EXISTS product_categories_product_idx  ON public.product_categories(product_id);
CREATE INDEX IF NOT EXISTS product_categories_category_idx ON public.product_categories(category_id);

-- ── Backfill from existing single-category column ────────────────────────────
INSERT INTO public.product_categories (product_id, category_id)
SELECT id, category_id
FROM   public.products
WHERE  category_id IS NOT NULL
ON CONFLICT (product_id, category_id) DO NOTHING;

-- ── RLS ──────────────────────────────────────────────────────────────────────
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view product categories"   ON public.product_categories;
DROP POLICY IF EXISTS "Owners can manage product categories" ON public.product_categories;

-- Public read so the home / search / detail pages can show categories.
CREATE POLICY "Anyone can view product categories"
  ON public.product_categories FOR SELECT
  USING (true);

-- Owner of the product (or an admin) can insert/update/delete categories.
CREATE POLICY "Owners can manage product categories"
  ON public.product_categories FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      JOIN   public.businesses b ON b.id = p.business_id
      WHERE  p.id = product_categories.product_id
        AND (b.owner_id = auth.uid()
             OR EXISTS (SELECT 1 FROM public.profiles
                        WHERE id = auth.uid() AND role = 'admin'))
    )
  );

-- ── Realtime (so future filter UIs can subscribe if needed) ──────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE  pubname    = 'supabase_realtime'
      AND  schemaname = 'public'
      AND  tablename  = 'product_categories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.product_categories;
  END IF;
END $$;
