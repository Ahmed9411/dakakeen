import type { Response, NextFunction } from 'express';
import { supabasePublic } from '../lib/supabase';
import type { AuthRequest } from '../types';

/** Require a valid Supabase JWT in the Authorization header. */
export async function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.headers.authorization?.replace('Bearer ', '').trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required — provide a Bearer token' });
    return;
  }

  const {
    data: { user },
    error,
  } = await supabasePublic.auth.getUser(token);

  if (error || !user) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  req.user = user;
  req.accessToken = token;
  next();
}

/** Attach user if token provided; continue even if not. */
export async function optionalAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.headers.authorization?.replace('Bearer ', '').trim();
  if (token) {
    const {
      data: { user },
    } = await supabasePublic.auth.getUser(token);
    if (user) {
      req.user = user;
      req.accessToken = token;
    }
  }
  next();
}

/**
 * Admin email allowlist — single source of truth on the server.
 *
 * Reads from ADMIN_EMAILS env var (comma-separated). Falls back to the
 * historical hardcoded admin so existing deploys keep working. Mirrors
 * the public.admin_emails table populated by migration 011.
 */
const ADMIN_EMAILS: readonly string[] = (process.env.ADMIN_EMAILS ?? 'nmerahmmed@gmail.com')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

/**
 * Authenticate + verify the caller is an admin.
 *
 * Requires BOTH:
 *   1. The authenticated user's email is on the server allowlist.
 *   2. The user's DB profile.role = 'admin'.
 *
 * The DB trigger added in migration 011 guarantees only allowlisted
 * emails can ever hold role='admin', so condition (2) is in practice
 * a consequence of (1). Checking both anyway is defence in depth: if
 * the trigger is ever disabled or a row is mutated by a service-role
 * caller in error, the email check still blocks the request.
 */
export async function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await authenticate(req, res, async () => {
    if (!isAdminEmail(req.user!.email)) {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }

    const { data: profile } = await supabasePublic
      .from('profiles')
      .select('role')
      .eq('id', req.user!.id)
      .single();

    if (profile?.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    next();
  });
}
