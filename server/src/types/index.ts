import type { Request } from 'express';
import type { User } from '@supabase/supabase-js';

export interface AuthRequest extends Request {
  user?: User;
  accessToken?: string;
}

// Transformer helpers — mirrors the transformers in the mobile app's api.ts
export function toBusiness(row: Record<string, unknown>) {
  if (!row) return null;
  const { instagram, tiktok, facebook, website, ...rest } = row as Record<string, unknown>;
  return {
    ...rest,
    social_links:
      instagram || tiktok || facebook || website
        ? { instagram, tiktok, facebook, website }
        : undefined,
  };
}

export function toProduct(row: Record<string, unknown>) {
  if (!row) return null;
  const { product_images, businesses, ...rest } = row as Record<string, unknown>;
  const imgs = Array.isArray(product_images) ? product_images : [];
  return {
    ...rest,
    images: imgs
      .sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
        (a.sort_order as number) - (b.sort_order as number),
      )
      .map((img: Record<string, unknown>) => img.url),
    business: businesses
      ? {
          id: (businesses as Record<string, unknown>).id,
          shop_name: (businesses as Record<string, unknown>).shop_name,
          city: (businesses as Record<string, unknown>).city,
          country: (businesses as Record<string, unknown>).country,
          logo_url: (businesses as Record<string, unknown>).logo_url,
          whatsapp: (businesses as Record<string, unknown>).whatsapp,
        }
      : undefined,
  };
}

export const PRODUCT_SELECT = `
  *,
  product_images (url, sort_order),
  businesses (id, shop_name, city, country, logo_url, whatsapp)
`;

export const COUNTRY_NAMES: Record<string, string> = {
  FR: 'France', DE: 'Germany', GB: 'United Kingdom', US: 'United States',
  CA: 'Canada', NL: 'Netherlands', SE: 'Sweden', NO: 'Norway',
  DK: 'Denmark', BE: 'Belgium', CH: 'Switzerland', AT: 'Austria',
  IT: 'Italy', ES: 'Spain',
};
