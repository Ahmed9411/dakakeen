/**
 * Dakakeen API service
 * Architecture: React Native → Express API → Supabase
 *
 * All data operations go through the Express server.
 * Auth (sign-in / sign-up) stays on the Supabase client directly (via AuthContext).
 * Images are uploaded through the Express /api/upload endpoint.
 * When the API is unreachable (no server running), the app falls back to mock data.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { MOCK_BUSINESSES, MOCK_PRODUCTS, MOCK_CITIES } from '../data/mockData';
import type { Business, Product, SearchFilters } from '../types';

// ── Config ────────────────────────────────────────────────────────────────────
const API_URL =
  (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');

// ── Auth token helper ─────────────────────────────────────────────────────────
async function getToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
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

/** Whether Express API is available (lazy-checked once). */
let _apiReachable: boolean | null = null;
async function isApiReachable(): Promise<boolean> {
  if (_apiReachable !== null) return _apiReachable;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(`${API_URL}/api/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    _apiReachable = res.ok;
  } catch {
    _apiReachable = false;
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
    if (!(await shouldUseApi())) {
      let data = [...MOCK_BUSINESSES];
      const q = filters?.query?.toLowerCase();
      if (q) data = data.filter(b => b.shop_name.toLowerCase().includes(q) || b.city.toLowerCase().includes(q));
      if (filters?.category) data = data.filter(b => b.category_id === filters.category);
      if (filters?.country) data = data.filter(b => b.country_code === filters.country);
      if (filters?.city) data = data.filter(b => b.city.toLowerCase() === filters.city?.toLowerCase());
      if (filters?.delivery_available) data = data.filter(b => b.delivery_available);
      return { data, error: null };
    }
    const res = await apiGet<{ data: Business[] }>('/api/businesses', {
      query: filters?.query,
      category: filters?.category,
      country: filters?.country,
      city: filters?.city,
      delivery_available: filters?.delivery_available ? 'true' : undefined,
    });
    return { data: res.data, error: null };
  } catch (err) {
    return { data: MOCK_BUSINESSES, error: err };
  }
}

export async function getFeaturedBusinesses(): Promise<{ data: Business[]; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: MOCK_BUSINESSES.filter(b => b.is_featured), error: null };
    const res = await apiGet<{ data: Business[] }>('/api/businesses/featured');
    return { data: res.data, error: null };
  } catch (err) {
    return { data: MOCK_BUSINESSES.filter(b => b.is_featured), error: err };
  }
}

export async function getNewBusinesses(limit = 5): Promise<{ data: Business[]; error: unknown }> {
  try {
    if (!(await shouldUseApi())) {
      const data = [...MOCK_BUSINESSES]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, limit);
      return { data, error: null };
    }
    const res = await apiGet<{ data: Business[] }>('/api/businesses/new', { limit: String(limit) });
    return { data: res.data, error: null };
  } catch (err) {
    return { data: MOCK_BUSINESSES.slice(0, limit), error: err };
  }
}

export async function getBusiness(id: string): Promise<{ data: Business | null; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: MOCK_BUSINESSES.find(b => b.id === id) ?? null, error: null };
    const res = await apiGet<{ data: Business | null }>(`/api/businesses/${id}`);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function getMyBusiness(ownerId: string): Promise<{ data: Business | null; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: MOCK_BUSINESSES[0], error: null };
    const token = await getToken();
    const res = await apiGet<{ data: Business | null }>('/api/businesses/mine', {}, token);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function getBusinessesByIds(ids: string[]): Promise<{ data: Business[]; error: unknown }> {
  if (!ids.length) return { data: [], error: null };
  try {
    if (!(await shouldUseApi())) return { data: MOCK_BUSINESSES.filter(b => ids.includes(b.id)), error: null };
    const res = await apiGet<{ data: Business[] }>('/api/businesses/by-ids', { ids: ids.join(',') });
    return { data: res.data, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

// ── Products ──────────────────────────────────────────────────────────────────
export async function getProducts(filters?: SearchFilters): Promise<{ data: Product[]; error: unknown }> {
  try {
    if (!(await shouldUseApi())) {
      let data = [...MOCK_PRODUCTS];
      const q = filters?.query?.toLowerCase();
      if (q) data = data.filter(p => p.name.toLowerCase().includes(q));
      if (filters?.category) data = data.filter(p => p.category_id === filters.category);
      if (filters?.delivery_available) data = data.filter(p => p.delivery_available);
      return { data, error: null };
    }
    const res = await apiGet<{ data: Product[] }>('/api/products', {
      query: filters?.query,
      category: filters?.category,
      country: filters?.country,
      city: filters?.city,
      delivery_available: filters?.delivery_available ? 'true' : undefined,
    });
    return { data: res.data, error: null };
  } catch (err) {
    return { data: MOCK_PRODUCTS, error: err };
  }
}

export async function getProduct(id: string): Promise<{ data: Product | null; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: MOCK_PRODUCTS.find(p => p.id === id) ?? null, error: null };
    const res = await apiGet<{ data: Product | null }>(`/api/products/${id}`);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

export async function getBusinessProducts(businessId: string): Promise<{ data: Product[]; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: MOCK_PRODUCTS.filter(p => p.business_id === businessId), error: null };
    const res = await apiGet<{ data: Product[] }>(`/api/businesses/${businessId}/products`);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

export async function getProductsByIds(ids: string[]): Promise<{ data: Product[]; error: unknown }> {
  if (!ids.length) return { data: [], error: null };
  try {
    if (!(await shouldUseApi())) return { data: MOCK_PRODUCTS.filter(p => ids.includes(p.id)), error: null };
    const res = await apiGet<{ data: Product[] }>('/api/products/by-ids', { ids: ids.join(',') });
    return { data: res.data, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

/** Returns how many products a business currently has and the hard limit (200). */
export async function getProductCount(
  businessId: string,
): Promise<{ count: number; limit: number }> {
  try {
    if (!(await shouldUseApi())) {
      return { count: MOCK_PRODUCTS.filter(p => p.business_id === businessId).length, limit: 200 };
    }
    const token = await getToken();
    const res = await apiGet<{ count: number; limit: number }>(
      `/api/products/count/${businessId}`,
      {},
      token,
    );
    return res;
  } catch {
    return { count: 0, limit: 200 };
  }
}

export async function getMyProducts(businessId: string): Promise<{ data: Product[]; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: MOCK_PRODUCTS.filter(p => p.business_id === 'b1'), error: null };
    const token = await getToken();
    const res = await apiGet<{ data: Product[] }>(
      `/api/businesses/${businessId}/products/all`,
      {},
      token,
    );
    return { data: res.data, error: null };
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
    if (!(await shouldUseApi())) {
      return { data: MOCK_PRODUCTS.filter(p => p.id !== productId && p.category_id === categoryId).slice(0, limit), error: null };
    }
    const res = await apiGet<{ data: Product[] }>(`/api/products/similar/${productId}`, {
      category: categoryId,
      limit: String(limit),
    });
    return { data: res.data, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
}

// ── Cities ────────────────────────────────────────────────────────────────────
export async function getCities(): Promise<{
  data: { city: string; country: string; flag: string; count: number }[];
  error: unknown;
}> {
  try {
    if (!(await shouldUseApi())) return { data: MOCK_CITIES, error: null };
    const res = await apiGet<{ data: { city: string; country: string; flag: string; count: number }[] }>('/api/cities');
    return { data: res.data.length ? res.data : MOCK_CITIES, error: null };
  } catch (err) {
    return { data: MOCK_CITIES, error: err };
  }
}

// ── Favorites ─────────────────────────────────────────────────────────────────
export async function getFavorites(userId: string): Promise<{ shopIds: string[]; productIds: string[] }> {
  try {
    if (!(await shouldUseApi())) return { shopIds: ['b1', 'b2'], productIds: ['p1'] };
    const token = await getToken();
    if (!token) return { shopIds: [], productIds: [] };
    const res = await apiGet<{ shopIds: string[]; productIds: string[] }>('/api/favorites', {}, token);
    return res;
  } catch {
    return { shopIds: [], productIds: [] };
  }
}

export async function toggleFavoriteShop(
  userId: string,
  businessId: string,
  isFavorited: boolean,
): Promise<void> {
  try {
    if (!(await shouldUseApi())) return;
    const token = await getToken();
    if (!token) return;
    await apiPost('/api/favorites/shop', { businessId, isFavorited }, token);
  } catch { /* silent */ }
}

export async function toggleFavoriteProduct(
  userId: string,
  productId: string,
  isFavorited: boolean,
): Promise<void> {
  try {
    if (!(await shouldUseApi())) return;
    const token = await getToken();
    if (!token) return;
    await apiPost('/api/favorites/product', { productId, isFavorited }, token);
  } catch { /* silent */ }
}

// ── Image upload ──────────────────────────────────────────────────────────────
export async function uploadImage(
  bucket: string,
  path: string,
  uri: string,
): Promise<string | null> {
  try {
    const token = await getToken();

    // Build multipart FormData — React Native supports the { uri, name, type } shorthand
    const formData = new FormData();
    formData.append('file', { uri, name: 'image.jpg', type: 'image/jpeg' } as unknown as Blob);
    formData.append('bucket', bucket);
    formData.append('path', path);

    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_URL}/api/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!res.ok) return null;
    const json = (await res.json()) as { url?: string };
    return json.url ?? null;
  } catch {
    return null;
  }
}

// ── Create business ───────────────────────────────────────────────────────────
export async function createBusiness(
  _ownerId: string,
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
  },
): Promise<{ data: unknown; error: unknown }> {
  try {
    if (!(await shouldUseApi())) return { data: { id: 'demo' }, error: null };
    const token = await getToken();
    const res = await apiPost<{ data: unknown }>('/api/businesses', payload, token);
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
    if (!(await shouldUseApi())) return { data: { id: 'demo' }, error: null };
    const token = await getToken();
    const res = await apiPost<{ data: unknown }>('/api/products', { ...payload, businessId }, token);
    return { data: res.data, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}
