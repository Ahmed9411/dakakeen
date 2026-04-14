-- ============================================================
-- DAKAKEEN - Seed Data
-- Run after schema.sql
-- ============================================================

-- Categories
INSERT INTO public.categories (id, name, name_ar, icon, color, sort_order) VALUES
  ('food', 'Sudanese Food', 'أكل سوداني', '🍲', '#C53030', 1),
  ('grocery', 'Groceries', 'بقالة', '🛒', '#2563EB', 2),
  ('restaurant', 'Restaurants', 'مطاعم', '🍽️', '#D97706', 3),
  ('clothing', 'Clothing', 'ملابس', '👗', '#7C3AED', 4),
  ('fabric', 'Tobes & Fabrics', 'أقمشة وتوبات', '🧣', '#0891B2', 5),
  ('perfume', 'Perfumes', 'عطور', '🌸', '#DB2777', 6),
  ('beauty', 'Beauty', 'جمال', '💄', '#E11D48', 7),
  ('accessories', 'Accessories', 'إكسسوارات', '💍', '#B45309', 8),
  ('electronics', 'Electronics', 'إلكترونيات', '📱', '#1D4ED8', 9),
  ('books', 'Books', 'كتب', '📚', '#065F46', 10),
  ('cultural', 'Cultural', 'تراث', '🎭', '#92400E', 11),
  ('services', 'Services', 'خدمات', '🛠️', '#374151', 12),
  ('home_business', 'Home Business', 'أعمال منزلية', '🏠', '#047857', 13),
  ('other', 'Other', 'أخرى', '📦', '#6B7280', 14)
ON CONFLICT (id) DO NOTHING;

-- Note: Businesses and products should be seeded with real user UUIDs from auth.users
-- The mock data in src/data/mockData.ts is used for the demo/development mode
-- Once you connect Supabase, create real business profiles through the app
