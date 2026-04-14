import { Router, type Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';
import { authenticate } from '../middleware/auth';
import type { AuthRequest } from '../types';

const router = Router();

// ── GET /api/favorites ────────────────────────────────────────────────────────
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('favorites')
      .select('business_id, product_id')
      .eq('user_id', req.user!.id);

    if (error) throw error;

    res.json({
      shopIds: (data ?? []).filter(f => f.business_id).map(f => f.business_id),
      productIds: (data ?? []).filter(f => f.product_id).map(f => f.product_id),
    });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── POST /api/favorites/shop ──────────────────────────────────────────────────
// body: { businessId, isFavorited }
router.post('/shop', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { businessId, isFavorited } = req.body as {
      businessId: string;
      isFavorited: boolean;
    };

    if (isFavorited) {
      await supabaseAdmin
        .from('favorites')
        .delete()
        .eq('user_id', req.user!.id)
        .eq('business_id', businessId);
    } else {
      await supabaseAdmin
        .from('favorites')
        .insert({ user_id: req.user!.id, business_id: businessId });
    }

    res.json({ ok: true });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── POST /api/favorites/product ───────────────────────────────────────────────
// body: { productId, isFavorited }
router.post('/product', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { productId, isFavorited } = req.body as {
      productId: string;
      isFavorited: boolean;
    };

    if (isFavorited) {
      await supabaseAdmin
        .from('favorites')
        .delete()
        .eq('user_id', req.user!.id)
        .eq('product_id', productId);
    } else {
      await supabaseAdmin
        .from('favorites')
        .insert({ user_id: req.user!.id, product_id: productId });
    }

    res.json({ ok: true });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
