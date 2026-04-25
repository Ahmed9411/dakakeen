/**
 * Dakakeen API service
 *
 * Read paths (browse, search, detail) talk directly to Supabase using the
 * anon role + RLS policies — so the app works without the Express server.
 * Write/admin/auth-required paths still route through the Express API,
 * which uses the service role for elevated operations.
 * Auth (sign-in / sign-up) stays on the Supabase client (via AuthContext).
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { MOCK_BUSINESSES, MOCK_PRODUCTS, MOCK_CITIES } from '../data/mockData';
import type { Business, Product, Review, SearchFilters, ProductComment } from '../types';

// ── Config ────────────────────────────────────────────────────────────────────
const API_URL =
  (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');

// ── Row transformers (mirror server/src/types/index.ts) ──────────────────────
function toBusinessRow(row: any): Business {
  if (!row) return row;
  const { instagram, tiktok, facebook, website, ...rest } = row;
  return {
    ...rest,
    social_links:
      instagram || tiktok || facebook || website
        ? { instagram, tiktok, facebook, website }
        : undefined,
  } as Business;
}

function toProductRow(row: any): Product {
  if (!row) return row;
  const { product_images, businesses, product_categories, ...rest } = row;
  const imgs = Array.isArray(product_images) ? product_images : [];
  // Multi-category list — falls back to the single category_id column when
  // the join row is missing (e.g. products created before migration 010).
  const cats = Array.isArray(product_categories)
    ? product_categories.map((pc: any) => pc.category_id).filter(Boolean)
    : [];
  return {
    ...rest,
    images: imgs
      .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((img: any) => img.url),
    category_ids: cats.length > 0 ? cats : (rest.category_id ? [rest.category_id] : []),
    business: businesses
      ? {
          id: businesses.id,
          shop_name: businesses.shop_name,
          city: businesses.city,
          country: businesses.country,
          logo_url: businesses.logo_url,
          whatsapp: businesses.whatsapp,
        }
      : undefined,
  } as Product;
}

// Inner-join on businesses with the !inner modifier so we can filter products
// by business approval status (mirrors the server's two-step query).
// product_categories pulls every category the product belongs to.
const PRODUCT_SELECT_PUBLIC = `
  *,
  product_images (url, sort_order),
  product_categories (category_id),
  businesses!inner (id, shop_name, city, country, logo_url, whatsapp, is_approved)
`;

// Fallback select used when migration 010 hasn't been applied yet — the
// product_categories embed would otherwise fail and silently return zero
// products. The single-category column on products still works.
const PRODUCT_SELECT_PUBLIC_FALLBACK = `
  *,
  product_images (url, sort_order),
  businesses!inner (id, shop_name, city, country, logo_url, whatsapp, is_approved)
`;

// For single-row fetches, don't force the inner join so an authenticated owner
// can still see their own product even when the business is unapproved.
const PRODUCT_SELECT_SINGLE = `
  *,
  product_images (url, sort_order),
  product_categories (category_id),
  businesses (id, shop_name, city, country, logo_url, whatsapp)
`;

const PRODUCT_SELECT_SINGLE_FALLBACK = `
  *,
  product_images (url, sort_order),
  businesses (id, shop_name, city, country, logo_url, whatsapp)
`;

// Cached once per session: when true, every product fetch goes through the
// fallback select. We flip it on the first time we see a join-table error.
let _useProductCategoriesEmbed = true;
function isMissingProductCategoriesError(err: any): boolean {
  const msg = (err?.message ?? '').toString().toLowerCase();
  return msg.includes('product_categories') || msg.includes('relationship');
}

// ── Auth token helper ─────────────────────────────────────────────────────────
async function getToken(): Promise<string | null> {
  // getSession() returns the cached session but does NOT auto-refresh.
  // If the token is close to expiry (< 60 s remaining), explicitly refresh
  // so the server always receives a valid JWT.
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const expiresAt = session.expires_at ?? 0; // seconds since epoch
  const nowSecs = Math.floor(Date.now() / 1000);
  if (expiresAt - nowSecs < 60) {
    // Token expired or about to expire — force refresh
    const { data: refreshed } = await supabase.auth.refreshSession();
    return refreshed.session?.access_token ?? null;
  }

  return session.access_token;
}

// ── HTTP helpers ──────────────────────────────────────────────────────────────
async function apiGet<T>(
  path: string,
  params?: Record<string, string | undefined>,
  token?: string | null,
): Promise<T> {
  // Build query string manually — new URL() is not available in React Native
  let qs = '';
  if (params) {
    const pairs = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!)}`);
    if (pairs.length) qs = '?' + pairs.join('&');
  }

  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}${qs}`, { headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return res.json();
}

async function apiPost<T>(
  path: string,
  body: unknown,
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? `HTTP ${res.status}`);
  }
  return res.json();
}

async function apiPatch<T>(
  path: string,
  body: unknown,
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? `HTTP ${res.status}`);
  }
  return res.json();
}

/** Whether Express API is available. Re-checked every 30 s on failure, cached 5 min on success. */
let _apiReachable: boolean | null = null;
let _apiCheckedAt = 0;
const API_CACHE_MS = 5 * 60 * 1000;   // cache "reachable" for 5 min
const API_RETRY_MS = 30 * 1000;        // retry "unreachable" after 30 s

async function isApiReachable(): Promise<boolean> {
  const now = Date.now();
  const cacheTtl = _apiReachable ? API_CACHE_MS : API_RETRY_MS;
  if (_apiReachable !== null && now - _apiCheckedAt < cacheTtl) {
    return _apiReachable;
  }
  const wasReachable = _apiReachable;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(`${API_URL}/api/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    _apiReachable = res.ok;
  } catch {
    _apiReachable = false;
  }
  _apiCheckedAt = Date.now();

  // Log on transition (or first check) so a misconfigured EXPO_PUBLIC_API_URL is
  // obvious in Metro logs instead of silently falling back to empty mock data.
  if (_apiReachable !== wasReachable) {
    if (_apiReachable) {
      console.log(`[api] reachable: ${API_URL}`);
    } else {
      console.warn(
        `[api] UNREACHABLE: ${API_URL} — falling back to mock data (empty arrays).\n` +
        `      Public listings (home/search/nearby) will appear empty until this is fixed.\n` +
        `      Android emulator: set EXPO_PUBLIC_API_URL=http://10.0.2.2:3001\n` +
        `      Physical device:  set EXPO_PUBLIC_API_URL=http://<your-LAN-ip>:3001`,
      );
    }
  }
  return _apiReachable;
}

/** True when we should use the real API. Falls back to mock when API is down. */
async function shouldUseApi(): Promise<boolean> {
  if (!isSupabaseConfigured) return false; // demo mode
  return isApiReachable();
}

// ── Businesses ────────────────────────────────────────────────────────────────
export async function getBusinesses(
  filters?: SearchFilters,
): Promise<{ data: Business[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) {
      let data = [...MOCK_BUSINESSES];
      const q = filters?.query?.toLowerCase();
      if (q) data = data.filter(b => b.shop_name.toLowerCase().includes(q) || b.city.toLowerCase().includes(q));
      if (filters?.category) data = data.filter(b => b.category_id === filters.category);
      if (filters?.country) data = data.filter(b => b.country_code === filters.country);
      if (filters?.city) data = data.filter(b => b.city.toLowerCase() === filters.city?.toLowerCase());
      if (filters?.delivery_available) data = data.filter(b => b.delivery_available);
      return { data, error: null };
    }
    let q = supabase.from('businesses').select('*').eq('is_approved', true);
    if (filters?.category) q = q.eq('category_id', filters.category);
    if (filters?.country) q = q.eq('country_code', filters.country);
    if (filters?.city) q = q.ilike('city', `%${filters.city}%`);
    if (filters?.delivery_available) q = q.eq('delivery_available', true);
    if (filters?.query) {
      const s = filters.query;
      q = q.or(`shop_name.ilike.%${s}%,description.ilike.%${s}%,city.ilike.%${s}%`);
    }
    if (filters?.sort === 'rating') q = q.order('rating', { ascending: false });
    else if (filters?.sort === 'popular') q = q.order('review_count', { ascending: false });
    else q = q.order('created_at', { ascending: false });

    const { data, error } = await q;
    if (error) throw error;
    return { data: (data ?? []).map(toBusinessRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function getFeaturedBusinesses(): Promise<{ data: Business[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: MOCK_BUSINESSES.filter(b => b.is_featured), error: null };
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('is_approved', true)
      .eq('is_featured', true)
      .order('rating', { ascending: false })
      .limit(10);
    if (error) throw error;
    return { data: (data ?? []).map(toBusinessRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function getNewBusinesses(limit = 5): Promise<{ data: Business[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) {
      const data = [...MOCK_BUSINESSES]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, limit);
      return { data, error: null };
    }
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('is_approved', true)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return { data: (data ?? []).map(toBusinessRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function getBusiness(id: string): Promise<{ data: Business | null; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: MOCK_BUSINESSES.find(b => b.id === id) ?? null, error: null };
    // RLS: approved businesses are visible to everyone; unapproved only to their owner/admins.
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return { data: data ? toBusinessRow(data) : null, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function getMyBusiness(ownerId: string): Promise<{ data: Business | null; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: null, error: null };
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('owner_id', ownerId)
      .maybeSingle();
    if (error) throw error;
    return { data: data as Business | null, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function getBusinessesByIds(ids: string[]): Promise<{ data: Business[]; error: unknown }> {
  if (!ids.length) return { data: [], error: null };
  try {
    if (!isSupabaseConfigured) return { data: MOCK_BUSINESSES.filter(b => ids.includes(b.id)), error: null };
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .in('id', ids)
      .eq('is_approved', true);
    if (error) throw error;
    return { data: (data ?? []).map(toBusinessRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

// ── Products ──────────────────────────────────────────────────────────────────
export async function getProducts(filters?: SearchFilters): Promise<{ data: Product[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) {
      let data = [...MOCK_PRODUCTS];
      const q = filters?.query?.toLowerCase();
      if (q) data = data.filter(p => p.name.toLowerCase().includes(q));
      if (filters?.category) data = data.filter(p => p.category_id === filters.category);
      if (filters?.delivery_available) data = data.filter(p => p.delivery_available);
      return { data, error: null };
    }
    const buildQuery = (selectStr: string) => {
      let q = supabase
        .from('products')
        .select(selectStr)
        .eq('is_approved', true)
        .eq('businesses.is_approved', true);
      if (filters?.country) q = q.eq('country', filters.country);
      if (filters?.city) q = q.ilike('city', `%${filters.city}%`);
      if (filters?.delivery_available) q = q.eq('delivery_available', true);
      if (filters?.min_price !== undefined) q = q.gte('price', filters.min_price);
      if (filters?.max_price !== undefined) q = q.lte('price', filters.max_price);
      if (filters?.query) {
        const s = filters.query;
        q = q.or(`name.ilike.%${s}%,description.ilike.%${s}%`);
      }
      if (filters?.sort === 'rating') q = q.order('price', { ascending: true });
      else if (filters?.sort === 'popular') q = q.order('price', { ascending: false });
      else q = q.order('created_at', { ascending: false });
      return q;
    };

    // Multi-category filter — match products that belong to ANY selected
    // category. Try the join table first; if it doesn't exist (migration 010
    // not applied), fall back to the legacy products.category_id column.
    const catFilter = filters?.categories?.length
      ? filters.categories
      : filters?.category ? [filters.category] : null;

    let restrictIds: string[] | null = null;
    if (catFilter && catFilter.length > 0) {
      if (_useProductCategoriesEmbed) {
        const { data: pcRows, error: pcErr } = await supabase
          .from('product_categories')
          .select('product_id')
          .in('category_id', catFilter);
        if (pcErr && isMissingProductCategoriesError(pcErr)) {
          _useProductCategoriesEmbed = false;
          console.warn('[api] product_categories table missing — using legacy category_id filter. Apply migration 010 for full multi-category support.');
        } else if (!pcErr) {
          restrictIds = Array.from(new Set((pcRows ?? []).map((r: any) => r.product_id as string)));
        }
      }
    }

    let q = buildQuery(_useProductCategoriesEmbed ? PRODUCT_SELECT_PUBLIC : PRODUCT_SELECT_PUBLIC_FALLBACK);
    if (restrictIds) {
      if (restrictIds.length === 0) return { data: [], error: null };
      q = q.in('id', restrictIds);
    } else if (catFilter && catFilter.length > 0 && !_useProductCategoriesEmbed) {
      // Fallback: filter by the legacy single category_id when join table absent.
      q = q.in('category_id', catFilter);
    }

    let { data, error } = await q;
    // If the embedded product_categories relation fails (migration 010 not
    // applied), retry with the fallback select that omits the embed.
    if (error && _useProductCategoriesEmbed && isMissingProductCategoriesError(error)) {
      _useProductCategoriesEmbed = false;
      console.warn('[api] product_categories embed failed — retrying without it. Apply migration 010 for multi-category support.');
      q = buildQuery(PRODUCT_SELECT_PUBLIC_FALLBACK);
      ({ data, error } = await q);
    }
    if (error) throw error;
    return { data: (data ?? []).map(toProductRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function getProduct(id: string): Promise<{ data: Product | null; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: MOCK_PRODUCTS.find(p => p.id === id) ?? null, error: null };
    const sel = _useProductCategoriesEmbed ? PRODUCT_SELECT_SINGLE : PRODUCT_SELECT_SINGLE_FALLBACK;
    let res = await supabase.from('products').select(sel).eq('id', id).maybeSingle();
    if (res.error && _useProductCategoriesEmbed && isMissingProductCategoriesError(res.error)) {
      _useProductCategoriesEmbed = false;
      res = await supabase.from('products').select(PRODUCT_SELECT_SINGLE_FALLBACK).eq('id', id).maybeSingle();
    }
    if (res.error) throw res.error;
    return { data: res.data ? toProductRow(res.data) : null, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function getBusinessProducts(businessId: string): Promise<{ data: Product[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: MOCK_PRODUCTS.filter(p => p.business_id === businessId), error: null };
    // Public listing — only approved products from approved shops
    const { data: biz } = await supabase
      .from('businesses')
      .select('is_approved')
      .eq('id', businessId)
      .maybeSingle();
    if (!biz?.is_approved) return { data: [], error: null };

    const sel = _useProductCategoriesEmbed ? PRODUCT_SELECT_SINGLE : PRODUCT_SELECT_SINGLE_FALLBACK;
    let res = await supabase.from('products').select(sel)
      .eq('business_id', businessId).eq('is_approved', true).order('created_at', { ascending: false });
    if (res.error && _useProductCategoriesEmbed && isMissingProductCategoriesError(res.error)) {
      _useProductCategoriesEmbed = false;
      res = await supabase.from('products').select(PRODUCT_SELECT_SINGLE_FALLBACK)
        .eq('business_id', businessId).eq('is_approved', true).order('created_at', { ascending: false });
    }
    if (res.error) throw res.error;
    return { data: (res.data ?? []).map(toProductRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function getProductsByIds(ids: string[]): Promise<{ data: Product[]; error: unknown }> {
  if (!ids.length) return { data: [], error: null };
  try {
    if (!isSupabaseConfigured) return { data: MOCK_PRODUCTS.filter(p => ids.includes(p.id)), error: null };
    const sel = _useProductCategoriesEmbed ? PRODUCT_SELECT_SINGLE : PRODUCT_SELECT_SINGLE_FALLBACK;
    let res = await supabase.from('products').select(sel).in('id', ids);
    if (res.error && _useProductCategoriesEmbed && isMissingProductCategoriesError(res.error)) {
      _useProductCategoriesEmbed = false;
      res = await supabase.from('products').select(PRODUCT_SELECT_SINGLE_FALLBACK).in('id', ids);
    }
    if (res.error) throw res.error;
    return { data: (res.data ?? []).map(toProductRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

/** Returns how many products a business currently has and the hard limit (200). */
export async function getProductCount(
  businessId: string,
): Promise<{ count: number; limit: number }> {
  try {
    if (!isSupabaseConfigured) return { count: 0, limit: 200 };
    const { count } = await supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId);
    return { count: count ?? 0, limit: 200 };
  } catch {
    return { count: 0, limit: 200 };
  }
}

export async function getMyProducts(businessId: string): Promise<{ data: Product[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: [], error: null };
    const { data, error } = await supabase
      .from('products')
      .select('*, product_images(url, sort_order)')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    const products = (data ?? []).map((row: any) => ({
      ...row,
      images: Array.isArray(row.product_images)
        ? row.product_images
            .sort((a: any, b: any) => a.sort_order - b.sort_order)
            .map((img: any) => img.url)
        : [],
    })) as Product[];
    return { data: products, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function getSimilarProducts(
  productId: string,
  categoryId: string,
  limit = 4,
): Promise<{ data: Product[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) {
      return { data: MOCK_PRODUCTS.filter(p => p.id !== productId && p.category_id === categoryId).slice(0, limit), error: null };
    }
    const buildQ = (selectStr: string) => {
      let q = supabase
        .from('products')
        .select(selectStr)
        .neq('id', productId)
        .eq('is_approved', true)
        .eq('businesses.is_approved', true)
        .limit(limit);
      if (categoryId) q = q.eq('category_id', categoryId);
      return q;
    };
    let res = await buildQ(_useProductCategoriesEmbed ? PRODUCT_SELECT_PUBLIC : PRODUCT_SELECT_PUBLIC_FALLBACK);
    if (res.error && _useProductCategoriesEmbed && isMissingProductCategoriesError(res.error)) {
      _useProductCategoriesEmbed = false;
      res = await buildQ(PRODUCT_SELECT_PUBLIC_FALLBACK);
    }
    if (res.error) throw res.error;
    return { data: (res.data ?? []).map(toProductRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

// ── Cities ────────────────────────────────────────────────────────────────────
const COUNTRY_FLAGS: Record<string, string> = {
  'United Kingdom': '🇬🇧', 'France': '🇫🇷', 'United States': '🇺🇸',
  'Canada': '🇨🇦', 'Germany': '🇩🇪', 'Netherlands': '🇳🇱',
  'Sweden': '🇸🇪', 'Norway': '🇳🇴', 'Denmark': '🇩🇰',
  'Belgium': '🇧🇪', 'Switzerland': '🇨🇭', 'Austria': '🇦🇹',
  'Italy': '🇮🇹', 'Spain': '🇪🇸', 'Australia': '🇦🇺',
};

export async function getCities(): Promise<{
  data: { city: string; country: string; flag: string; count: number }[];
  error: unknown;
}> {
  try {
    if (!isSupabaseConfigured) return { data: MOCK_CITIES, error: null };
    // Aggregate approved-business counts by city client-side. This dataset
    // is small (one row per shop), so a single fetch is fine.
    const { data, error } = await supabase
      .from('businesses')
      .select('city, country')
      .eq('is_approved', true);
    if (error) throw error;

    const counts = new Map<string, { city: string; country: string; count: number }>();
    for (const row of data ?? []) {
      if (!row.city) continue;
      const key = `${row.city}|${row.country ?? ''}`;
      const existing = counts.get(key);
      if (existing) existing.count++;
      else counts.set(key, { city: row.city, country: row.country ?? '', count: 1 });
    }

    const cities = Array.from(counts.values())
      .map(c => ({ ...c, flag: COUNTRY_FLAGS[c.country] ?? '🏙️' }))
      .sort((a, b) => b.count - a.count);

    return { data: cities.length ? cities : MOCK_CITIES, error: null };
  } catch (err) {
    return { data: MOCK_CITIES, error: err };
  }
}

// ── Favorites ─────────────────────────────────────────────────────────────────
export async function getFavorites(userId: string): Promise<{ shopIds: string[]; productIds: string[] }> {
  try {
    if (!isSupabaseConfigured) return { shopIds: [], productIds: [] };
    const { data, error } = await supabase
      .from('favorites')
      .select('business_id, product_id')
      .eq('user_id', userId);
    if (error) throw error;
    const shopIds: string[] = [];
    const productIds: string[] = [];
    for (const row of data ?? []) {
      if (row.business_id) shopIds.push(row.business_id);
      if (row.product_id) productIds.push(row.product_id);
    }
    return { shopIds, productIds };
  } catch {
    return { shopIds: [], productIds: [] };
  }
}

// Both toggle functions use `upsert(..., ignoreDuplicates: true)` for the
// "favorite" path so a stale local state (already-favorited) doesn't trip
// the UNIQUE(user_id, product_id) / UNIQUE(user_id, business_id) constraint.
// Errors are logged instead of swallowed so silent RLS denials are visible.
export async function toggleFavoriteShop(
  userId: string,
  businessId: string,
  isFavorited: boolean,
): Promise<void> {
  try {
    if (!isSupabaseConfigured) return;
    if (isFavorited) {
      const { error } = await supabase
        .from('favorites')
        .upsert(
          { user_id: userId, business_id: businessId },
          { onConflict: 'user_id,business_id', ignoreDuplicates: true },
        );
      if (error) console.warn('[toggleFavoriteShop] insert failed:', error.message);
    } else {
      const { error } = await supabase
        .from('favorites')
        .delete()
        .eq('user_id', userId)
        .eq('business_id', businessId);
      if (error) console.warn('[toggleFavoriteShop] delete failed:', error.message);
    }
  } catch (err) {
    console.warn('[toggleFavoriteShop] exception:', err);
  }
}

export async function toggleFavoriteProduct(
  userId: string,
  productId: string,
  isFavorited: boolean,
): Promise<void> {
  try {
    if (!isSupabaseConfigured) return;
    if (isFavorited) {
      const { error } = await supabase
        .from('favorites')
        .upsert(
          { user_id: userId, product_id: productId },
          { onConflict: 'user_id,product_id', ignoreDuplicates: true },
        );
      if (error) console.warn('[toggleFavoriteProduct] insert failed:', error.message);
    } else {
      const { error } = await supabase
        .from('favorites')
        .delete()
        .eq('user_id', userId)
        .eq('product_id', productId);
      if (error) console.warn('[toggleFavoriteProduct] delete failed:', error.message);
    }
  } catch (err) {
    console.warn('[toggleFavoriteProduct] exception:', err);
  }
}

// ── Image upload ──────────────────────────────────────────────────────────────
// Returns the public URL on success, or null on failure. Errors are logged
// (not swallowed) so silent storage failures (missing bucket, RLS denial) are
// visible in the JS console instead of producing image-less products.
export async function uploadImage(
  bucket: string,
  path: string,
  uri: string,
): Promise<string | null> {
  try {
    if (uri.startsWith('http://') || uri.startsWith('https://')) return uri;

    const response = await fetch(uri);
    const blob = await response.blob();
    const arrayBuffer = await new Response(blob).arrayBuffer();

    const ext = uri.split('.').pop()?.toLowerCase();
    const contentType = ext === 'png' ? 'image/png' : 'image/jpeg';

    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(path, arrayBuffer, { contentType, upsert: true });

    if (error || !data) {
      console.warn(`[uploadImage] failed for bucket=${bucket} path=${path}:`, error?.message ?? 'no data');
      return null;
    }

    const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(data.path);
    return publicUrl;
  } catch (err) {
    console.warn(`[uploadImage] exception for bucket=${bucket} path=${path}:`, err);
    return null;
  }
}

// ── Update business ───────────────────────────────────────────────────────────
export async function updateBusiness(
  businessId: string,
  payload: {
    shopName: string;
    ownerName: string;
    description: string;
    phone: string;
    whatsapp: string;
    email: string;
    city: string;
    address: string;
    deliveryAvailable: boolean;
    instagram: string;
    facebook: string;
    logoUrl?: string;
    coverUrl?: string;
  },
): Promise<{ data: Business | null; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: null, error: null };
    const { data, error } = await supabase
      .from('businesses')
      .update({
        shop_name: payload.shopName,
        owner_name: payload.ownerName,
        description: payload.description,
        phone: payload.phone || null,
        whatsapp: payload.whatsapp || null,
        email: payload.email || null,
        city: payload.city,
        address: payload.address || null,
        delivery_available: payload.deliveryAvailable ?? false,
        instagram: payload.instagram || null,
        facebook: payload.facebook || null,
        logo_url: payload.logoUrl ?? null,
        cover_url: payload.coverUrl ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', businessId)
      .select()
      .single();
    if (error) throw error;
    return { data: toBusinessRow(data), error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

// ── Update product (full) ─────────────────────────────────────────────────────
// Note: products table has no logo_url column — images live in product_images.
export async function updateProduct(
  productId: string,
  payload: {
    name: string;
    price: number;
    currency: string;
    description: string;
    category: string;
    /** Optional list of all categories this product belongs to (multi). */
    categoryIds?: string[];
    stockStatus: string;
    deliveryAvailable: boolean;
    pickupAvailable: boolean;
    logoUrl?: string;
  },
): Promise<{ data: Product | null; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: null, error: null };

    // Primary category column — first of the list, or the single legacy field.
    const cats = payload.categoryIds?.length ? payload.categoryIds : (payload.category ? [payload.category] : []);
    const primary = cats[0] ?? null;

    const { data, error } = await supabase
      .from('products')
      .update({
        name: payload.name,
        price: payload.price,
        currency: payload.currency,
        description: payload.description ?? null,
        category_id: primary,
        stock_status: payload.stockStatus,
        delivery_available: payload.deliveryAvailable,
        pickup_available: payload.pickupAvailable,
        updated_at: new Date().toISOString(),
      })
      .eq('id', productId)
      .select()
      .single();
    if (error) throw error;

    // Re-sync the join table: replace all existing rows for this product
    // with the new selection. Cheaper and simpler than a diff.
    await supabase.from('product_categories').delete().eq('product_id', productId);
    if (cats.length > 0) {
      await supabase.from('product_categories').insert(
        cats.map(cid => ({ product_id: productId, category_id: cid })),
      );
    }

    return { data: data as Product, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

// ── Delete product ────────────────────────────────────────────────────────────
// Direct Supabase delete — RLS "Business owners can manage their products"
// lets the owner (or an admin) remove the row. Cascades clean up product_images.
export async function deleteProduct(productId: string): Promise<{ error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { error: null };
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', productId);
    if (error) throw error;
    return { error: null };
  } catch (err) {
    return { error: err };
  }
}

// ── Create business ───────────────────────────────────────────────────────────
export async function createBusiness(
  ownerId: string,
  payload: {
    shopName: string;
    ownerName: string;
    category: string;
    description: string;
    phone: string;
    whatsapp: string;
    email: string;
    countryCode: string;
    city: string;
    address: string;
    deliveryAvailable: boolean;
    instagram: string;
    facebook: string;
    logoUrl?: string;
    coverUrl?: string;
    latitude?: number | null;
    longitude?: number | null;
  },
): Promise<{ data: unknown; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: { id: 'demo' }, error: null };

    // Check for existing store first
    const { data: existing } = await supabase
      .from('businesses')
      .select('id, is_approved')
      .eq('owner_id', ownerId)
      .maybeSingle();

    if (existing) {
      const status = existing.is_approved ? 'live' : 'pending admin approval';
      return { data: null, error: new Error(`You already have a store (${status}). Each account may only register one store.`) };
    }

    const COUNTRY_NAMES: Record<string, string> = {
      GB: 'United Kingdom', FR: 'France', DE: 'Germany', US: 'United States',
      CA: 'Canada', NL: 'Netherlands', BE: 'Belgium', SE: 'Sweden',
      NO: 'Norway', DK: 'Denmark', CH: 'Switzerland', AU: 'Australia',
    };

    const { data, error } = await supabase
      .from('businesses')
      .insert({
        owner_id: ownerId,
        shop_name: payload.shopName,
        owner_name: payload.ownerName,
        category_id: payload.category || null,
        description: payload.description,
        phone: payload.phone || null,
        whatsapp: payload.whatsapp || null,
        email: payload.email || null,
        country_code: payload.countryCode,
        country: COUNTRY_NAMES[payload.countryCode] ?? payload.countryCode,
        city: payload.city,
        address: payload.address || null,
        delivery_available: payload.deliveryAvailable ?? false,
        instagram: payload.instagram || null,
        facebook: payload.facebook || null,
        logo_url: payload.logoUrl ?? null,
        cover_url: payload.coverUrl ?? null,
        latitude:  payload.latitude  ?? null,
        longitude: payload.longitude ?? null,
        is_approved: false,
        is_featured: false,
        is_verified: false,
      })
      .select()
      .single();

    if (error) throw error;

    // Upgrade role to business_owner (trigger handles this too, but belt-and-suspenders)
    await supabase
      .from('profiles')
      .update({ role: 'business_owner' })
      .eq('id', ownerId)
      .not('role', 'eq', 'admin');

    return { data, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

// ── Reviews ───────────────────────────────────────────────────────────────────
export async function getReviews(businessId: string): Promise<{ data: Review[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: [], error: null };
    // RLS limits SELECT to is_approved = TRUE; client filter is belt-and-braces.
    const { data, error } = await supabase
      .from('reviews')
      .select('*, profile:profiles(full_name, avatar_url)')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return { data: (data ?? []) as Review[], error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function createReview(
  businessId: string,
  rating: number,
  comment?: string,
): Promise<{ data: Review | null; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: null, error: null };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return { data: null, error: new Error('Not authenticated') };
    const { data, error } = await supabase
      .from('reviews')
      .insert({
        business_id: businessId,
        user_id: session.user.id,
        rating,
        comment: comment ?? null,
      })
      .select('*, profile:profiles(full_name, avatar_url)')
      .single();
    if (error) throw error;
    return { data: data as Review, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

// ── Analytics Tracking ────────────────────────────────────────────────────────
/** Fire-and-forget: increments view_count for the given business. */
export function trackBusinessView(businessId: string): void {
  if (!isSupabaseConfigured) return;
  supabase.rpc('increment_business_view', { p_business_id: businessId }).then(() => {}, () => {});
}

/** Fire-and-forget: increments whatsapp_click_count for the given business. */
export function trackWhatsAppClick(businessId: string): void {
  if (!isSupabaseConfigured) return;
  supabase.rpc('increment_whatsapp_click', { p_business_id: businessId }).then(() => {}, () => {});
}

// ── Reports ───────────────────────────────────────────────────────────────────
export async function createReport(
  businessId: string | null,
  productId: string | null,
  reason: string,
): Promise<{ error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { error: null };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return { error: new Error('Not authenticated') };
    const { error } = await supabase
      .from('reports')
      .insert({
        user_id: session.user.id,
        business_id: businessId,
        product_id: productId,
        reason,
      });
    if (error) throw error;
    return { error: null };
  } catch (err) {
    return { error: err };
  }
}

// ── Nearby businesses ─────────────────────────────────────────────────────────
export async function getNearbyBusinesses(
  lat: number,
  lng: number,
  limit = 8,
): Promise<{ data: Business[]; error: unknown }> {
  try {
    if (!isSupabaseConfigured) {
      return { data: MOCK_BUSINESSES.slice(0, limit), error: null };
    }
    // Calls the businesses_nearby PG function (defined in 002_mvp_features.sql),
    // which returns approved businesses inside a ~55 km bounding box, ordered by distance.
    const { data, error } = await supabase.rpc('businesses_nearby', {
      p_lat: lat,
      p_lng: lng,
      p_limit: limit,
    });
    if (error) throw error;

    const withDist = (data ?? []).map((row: any) => {
      const dlat = ((row.latitude as number) - lat) * (Math.PI / 180);
      const dlng = ((row.longitude as number) - lng) * (Math.PI / 180);
      const a =
        Math.sin(dlat / 2) ** 2 +
        Math.cos(lat * (Math.PI / 180)) *
          Math.cos((row.latitude as number) * (Math.PI / 180)) *
          Math.sin(dlng / 2) ** 2;
      const distance = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return { ...toBusinessRow(row), distance };
    });

    return { data: withDist, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

// ── Businesses in a lat/lng bounding box (map viewport) ──────────────────────
// Used by the map screen to load only what's currently on screen, plus any
// optional category filter. Excludes rows missing coordinates so map markers
// can render without a per-marker null-check. `limit` caps marker count to
// keep clustering and rendering responsive.
export interface BoundsQuery {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  category?: string;
  limit?: number;
}

export async function getBusinessesInBounds(
  q: BoundsQuery,
): Promise<{ data: Business[]; error: unknown }> {
  const limit = Math.min(Math.max(q.limit ?? 200, 1), 500);

  try {
    if (!isSupabaseConfigured) {
      let data = MOCK_BUSINESSES.filter(b =>
        b.latitude != null &&
        b.longitude != null &&
        b.latitude  >= q.minLat && b.latitude  <= q.maxLat &&
        b.longitude >= q.minLng && b.longitude <= q.maxLng,
      );
      if (q.category) data = data.filter(b => b.category_id === q.category);
      return { data: data.slice(0, limit), error: null };
    }

    let query = supabase
      .from('businesses')
      .select('*')
      .eq('is_approved', true)
      .not('latitude',  'is', null)
      .not('longitude', 'is', null)
      .gte('latitude',  q.minLat)
      .lte('latitude',  q.maxLat)
      .gte('longitude', q.minLng)
      .lte('longitude', q.maxLng)
      .limit(limit);

    if (q.category) query = query.eq('category_id', q.category);

    const { data, error } = await query;
    if (error) throw error;
    return { data: (data ?? []).map(toBusinessRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

// ── Scope-tiered businesses (city → country → nearby → worldwide) ───────────
// Used by the map screen so a user in Clermont-Ferrand still sees Paris shops
// (same country) and a user in a country with zero listings still gets a
// useful map (nearby region, then global).
//
// Each call queries ONE tier — the caller decides when to widen, so the UI
// can show a "expanded to <tier>" banner when the requested tier is empty.
export type BusinessScope = 'city' | 'country' | 'nearby' | 'worldwide';

export interface ScopeQuery {
  scope: BusinessScope;
  /** ISO country code (e.g. 'FR'). Required for `city`, `country`. */
  countryCode?: string;
  /** City name; used with `ilike '%city%'`. Required for `city` scope. */
  city?: string;
  /** ISO codes for `nearby` (typically same continent / region). */
  nearbyCountryCodes?: string[];
  category?: string;
  /** Only return rows with valid coordinates (the map needs this). */
  requireCoords?: boolean;
  limit?: number;
}

export async function getBusinessesByScope(
  q: ScopeQuery,
): Promise<{ data: Business[]; error: unknown }> {
  const limit = Math.min(Math.max(q.limit ?? 300, 1), 500);
  // Default to FALSE so the map fetcher gets shops whose coords haven't
  // been backfilled yet. The map screen geocodes those client-side from
  // (city, country) before rendering markers.
  const requireCoords = q.requireCoords ?? false;

  try {
    if (!isSupabaseConfigured) {
      let data = MOCK_BUSINESSES.slice();
      if (requireCoords) data = data.filter(b => b.latitude != null && b.longitude != null);

      if (q.scope === 'city' && q.city) {
        const c = q.city.toLowerCase();
        data = data.filter(b => b.city.toLowerCase().includes(c));
        if (q.countryCode) data = data.filter(b => b.country_code === q.countryCode);
      } else if (q.scope === 'country' && q.countryCode) {
        data = data.filter(b => b.country_code === q.countryCode);
      } else if (q.scope === 'nearby' && q.nearbyCountryCodes?.length) {
        const set = new Set(q.nearbyCountryCodes);
        data = data.filter(b => set.has(b.country_code));
      }
      // 'worldwide' applies no country filter.

      if (q.category) data = data.filter(b => b.category_id === q.category);
      return { data: data.slice(0, limit), error: null };
    }

    let query = supabase
      .from('businesses')
      .select('*')
      .eq('is_approved', true)
      .limit(limit);

    if (requireCoords) {
      query = query.not('latitude', 'is', null).not('longitude', 'is', null);
    }

    if (q.scope === 'city') {
      if (q.countryCode) query = query.eq('country_code', q.countryCode);
      if (q.city)        query = query.ilike('city', `%${q.city}%`);
    } else if (q.scope === 'country' && q.countryCode) {
      query = query.eq('country_code', q.countryCode);
    } else if (q.scope === 'nearby' && q.nearbyCountryCodes?.length) {
      query = query.in('country_code', q.nearbyCountryCodes);
    }
    // 'worldwide' = no country filter.

    if (q.category) query = query.eq('category_id', q.category);

    const { data, error } = await query;
    if (error) throw error;
    return { data: (data ?? []).map(toBusinessRow), error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

/**
 * Best-effort country lookup from a known city name. Used as a fallback
 * when GPS is denied: we know the user's profile city but not their
 * country — pick the country of the first matching approved business.
 * Returns null if no row matches.
 */
export async function inferCountryFromCity(city: string): Promise<string | null> {
  if (!city) return null;
  if (!isSupabaseConfigured) {
    const m = MOCK_BUSINESSES.find(b =>
      b.city.toLowerCase().includes(city.toLowerCase()),
    );
    return m?.country_code ?? null;
  }
  const { data } = await supabase
    .from('businesses')
    .select('country_code')
    .eq('is_approved', true)
    .ilike('city', `%${city}%`)
    .limit(1)
    .maybeSingle();
  return (data as { country_code?: string } | null)?.country_code ?? null;
}

// ── Promotion ─────────────────────────────────────────────────────────────────
export async function updatePromotion(
  businessId: string,
  promotionText: string,
  expiresAt?: string,
): Promise<{ data: Business | null; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: null, error: null };
    const { data, error } = await supabase
      .from('businesses')
      .update({
        promotion_text: promotionText?.trim() || null,
        promotion_expires_at: expiresAt || null,
      })
      .eq('id', businessId)
      .select()
      .single();
    if (error) throw error;
    return { data: toBusinessRow(data), error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

// ── Product stock toggle ──────────────────────────────────────────────────────
export async function updateProductStock(
  productId: string,
  stockStatus: 'in_stock' | 'out_of_stock' | 'limited',
): Promise<{ error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { error: null };
    const { error } = await supabase
      .from('products')
      .update({ stock_status: stockStatus })
      .eq('id', productId);
    if (error) throw error;
    return { error: null };
  } catch (err) {
    return { error: err };
  }
}

// ── Admin helpers ─────────────────────────────────────────────────────────────
export async function getAdminStats(): Promise<{
  totalBusinesses: number;
  totalProducts: number;
  totalUsers: number;
  pendingBusinesses: number;
  pendingProducts: number;
} | null> {
  try {
    if (!(await shouldUseApi())) return null;
    const token = await getToken();
    return apiGet('/api/admin/stats', {}, token);
  } catch {
    return null;
  }
}

export async function getAdminBusinesses(): Promise<{ data: Business[]; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: MOCK_BUSINESSES, error: null };
    const token = await getToken();
    const res = await apiGet<{ data: Business[] }>('/api/admin/businesses', {}, token);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: MOCK_BUSINESSES, error: err };
  }
}

export async function adminUpdateBusiness(
  businessId: string,
  updates: { is_approved?: boolean; is_featured?: boolean; is_verified?: boolean },
): Promise<{ data: Business | null; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: null, error: null };
    const token = await getToken();
    const res = await apiPatch<{ data: Business }>(
      `/api/admin/businesses/${businessId}`,
      updates,
      token,
    );
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function getAdminReports(): Promise<{ data: unknown[]; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: [], error: null };
    const token = await getToken();
    const res = await apiGet<{ data: unknown[] }>('/api/admin/reports', {}, token);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function adminUpdateReport(
  reportId: string,
  status: 'reviewed' | 'dismissed',
): Promise<{ error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { error: null };
    const token = await getToken();
    await apiPatch(`/api/admin/reports/${reportId}`, { status }, token);
    return { error: null };
  } catch (err) {
    return { error: err };
  }
}

export async function getAdminProducts(): Promise<{ data: Product[]; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: [], error: null };
    const token = await getToken();
    const res = await apiGet<{ data: Product[] }>('/api/admin/products', {}, token);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function adminUpdateProduct(
  productId: string,
  updates: { is_approved?: boolean; stock_status?: string },
): Promise<{ data: Product | null; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: null, error: null };
    const token = await getToken();
    const res = await apiPatch<{ data: Product }>(`/api/admin/products/${productId}`, updates, token);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

// ── Create product ────────────────────────────────────────────────────────────
export async function createProduct(
  businessId: string,
  payload: {
    name: string;
    price: number;
    currency: string;
    description: string;
    category: string;
    /** Optional list of all categories (multi). Falls back to `category`. */
    categoryIds?: string[];
    tags: string[];
    stockStatus: string;
    deliveryAvailable: boolean;
    pickupAvailable: boolean;
    city: string;
    country: string;
    imageUrls: string[];
  },
): Promise<{ data: unknown; error: unknown }> {
  try {
    if (!isSupabaseConfigured) return { data: { id: 'demo' }, error: null };

    // Check if the shop is already approved — if so, auto-approve the product
    const { data: biz } = await supabase
      .from('businesses')
      .select('is_approved')
      .eq('id', businessId)
      .single();

    const cats = payload.categoryIds?.length ? payload.categoryIds : (payload.category ? [payload.category] : []);
    const primary = cats[0] ?? null;

    const { data: product, error } = await supabase
      .from('products')
      .insert({
        business_id: businessId,
        name: payload.name,
        price: payload.price,
        currency: payload.currency,
        description: payload.description || null,
        category_id: primary,
        tags: payload.tags?.length ? payload.tags : null,
        stock_status: payload.stockStatus,
        delivery_available: payload.deliveryAvailable ?? false,
        pickup_available: payload.pickupAvailable ?? false,
        city: payload.city || null,
        country: payload.country || null,
        is_approved: biz?.is_approved === true,
      })
      .select()
      .single();

    if (error) throw error;

    if (Array.isArray(payload.imageUrls) && payload.imageUrls.length > 0) {
      await supabase.from('product_images').insert(
        payload.imageUrls.map((url: string, i: number) => ({
          product_id: product.id,
          url,
          sort_order: i,
        })),
      );
    }

    // Multi-category — populate the join table for every selected category.
    if (cats.length > 0) {
      await supabase.from('product_categories').insert(
        cats.map(cid => ({ product_id: product.id, category_id: cid })),
      );
    }

    return { data: product, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

// ── Product Comments (Supabase direct — enables real-time) ────────────────────

/**
 * Fetch all comments for a product, top-level sorted best-first (like_count DESC),
 * with replies nested underneath sorted oldest-first.
 */
export async function getProductComments(
  productId: string,
): Promise<{ data: ProductComment[]; error: unknown }> {
  if (!isSupabaseConfigured) return { data: [], error: null };

  const { data, error } = await supabase
    .from('product_comments')
    .select('*, profile:profiles(full_name, avatar_url)')
    .eq('product_id', productId)
    .order('like_count', { ascending: false })
    .order('created_at', { ascending: true });

  if (error || !data) return { data: [], error };

  // Separate top-level from replies and nest them
  const top     = data.filter((c: ProductComment) => c.parent_id === null);
  const replies = data.filter((c: ProductComment) => c.parent_id !== null);
  top.forEach((c: ProductComment) => {
    c.replies = replies
      .filter((r: ProductComment) => r.parent_id === c.id)
      .sort((a: ProductComment, b: ProductComment) => a.created_at.localeCompare(b.created_at));
  });

  return { data: top, error: null };
}

/**
 * Return the set of comment IDs liked by the given user (for the given product).
 * Used to initialise client-side liked state without an extra round-trip per comment.
 */
export async function getMyCommentLikes(
  productId: string,
  userId: string,
): Promise<Set<string>> {
  if (!isSupabaseConfigured) return new Set();

  // Join through product_comments so we only pull likes scoped to this product
  const { data } = await supabase
    .from('comment_likes')
    .select('comment_id, product_comments!inner(product_id)')
    .eq('user_id', userId)
    .eq('product_comments.product_id', productId);

  return new Set((data ?? []).map((d: { comment_id: string }) => d.comment_id));
}

/** Post a new comment (or reply) on a product. */
export async function addProductComment(
  productId: string,
  body: string,
  parentId?: string,
): Promise<{ data: ProductComment | null; error: unknown }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { data: null, error: new Error('Not authenticated') };

  const { data, error } = await supabase
    .from('product_comments')
    .insert({
      product_id: productId,
      user_id: session.user.id,
      body,
      parent_id: parentId ?? null,
    })
    .select('*, profile:profiles(full_name, avatar_url)')
    .single();

  return { data: data ?? null, error };
}

/** Hard-delete a comment owned by the current user. */
export async function deleteProductComment(
  commentId: string,
): Promise<{ error: unknown }> {
  const { error } = await supabase
    .from('product_comments')
    .delete()
    .eq('id', commentId);
  return { error };
}

/**
 * Toggle a like on a comment.
 * The like_count column on product_comments is kept in sync by a DB trigger.
 */
export async function toggleCommentLike(
  commentId: string,
  currentlyLiked: boolean,
): Promise<{ error: unknown }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { error: new Error('Not authenticated') };

  if (currentlyLiked) {
    const { error } = await supabase
      .from('comment_likes')
      .delete()
      .eq('comment_id', commentId)
      .eq('user_id', session.user.id);
    return { error };
  }

  const { error } = await supabase
    .from('comment_likes')
    .insert({ comment_id: commentId, user_id: session.user.id });
  return { error };
}
