-- ============================================================
-- DAKAKEEN — Open Store for All Users
-- Every user can create a store. Role auto-upgrades to
-- 'business_owner' on first business insert.
-- Safe to run on existing databases (idempotent).
-- ============================================================

-- ── 1. Auto-upgrade role when a business is created ──────────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_business()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Upgrade owner's role to 'business_owner' unless they are already an admin.
  UPDATE public.profiles
  SET    role = 'business_owner'
  WHERE  id   = NEW.owner_id
    AND  role NOT IN ('admin', 'business_owner');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_business_created ON public.businesses;
CREATE TRIGGER on_business_created
  AFTER INSERT ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_business();

-- ── 2. Allow any authenticated user to insert a business ─────────────────────
-- (The existing RLS only allowed business_owners; now every authenticated
--  user can insert. The trigger above upgrades them immediately after.)
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  -- Drop old restrictive insert policy if it exists
  DROP POLICY IF EXISTS "Business owners can insert businesses" ON public.businesses;
  DROP POLICY IF EXISTS "Authenticated users can create businesses" ON public.businesses;
END $$;

-- Any authenticated user can create ONE business (one-per-user enforced in server logic)
CREATE POLICY "Authenticated users can create businesses"
  ON public.businesses
  FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

-- Owners can update their own business
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'businesses' AND policyname = 'Owners can update own business'
  ) THEN
    CREATE POLICY "Owners can update own business"
      ON public.businesses
      FOR UPDATE
      USING (auth.uid() = owner_id);
  END IF;
END $$;
