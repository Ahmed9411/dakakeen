# Dakakeen — Setup Guide

## Architecture

```
React Native (Expo app)
        ↓  HTTP (EXPO_PUBLIC_API_URL)
   Express.js API  (server/)
        ↓  Supabase JS SDK
     Supabase  (DB · Auth · Storage)
```

---

## 1. Supabase (one-time)

1. Create a free project at https://supabase.com
2. **Settings → API** → copy URL and anon key → paste into `/.env` and `/server/.env`
3. (Optional but recommended) Copy the **Service Role** key → paste into `server/.env`  
   *(without it the server falls back to the anon key — RLS still applies)*
4. **SQL Editor** → run `supabase/schema.sql`, then `supabase/seed.sql`
5. **Storage** → create these public buckets:
   - `business-logos`
   - `business-covers`
   - `product-images`
   - `avatars`

---

## 2. Express API server

```bash
cd server
npm install        # already done
npm run dev        # starts on http://localhost:3001
```

Health check: http://localhost:3001/api/health

### API endpoints

| Method | Path | Auth |
|--------|------|------|
| GET | `/api/businesses` | – |
| GET | `/api/businesses/featured` | – |
| GET | `/api/businesses/new` | – |
| GET | `/api/businesses/by-ids?ids=…` | – |
| GET | `/api/businesses/mine` | ✓ |
| GET | `/api/businesses/:id` | – |
| GET | `/api/businesses/:id/products` | – |
| GET | `/api/businesses/:id/products/all` | ✓ |
| POST | `/api/businesses` | ✓ |
| GET | `/api/products` | – |
| GET | `/api/products/by-ids?ids=…` | – |
| GET | `/api/products/similar/:id` | – |
| GET | `/api/products/:id` | – |
| POST | `/api/products` | ✓ |
| GET | `/api/cities` | – |
| GET | `/api/favorites` | ✓ |
| POST | `/api/favorites/shop` | ✓ |
| POST | `/api/favorites/product` | ✓ |
| POST | `/api/upload` | ✓ |
| GET | `/api/admin/stats` | admin |
| GET | `/api/admin/businesses` | admin |
| PATCH | `/api/admin/businesses/:id` | admin |
| GET | `/api/admin/products` | admin |
| PATCH | `/api/admin/products/:id` | admin |

---

## 3. React Native app

```bash
# From project root
npm install
npm start          # Expo dev server
```

### Device-specific API URL

Edit `EXPO_PUBLIC_API_URL` in `/.env`:

| Device | URL |
|--------|-----|
| iOS Simulator | `http://localhost:3001` |
| Android Emulator | `http://10.0.2.2:3001` |
| Physical device | `http://<your-computer-LAN-ip>:3001` |

### Demo mode

When the Express server is unreachable (no server running), the app automatically falls back to built-in mock data — fully functional for UI development.

---

## Project structure

```
dakakeen/
├── app/                  Expo Router screens
│   ├── (auth)/           Onboarding, Login, Signup
│   ├── (tabs)/           Home, Search, Map, Favorites, Profile
│   ├── shop/[id].tsx     Shop detail
│   ├── product/[id].tsx  Product detail
│   ├── business/         Dashboard, Create, Add-product
│   └── admin/            Admin panel
│
├── src/
│   ├── components/       BusinessCard, ProductCard, Skeleton, …
│   ├── constants/        theme.ts, categories.ts
│   ├── contexts/         AuthContext
│   ├── data/             mockData.ts (fallback)
│   ├── lib/              supabase.ts (auth client)
│   ├── services/api.ts   HTTP client → Express API
│   └── types/            TypeScript types
│
├── server/               Express.js API
│   └── src/
│       ├── index.ts      Entry point, middleware, routes
│       ├── lib/          Supabase admin + user clients
│       ├── middleware/   auth.ts, errorHandler.ts
│       ├── routes/       businesses, products, cities,
│       │                 favorites, upload, admin
│       └── types/        Shared types + transformers
│
└── supabase/
    ├── schema.sql        Full DB schema + RLS
    └── seed.sql          Categories seed
```

---

## Color palette

| Token | Hex | Use |
|-------|-----|-----|
| primary | `#9B1C1C` | Maroon — brand |
| secondary | `#C8956C` | Warm sand |
| background | `#FFFBF7` | Warm white |
| whatsapp | `#25D366` | Contact buttons |
| accent | `#D97706` | Featured / warning |
