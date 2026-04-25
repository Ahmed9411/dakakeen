import { Router, type Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';
import { authenticate } from '../middleware/auth';
import type { AuthRequest } from '../types';

const router = Router();

// ── POST /api/reports ─────────────────────────────────────────────────────────
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { businessId, productId, reason } = req.body;

    if (!reason?.trim()) {
      res.status(400).json({ error: 'Reason is required' });
      return;
    }
    if (!businessId && !productId) {
      res.status(400).json({ error: 'Either businessId or productId is required' });
      return;
    }

    const { error } = await supabaseAdmin.from('reports').insert({
      user_id: req.user!.id,
      business_id: businessId ?? null,
      product_id: productId ?? null,
      reason: reason.trim(),
      status: 'pending',
    });
    if (error) throw error;
    res.status(201).json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
