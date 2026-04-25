import { Router, type Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';
import { authenticate } from '../middleware/auth';
import { toProduct, PRODUCT_SELECT } from '../types';
import type { AuthRequest } from '../types';

const router = Router();

const PRODUCT_LIMIT = 200;

// ── GET /api/products/count/:businessId ──────────────────────────────────────
// Owner uses this to display the limit progress bar in the dashboard.
router.get('/count/:businessId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    // Verify ownership before revealing count
    const { data: biz } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', req.params.businessId)
      .single();

    if (!biz || biz.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const { count, error } = await supabaseAdmin
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', req.params.businessId);
    if (error) throw error;
    res.json({ count: count ?? 0, limit: PRODUCT_LIMIT });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/products ─────────────────────────────────────────────────────────
// Public listing — only products that are approved AND belong to an approved store.
router.get('/', async (req, res: Response) => {
  try {
    const { query, category, country, city, delivery_available, sort, min_price, max_price } = req.query;

    // Step 1: fetch IDs of approved businesses
    const { data: approvedBizRows, error: bizErr } = await supabaseAdmin
      .from('businesses')
      .select('id')
      .eq('is_approved', true);
    if (bizErr) throw bizErr;

    const approvedBizIds = (approvedBizRows ?? []).map(r => r.id as string);
    if (!approvedBizIds.length) {
      res.json({ data: [] });
      return;
    }

    // Step 2: fetch approved products that belong to those businesses
    let q = supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('is_approved', true)
      .in('business_id', approvedBizIds);

    if (category) q = q.eq('category_id', category as string);
    if (country) q = q.eq('country', country as string);
    if (city) q = q.ilike('city', `%${city as string}%`);
    if (delivery_available === 'true') q = q.eq('delivery_available', true);
    if (min_price) q = q.gte('price', parseFloat(min_price as string));
    if (max_price) q = q.lte('price', parseFloat(max_price as string));
    if (query) {
      const s = query as string;
      q = q.or(`name.ilike.%${s}%,description.ilike.%${s}%`);
    }

    // Sort
    if (sort === 'rating') {
      q = q.order('price', { ascending: true }); // lowest price for products
    } else if (sort === 'popular') {
      q = q.order('price', { ascending: false });
    } else {
      q = q.order('created_at', { ascending: false });
    }

    const { data, error } = await q;
    if (error) throw error;
    res.json({ data: (data ?? []).map(r => toProduct(r as Record<string, unknown>)) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/products/by-ids ──────────────────────────────────────────────────
router.get('/by-ids', async (req, res: Response) => {
  try {
    const raw = req.query.ids as string;
    const ids = raw?.split(',').map(s => s.trim()).filter(Boolean);
    if (!ids?.length) { res.json({ data: [] }); return; }

    const { data, error } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .in('id', ids);
    if (error) throw error;
    res.json({ data: (data ?? []).map(r => toProduct(r as Record<string, unknown>)) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/products/similar/:id ─────────────────────────────────────────────
router.get('/similar/:id', async (req, res: Response) => {
  try {
    const { category } = req.query;
    const limit = parseInt(req.query.limit as string) || 4;

    // Only similar products from approved stores
    const { data: approvedBizRows } = await supabaseAdmin
      .from('businesses')
      .select('id')
      .eq('is_approved', true);
    const approvedBizIds = (approvedBizRows ?? []).map(r => r.id as string);

    let q = supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .neq('id', req.params.id)
      .eq('is_approved', true)
      .in('business_id', approvedBizIds)
      .limit(limit);

    if (category) q = q.eq('category_id', category as string);

    const { data, error } = await q;
    if (error) throw error;
    res.json({ data: (data ?? []).map(r => toProduct(r as Record<string, unknown>)) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/products/:id ─────────────────────────────────────────────────────
router.get('/:id', async (req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('id', req.params.id)
      .single();
    if (error) throw error;
    res.json({ data: data ? toProduct(data as Record<string, unknown>) : null });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── PATCH /api/products/:id/stock ─────────────────────────────────────────────
// body: { stockStatus: 'in_stock' | 'out_of_stock' | 'limited' }  — owner only
router.patch('/:id/stock', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { stockStatus } = req.body;
    const allowed = ['in_stock', 'out_of_stock', 'limited'];
    if (!allowed.includes(stockStatus)) {
      res.status(400).json({ error: 'Invalid stockStatus' });
      return;
    }

    // Verify ownership via business
    const { data: product } = await supabaseAdmin
      .from('products')
      .select('business_id')
      .eq('id', req.params.id)
      .single();

    if (!product) { res.status(404).json({ error: 'Product not found' }); return; }

    const { data: biz } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', product.business_id)
      .single();

    if (!biz || biz.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('products')
      .update({ stock_status: stockStatus })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ data });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── PATCH /api/products/:id ───────────────────────────────────────────────────
// Full product update — owner only
router.patch('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    // Verify ownership via business
    const { data: product } = await supabaseAdmin
      .from('products')
      .select('business_id')
      .eq('id', req.params.id)
      .single();

    if (!product) { res.status(404).json({ error: 'Product not found' }); return; }

    const { data: biz } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', product.business_id)
      .single();

    if (!biz || biz.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const p = req.body;
    const { data, error } = await supabaseAdmin
      .from('products')
      .update({
        name: p.name,
        price: p.price,
        currency: p.currency,
        description: p.description ?? null,
        category_id: p.category ?? null,
        stock_status: p.stockStatus,
        delivery_available: p.deliveryAvailable,
        pickup_available: p.pickupAvailable,
        logo_url: p.logoUrl ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ data: toProduct(data as Record<string, unknown>) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── DELETE /api/products/:id ──────────────────────────────────────────────────
// Owner only
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    // Verify ownership
    const { data: product } = await supabaseAdmin
      .from('products')
      .select('business_id')
      .eq('id', req.params.id)
      .single();

    if (!product) { res.status(404).json({ error: 'Product not found' }); return; }

    const { data: biz } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', product.business_id)
      .single();

    if (!biz || biz.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const { error } = await supabaseAdmin
      .from('products')
      .delete()
      .eq('id', req.params.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── POST /api/products ────────────────────────────────────────────────────────
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const p = req.body;

    // ── Verify the business belongs to this user ──────────────────────────────
    const { data: biz, error: bizErr } = await supabaseAdmin
      .from('businesses')
      .select('id, owner_id, is_approved')
      .eq('id', p.businessId)
      .single();

    if (bizErr || !biz) {
      res.status(404).json({ error: 'Business not found' });
      return;
    }
    if (biz.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'You do not own this business' });
      return;
    }

    // ── Enforce 200-product limit ─────────────────────────────────────────────
    const { count, error: countErr } = await supabaseAdmin
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', p.businessId);

    if (countErr) throw countErr;
    if ((count ?? 0) >= PRODUCT_LIMIT) {
      res.status(429).json({
        error: `Product limit reached. Each store may have at most ${PRODUCT_LIMIT} products.`,
        limit: PRODUCT_LIMIT,
        current: count,
      });
      return;
    }

    // ── Insert the product (always starts unapproved) ─────────────────────────
    const { data: product, error } = await supabaseAdmin
      .from('products')
      .insert({
        business_id: p.businessId,
        name: p.name,
        price: p.price,
        currency: p.currency,
        description: p.description || null,
        category_id: p.category || null,
        tags: p.tags?.length ? p.tags : null,
        stock_status: p.stockStatus,
        delivery_available: p.deliveryAvailable ?? false,
        pickup_available: p.pickupAvailable ?? false,
        city: p.city || null,
        country: p.country || null,
        // Auto-approve if the shop is already live; otherwise pending
        is_approved: biz.is_approved === true,
      })
      .select()
      .single();

    if (error) throw error;

    if (Array.isArray(p.imageUrls) && p.imageUrls.length > 0) {
      await supabaseAdmin.from('product_images').insert(
        (p.imageUrls as string[]).map((url: string, i: number) => ({
          product_id: product.id,
          url,
          sort_order: i,
        })),
      );
    }

    res.status(201).json({ data: product });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
