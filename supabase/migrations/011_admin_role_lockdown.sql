-- ============================================================
-- DAKAKEEN — Admin role lockdown
--
-- Closes the privilege-escalation hole where any signed-in user
-- could `UPDATE profiles SET role = 'admin' WHERE id = auth.uid()`
-- and then access admin-only RLS-gated tables.
--
-- After this migration:
--   • `role` is constrained to ('customer','business_owner','admin').
--   • A row in `public.admin_emails` is the SINGLE source of truth
--     for who may hold role='admin'.
--   • The signup trigger sanitises any role smuggled through
--     auth metadata — only customer/business_owner can be chosen
--     by the client, and 'admin' is only assigned automatically
--     when the email is in admin_emails.
--   • A BEFORE-UPDATE trigger blocks any non-service caller from
--     setting role='admin' or stripping admin from a row.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

-- ── Allow-listed admin emails ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_emails (
  email      TEXT        PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.admin_emails (email)
VALUES ('nmerahmmed@gmail.com')
ON CONFLICT (email) DO NOTHING;

ALTER TABLE public.admin_emails ENABLE ROW LEVEL SECURITY;

-- Nobody (including authenticated users) can read or write this table via
-- the API. Only the service role / SECURITY DEFINER triggers see it.
DROP POLICY IF EXISTS "admin_emails no public access" ON public.admin_emails;
CREATE POLICY "admin_emails no public access"
  ON public.admin_emails FOR ALL
  USING (false)
  WITH CHECK (false);

-- ── Role enum constraint ─────────────────────────────────────────────────────
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
  ADD  CONSTRAINT profiles_role_check
       CHECK (role IN ('customer', 'business_owner', 'admin'));

-- ── handle_new_user — sanitise role on signup ────────────────────────────────
-- The client passes role via auth metadata. We trust ONLY 'customer' or
-- 'business_owner'; anything else (including 'admin') is rewritten to
-- 'customer'. Email-based admin promotion happens via the admin_emails
-- table, NOT via metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  meta_role TEXT;
  safe_role TEXT;
BEGIN
  meta_role := NEW.raw_user_meta_data->>'role';

  IF EXISTS (SELECT 1 FROM public.admin_emails WHERE email = NEW.email) THEN
    safe_role := 'admin';
  ELSIF meta_role IN ('customer', 'business_owner') THEN
    safe_role := meta_role;
  ELSE
    safe_role := 'customer';
  END IF;

  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      split_part(NEW.email, '@', 1),
      'Anonymous'
    ),
    NEW.email,
    safe_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ── enforce_role_policy — block self-promotion to admin ──────────────────────
-- Runs as SECURITY INVOKER (default) so we can read auth.uid() — service-role
-- callers (server using service key, or SECURITY DEFINER triggers like
-- handle_new_business) have a NULL auth.uid() and bypass these checks.
CREATE OR REPLACE FUNCTION public.enforce_role_policy()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Service role / internal triggers: skip. They are the only callers
  -- allowed to grant or revoke admin.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Block any client-initiated promotion to admin.
  IF NEW.role = 'admin' AND OLD.role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Forbidden: admin role cannot be self-assigned';
  END IF;

  -- Block any client-initiated demotion of an admin.
  IF OLD.role = 'admin' AND NEW.role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Forbidden: admin role cannot be self-removed';
  END IF;

  -- Block tampering with the email column (it's keyed to admin_emails).
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Forbidden: email cannot be changed via profiles';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_enforce_role_policy ON public.profiles;
CREATE TRIGGER profiles_enforce_role_policy
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_role_policy();

-- ── Sync existing rows with the allowlist ────────────────────────────────────
-- Promote any allowlisted emails that aren't yet admin, and demote anyone
-- who currently has role='admin' but is NOT on the allowlist (cleanup of
-- any prior self-promotion).
UPDATE public.profiles p
SET    role = 'admin'
WHERE  EXISTS (SELECT 1 FROM public.admin_emails a WHERE a.email = p.email)
  AND  p.role <> 'admin';

UPDATE public.profiles p
SET    role = 'customer'
WHERE  p.role = 'admin'
  AND  NOT EXISTS (SELECT 1 FROM public.admin_emails a WHERE a.email = p.email);
