import { Router, type Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';
import { requireAdmin } from '../middleware/auth';
import { toBusiness, toProduct, PRODUCT_SELECT } from '../types';
import type { AuthRequest } from '../types';

const router = Router();

// All admin routes require admin role
router.use(requireAdmin);

// ── GET /api/admin/businesses ─────────────────────────────────────────────────
router.get('/businesses', async (_req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ data: (data ?? []).map(toBusiness) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── PATCH /api/admin/businesses/:id ──────────────────────────────────────────
// body: { is_approved?, is_featured?, is_verified? }
router.patch('/businesses/:id', async (req: AuthRequest, res: Response) => {
  try {
    const allowed = ['is_approved', 'is_featured', 'is_verified'];
    const updates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in req.body) updates[key] = req.body[key];
    }
    if (!Object.keys(updates).length) {
      res.status(400).json({ error: 'No valid fields to update' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('businesses')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ data: toBusiness(data) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/admin/products ───────────────────────────────────────────────────
router.get('/products', async (_req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ data: (data ?? []).map(r => toProduct(r as Record<string, unknown>)) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── PATCH /api/admin/products/:id ─────────────────────────────────────────────
router.patch('/products/:id', async (req: AuthRequest, res: Response) => {
  try {
    const allowed = ['is_approved', 'stock_status'];
    const updates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in req.body) updates[key] = req.body[key];
    }

    const { data, error } = await supabaseAdmin
      .from('products')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ data });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/admin/stats ──────────────────────────────────────────────────────
router.get('/stats', async (_req, res: Response) => {
  try {
    const [bizRes, prodRes, userRes, pendingBizRes, pendingProdRes] = await Promise.all([
      supabaseAdmin.from('businesses').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('products').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
      supabaseAdmin
        .from('businesses')
        .select('id', { count: 'exact', head: true })
        .eq('is_approved', false),
      supabaseAdmin
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('is_approved', false),
    ]);

    res.json({
      totalBusinesses: bizRes.count ?? 0,
      totalProducts: prodRes.count ?? 0,
      totalUsers: userRes.count ?? 0,
      pendingBusinesses: pendingBizRes.count ?? 0,
      pendingProducts: pendingProdRes.count ?? 0,
    });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
