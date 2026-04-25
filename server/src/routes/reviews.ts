import { Router, type Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';
import { authenticate } from '../middleware/auth';
import type { AuthRequest } from '../types';

const router = Router();

// ── GET /api/reviews/:businessId ─────────────────────────────────────────────
router.get('/:businessId', async (req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('reviews')
      .select('*, profiles(full_name, avatar_url)')
      .eq('business_id', req.params.businessId)
      .eq('is_approved', true)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    res.json({ data: data ?? [] });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── POST /api/reviews ─────────────────────────────────────────────────────────
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { businessId, rating, comment } = req.body;

    if (!businessId || typeof rating !== 'number' || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'businessId and rating (1-5) are required' });
      return;
    }

    // Upsert so a user can update their existing review
    const { data, error } = await supabaseAdmin
      .from('reviews')
      .upsert(
        {
          user_id: req.user!.id,
          business_id: businessId,
          rating,
          comment: comment?.trim() || null,
          is_approved: true,
        },
        { onConflict: 'user_id,business_id' },
      )
      .select('*, profiles(full_name, avatar_url)')
      .single();
    if (error) throw error;
    res.status(201).json({ data });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
