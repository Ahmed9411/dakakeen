-- ============================================================
-- DAKAKEEN — Set admin role for designated admin user
-- Safe to run multiple times (idempotent).
-- ============================================================

UPDATE public.profiles
SET role = 'admin'
WHERE email = 'nmerahmmed@gmail.com'
  AND role <> 'admin';
