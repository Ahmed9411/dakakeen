/**
 * Admin allowlist — client side.
 *
 * Mirrors the public.admin_emails table seeded in migration 011.
 * The DB is the canonical source of truth (its trigger is what
 * actually grants or denies role='admin'); this constant exists
 * so the client can render or hide admin UI without an extra
 * round-trip.
 *
 * To add a new admin: insert a row into public.admin_emails AND
 * add the email here. Both are required.
 */
export const ADMIN_EMAILS: readonly string[] = [
  'nmerahmmed@gmail.com',
];

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}
