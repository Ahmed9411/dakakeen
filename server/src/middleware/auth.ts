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

/** Authenticate + verify the user has role = 'admin'. */
export async function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await authenticate(req, res, async () => {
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
