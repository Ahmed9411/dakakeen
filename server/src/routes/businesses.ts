import { Router, type Response } from 'express';
import { supabaseAdmin } from '../lib/supabase';
import { authenticate } from '../middleware/auth';
import { toBusiness, toProduct, PRODUCT_SELECT, COUNTRY_NAMES } from '../types';
import type { AuthRequest } from '../types';

const router = Router();

// ── GET /api/businesses ──────────────────────────────────────────────────────
router.get('/', async (req, res: Response) => {
  try {
    const { query, category, country, city, delivery_available, sort } = req.query;

    let q = supabaseAdmin.from('businesses').select('*').eq('is_approved', true);

    if (category) q = q.eq('category_id', category as string);
    if (country) q = q.eq('country_code', country as string);
    if (city) q = q.ilike('city', `%${city as string}%`);
    if (delivery_available === 'true') q = q.eq('delivery_available', true);
    if (query) {
      const s = query as string;
      q = q.or(`shop_name.ilike.%${s}%,description.ilike.%${s}%,city.ilike.%${s}%`);
    }

    // Sort
    if (sort === 'rating') {
      q = q.order('rating', { ascending: false });
    } else if (sort === 'popular') {
      q = q.order('review_count', { ascending: false });
    } else {
      q = q.order('created_at', { ascending: false });
    }

    const { data, error } = await q;
    if (error) throw error;

    res.json({ data: (data ?? []).map(toBusiness) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/businesses/featured ─────────────────────────────────────────────
router.get('/featured', async (_req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .select('*')
      .eq('is_approved', true)
      .eq('is_featured', true)
      .order('rating', { ascending: false })
      .limit(10);
    if (error) throw error;
    res.json({ data: (data ?? []).map(toBusiness) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/businesses/new ───────────────────────────────────────────────────
router.get('/new', async (req, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 5;
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .select('*')
      .eq('is_approved', true)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    res.json({ data: (data ?? []).map(toBusiness) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/businesses/by-ids ────────────────────────────────────────────────
router.get('/by-ids', async (req, res: Response) => {
  try {
    const raw = req.query.ids as string;
    const ids = raw?.split(',').map(s => s.trim()).filter(Boolean);
    if (!ids?.length) { res.json({ data: [] }); return; }

    // Only return approved businesses for public by-ids lookups
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .select('*')
      .in('id', ids)
      .eq('is_approved', true);
    if (error) throw error;
    res.json({ data: (data ?? []).map(toBusiness) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/businesses/mine ──────────────────────────────────────────────────
// Owner always sees their own business regardless of approval status
router.get('/mine', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .select('*')
      .eq('owner_id', req.user!.id)
      .maybeSingle();
    if (error) throw error;
    res.json({ data: data ? toBusiness(data) : null });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/businesses/:id ───────────────────────────────────────────────────
// NOTE: must come AFTER named routes to avoid shadowing them.
// Unapproved shops are only visible to their owner (via Authorization header).
router.get('/:id', async (req, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;
    if (!data) { res.json({ data: null }); return; }

    // If not yet approved, only the owner may view it
    if (!data.is_approved) {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

      if (!token) {
        res.status(403).json({ error: 'This business is pending admin approval.' });
        return;
      }

      // Verify token and compare owner — use the already-imported supabaseAdmin
      const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
      if (authErr || !authData.user || authData.user.id !== data.owner_id) {
        res.status(403).json({ error: 'This business is pending admin approval.' });
        return;
      }
    }

    res.json({ data: toBusiness(data) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/businesses/:id/products ─────────────────────────────────────────
// Public product list — only for approved businesses, only approved products
router.get('/:id/products', async (req, res: Response) => {
  try {
    const { data: biz } = await supabaseAdmin
      .from('businesses')
      .select('is_approved')
      .eq('id', req.params.id)
      .single();

    if (!biz?.is_approved) { res.json({ data: [] }); return; }

    const { data, error } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('business_id', req.params.id)
      .eq('is_approved', true)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ data: (data ?? []).map(r => toProduct(r as Record<string, unknown>)) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/businesses/:id/products/all (owner — includes unapproved) ────────
router.get('/:id/products/all', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    // Verify the requesting user owns this business
    const { data: biz } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', req.params.id)
      .single();

    if (!biz || biz.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('products')
      .select(`*, product_images (url, sort_order)`)
      .eq('business_id', req.params.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ data: (data ?? []).map(r => toProduct(r as Record<string, unknown>)) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── GET /api/businesses/nearby ────────────────────────────────────────────────
// ?lat=&lng=&limit=
router.get('/nearby', async (req, res: Response) => {
  try {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 30);

    if (isNaN(lat) || isNaN(lng)) {
      res.status(400).json({ error: 'lat and lng are required' });
      return;
    }

    // Haversine-based bounding box: ±0.5 degree (~55 km)
    const delta = 0.5;
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .select('*')
      .eq('is_approved', true)
      .not('latitude', 'is', null)
      .not('longitude', 'is', null)
      .gte('latitude', lat - delta)
      .lte('latitude', lat + delta)
      .gte('longitude', lng - delta)
      .lte('longitude', lng + delta)
      .limit(limit * 3); // over-fetch then sort by distance in JS

    if (error) throw error;

    const withDist = (data ?? []).map(row => {
      const dlat = ((row.latitude as number) - lat) * (Math.PI / 180);
      const dlng = ((row.longitude as number) - lng) * (Math.PI / 180);
      const a =
        Math.sin(dlat / 2) ** 2 +
        Math.cos(lat * (Math.PI / 180)) *
          Math.cos((row.latitude as number) * (Math.PI / 180)) *
          Math.sin(dlng / 2) ** 2;
      const distance = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return { ...toBusiness(row), distance };
    });

    withDist.sort((a, b) => (a as any).distance - (b as any).distance);

    res.json({ data: withDist.slice(0, limit) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── PATCH /api/businesses/:id/promotion ───────────────────────────────────────
// body: { promotionText, expiresAt? }  — owner only
router.patch('/:id/promotion', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    // Verify ownership
    const { data: biz } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', req.params.id)
      .single();

    if (!biz || biz.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const { promotionText, expiresAt } = req.body;
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .update({
        promotion_text: promotionText?.trim() || null,
        promotion_expires_at: expiresAt || null,
      })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ data: toBusiness(data) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── POST /api/businesses/:id/view ────────────────────────────────────────────
// Fire-and-forget — increments view_count; no auth required (anonymous views count too)
router.post('/:id/view', async (req, res: Response) => {
  try {
    await supabaseAdmin.rpc('increment_business_view', { p_business_id: req.params.id });
    res.status(204).end();
  } catch {
    res.status(204).end(); // never fail the client for a tracking call
  }
});

// ── POST /api/businesses/:id/whatsapp-click ───────────────────────────────────
router.post('/:id/whatsapp-click', async (req, res: Response) => {
  try {
    await supabaseAdmin.rpc('increment_whatsapp_click', { p_business_id: req.params.id });
    res.status(204).end();
  } catch {
    res.status(204).end();
  }
});

// ── POST /api/businesses ──────────────────────────────────────────────────────
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    // ── One store per user ────────────────────────────────────────────────────
    const { data: existing } = await supabaseAdmin
      .from('businesses')
      .select('id, is_approved')
      .eq('owner_id', req.user!.id)
      .maybeSingle();

    if (existing) {
      const status = existing.is_approved ? 'live' : 'pending admin approval';
      res.status(409).json({
        error: `You already have a store (${status}). Each account may only register one store.`,
      });
      return;
    }

    const p = req.body;
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .insert({
        owner_id: req.user!.id,
        shop_name: p.shopName,
        owner_name: p.ownerName,
        category_id: p.category || null,
        description: p.description,
        phone: p.phone || null,
        whatsapp: p.whatsapp || null,
        email: p.email || null,
        country_code: p.countryCode,
        country: COUNTRY_NAMES[p.countryCode as string] ?? p.countryCode,
        city: p.city,
        address: p.address || null,
        delivery_available: p.deliveryAvailable ?? false,
        instagram: p.instagram || null,
        facebook: p.facebook || null,
        logo_url: p.logoUrl ?? null,
        cover_url: p.coverUrl ?? null,
        is_approved: false,   // ← always starts pending
        is_featured: false,
        is_verified: false,
      })
      .select()
      .single();

    if (error) throw error;

    // Auto-upgrade the owner's profile role to 'business_owner'
    // so they immediately see the full business management UI.
    await supabaseAdmin
      .from('profiles')
      .update({ role: 'business_owner' })
      .eq('id', req.user!.id)
      .neq('role', 'admin'); // never downgrade an admin

    res.status(201).json({ data });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ── PATCH /api/businesses/:id ─────────────────────────────────────────────────
// Full business update — owner only
router.patch('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { data: biz } = await supabaseAdmin
      .from('businesses')
      .select('owner_id')
      .eq('id', req.params.id)
      .single();

    if (!biz || biz.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const p = req.body;
    const { data, error } = await supabaseAdmin
      .from('businesses')
      .update({
        shop_name: p.shopName,
        owner_name: p.ownerName,
        description: p.description,
        phone: p.phone ?? null,
        whatsapp: p.whatsapp ?? null,
        email: p.email ?? null,
        city: p.city,
        address: p.address ?? null,
        delivery_available: p.deliveryAvailable ?? false,
        instagram: p.instagram ?? null,
        facebook: p.facebook ?? null,
        logo_url: p.logoUrl ?? null,
        cover_url: p.coverUrl ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ data: toBusiness(data) });
  } catch (err: unknown) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
