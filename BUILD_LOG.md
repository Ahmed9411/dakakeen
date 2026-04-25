# Dakakeen — Build Log

> Generated 2026-04-25. Summary of features added across this iteration cycle.
> One section per user prompt: what they asked for, what changed, where to find it.

## Contents

1. [Admin role lockdown](#1-admin-role-lockdown)
2. [Auth screens redesign (dark theme)](#2-auth-screens-redesign-dark-theme)
3. [Profile editing & accurate stats](#3-profile-editing--accurate-stats)
4. [Map view — initial implementation](#4-map-view--initial-implementation)
5. [Map view — country fallback ladder](#5-map-view--country-fallback-ladder)
6. [Map view — Paris geocoding fix](#6-map-view--paris-geocoding-fix)
7. [Admin shop visibility on profile](#7-admin-shop-visibility-on-profile)
8. [Dashboard products grid](#8-dashboard-products-grid)
9. [Auth cover image](#9-auth-cover-image)

---

## SQL migrations applied

| File | Purpose |
| ---- | ------- |
| [011_admin_role_lockdown.sql](supabase/migrations/011_admin_role_lockdown.sql) | `admin_emails` table; `profiles.role` enum constraint; sanitised `handle_new_user` trigger; `enforce_role_policy` BEFORE-UPDATE trigger that blocks self-promotion to admin and email tampering |
| [012_profile_fields_and_avatars.sql](supabase/migrations/012_profile_fields_and_avatars.sql) | Adds `profiles.city` and `profiles.bio` columns (with a 500-char check on bio); creates the `avatars` storage bucket; owner-scoped storage RLS keyed on `(storage.foldername(name))[1] = auth.uid()::text` |

Both migrations are idempotent and have been run in Supabase.

---

## 1. Admin role lockdown

**Prompt summary** — *"Normal users with different emails can still reach the admin page. Only specific admin emails should access admin. Block 'admin' as a signup role. Validate from the database, not just frontend."*

**Why** — The existing `Users can update own profile` RLS policy let any signed-in user run `UPDATE profiles SET role = 'admin' WHERE id = auth.uid()`. The server's `requireAdmin` middleware then trusted that DB role. Result: trivial privilege escalation in two SQL calls.

**Pages / sections touched**
- [supabase/migrations/011_admin_role_lockdown.sql](supabase/migrations/011_admin_role_lockdown.sql) (new)
- [src/constants/admin.ts](src/constants/admin.ts) (new — client allowlist mirror)
- [src/contexts/AuthContext.tsx](src/contexts/AuthContext.tsx) — `SignupRole` export, `isAdmin` derived flag, `signUp` coerces role
- [app/(auth)/signup.tsx](app/(auth)/signup.tsx) — Customer / Business Owner role selector
- [app/admin/index.tsx](app/admin/index.tsx) — strict redirect for non-admins
- [app/(tabs)/profile.tsx](app/(tabs)/profile.tsx) — admin link gated by `isAdmin`
- [server/src/middleware/auth.ts](server/src/middleware/auth.ts) — env-driven `ADMIN_EMAILS` allowlist + DB role check

**What changed**
- `public.admin_emails(email PK)` is now the canonical allowlist. RLS on this table denies all client access; only `SECURITY DEFINER` triggers see it.
- `handle_new_user()` rewritten to map any incoming role outside `customer/business_owner` to `'customer'`, and to set `'admin'` only when the new email is in `admin_emails`.
- `enforce_role_policy()` BEFORE-UPDATE trigger raises if a client (`auth.uid()` non-null) tries to promote anyone to admin, demote an admin, or change `email`. Service-role + `SECURITY DEFINER` triggers bypass.
- Existing rows synced: any allowlisted email is set to `'admin'`; any non-allowlisted row with `'admin'` is reset to `'customer'`.
- Client `isAdmin` requires BOTH the email allowlist AND DB role — defence in depth.
- Signup screen has a two-card role picker. `'admin'` is never a UI option.
- Server middleware reads `ADMIN_EMAILS` from env (defaults to `nmerahmmed@gmail.com`) and rejects any caller not in the allowlist, even if the DB role says otherwise.

**Key code references**
- Trigger: [011_admin_role_lockdown.sql:101-129](supabase/migrations/011_admin_role_lockdown.sql)
- isAdmin derivation: [src/contexts/AuthContext.tsx](src/contexts/AuthContext.tsx)
- Server allowlist: [server/src/middleware/auth.ts](server/src/middleware/auth.ts)

---

## 2. Auth screens redesign (dark theme)

**Prompt summary** — *"Make sign in / sign up similar to this image"* (dark glossy mock with bright blue CTA, social-auth pills, big "Login ✦" / "Create an account" titles).

**Why** — Existing screens used the cream/forest-green light theme that didn't match the more premium, dark, modern auth aesthetic the user wanted.

**Pages / sections touched**
- [app/(auth)/login.tsx](app/(auth)/login.tsx) — full rewrite
- [app/(auth)/signup.tsx](app/(auth)/signup.tsx) — full rewrite

**What changed**
- Self-contained dark `auth` palette per file (`#070A12` bg, `#3B6AFF` primary, `#FFFFFF` text). Light theme of the rest of the app is untouched.
- **Login**: hero strip with brand badge sliding into a card panel; big "Login ✦" title with دكاكين pill; inline labelled email/password fields; eye toggle; demo-mode banner + ghost demo button; "Browse without account" preserved.
- **Signup**: back button, two-line "Create an account" title, three social pills (Google / Facebook / Apple — show "coming soon" alert; no fake auth), inline labelled fields with hairline dividers, role selector preserved, blue Register CTA.
- Inline `TextInput` with custom dark styling — shared `Input`/`Button` components are untouched (used by every other screen).

---

## 3. Profile editing & accurate stats

**Prompt summary** — *"Allow editing avatar / name / phone / city / bio. New users see 4 saved shops, 3 saved items, 12 reviews — that's wrong. Stats must be per-user real."*

**Why** — `app/(tabs)/profile.tsx` had `setStats({ savedShops: 4, savedProducts: 3, reviews: 12 })` as a fallback whenever `user?.id` was falsy. Right after signup, `user` resolves async — fake numbers flashed and stuck. Avatar button was a no-op `TouchableOpacity` and the schema had no city/bio columns.

**Pages / sections touched**
- [supabase/migrations/012_profile_fields_and_avatars.sql](supabase/migrations/012_profile_fields_and_avatars.sql) (new)
- [src/types/index.ts](src/types/index.ts) — `Profile` adds `city?` and `bio?`
- [app/profile/edit.tsx](app/profile/edit.tsx) — full rewrite
- [app/(tabs)/profile.tsx](app/(tabs)/profile.tsx) — stats logic rewritten with realtime subs

**What changed**
- Migration 012 adds `city` and `bio` columns and creates an owner-scoped `avatars` bucket policy (path must be `<uid>/...`).
- Edit screen: `expo-image-picker` square selector → `uploadImage('avatars', '<uid>/avatar_<ts>.jpg')` → `updateProfile({ avatar_url })`. Adds City and Bio fields (multiline, 500-char counter). Avatar badge shows spinner while uploading.
- Stats: hardcoded fallback removed. Unauthenticated/demo → `0/0/0`. Real users hit three `count: 'exact', head: true` queries with `.eq('user_id', uid)`. Two realtime channels (`favorites`, `reviews`) with server-side `filter: user_id=eq.${uid}` re-fetch counts on save/unsave/review/delete.

**Key code references**
- Avatar RLS: [012_profile_fields_and_avatars.sql:42-72](supabase/migrations/012_profile_fields_and_avatars.sql)
- Stats with realtime: [app/(tabs)/profile.tsx](app/(tabs)/profile.tsx) — search for `profile-stats-favorites-` and `profile-stats-reviews-`

---

## 4. Map view — initial implementation

**Prompt summary** — *"Display all shops on the map with markers, clustering, Near Me filter, smooth UX, performance-aware (no loading the world)."*

**Why** — Original `app/(tabs)/map.tsx` did `getBusinesses()` with no filter and loaded every approved shop globally on mount. No clustering. Markers were emoji-only. Pan/zoom didn't refetch.

**Pages / sections touched**
- [app/(tabs)/map.tsx](app/(tabs)/map.tsx) — full rewrite
- [src/services/api.ts](src/services/api.ts) — new `getBusinessesInBounds` helper

**What changed**
- Three viewport-aware modes: `bounds` (default — bounding-box query of the visible region, debounced 350 ms on `onRegionChangeComplete`), `near-me` (RPC `businesses_nearby`), `city` (city + country fallback).
- Marker cap of 200 per fetch.
- Lightweight in-memory grid clustering (6×6 buckets) when `latitudeDelta > 0.25` or > 12 markers — no new dependency.
- Cluster taps zoom into the cluster's bounding box; single markers show a logo image (with category-emoji fallback).
- Preview card slides up over the map showing cover/logo, verified tick, category, city, delivery badge, star rating + review count.

> Replaced in step 5 below — bounding-box default proved too strict for a country-wide marketplace.

---

## 5. Map view — country fallback ladder

**Prompt summary** — *"I'm in Clermont-Ferrand but Paris shops should still appear because both are in France. Show shops with priority: my city → my country → nearby countries → worldwide. Add filters and auto-expand."*

**Why** — Step 4's bounding-box query meant a French user starting at GPS in Clermont-Ferrand only saw shops within ~17 km. Paris (~390 km away) was filtered out at the SQL layer.

**Pages / sections touched**
- [src/services/api.ts](src/services/api.ts) — added `getBusinessesByScope` (4-tier query) and `inferCountryFromCity`
- [app/(tabs)/map.tsx](app/(tabs)/map.tsx) — replaced bounding-box default with the scope ladder

**What changed**
- New `BusinessScope = 'city' | 'country' | 'nearby' | 'worldwide'`. Each call queries one tier — caller decides when to widen.
- `NEARBY_BY_COUNTRY` map derived from the existing `region` field on `COUNTRIES` (so France → all 12 European codes; US → US+Canada).
- Fetch ladder: walks `[city, country, nearby, worldwide]` from the requested tier; first non-empty tier wins. Banner: *"No shops in Clermont-Ferrand — showing France instead."*
- `fitToCoordinates` zooms the camera to the result set so users actually see the spread.
- GPS-denied fallback: uses `profile.city` then `inferCountryFromCity` to recover a country.
- UI: 4 scope chips (`📍 City`, `🇫🇷 France`, `🌍 Europe`, `🌐 Worldwide`) — chips disable when the input data isn't available.

---

## 6. Map view — Paris geocoding fix

**Prompt summary** — *"There are shops with city = Paris but they don't appear. Geocode shops missing coordinates. Fall back to city/country geocoding. Add debug logs."*

**Why** — `createBusiness` was never writing `latitude`/`longitude`. Every shop in the DB had `NULL` coords. The map's `.not('latitude', 'is', null)` filter dropped 100% of rows. The "Paris missing" symptom was actually "no shops anywhere".

**Pages / sections touched**
- [src/services/api.ts](src/services/api.ts) — `createBusiness` accepts `latitude`/`longitude`; `getBusinessesByScope` defaults `requireCoords` to `false`
- [app/business/create.tsx](app/business/create.tsx) — geocode on submit
- [app/(tabs)/map.tsx](app/(tabs)/map.tsx) — client-side geocoding fallback with cache + debug logs

**What changed**
- `createBusiness` payload now takes `latitude?` and `longitude?` and writes both into the insert row.
- Create flow runs three geocode attempts before insert: full address → city + country → country alone. Falls back to NULL if all three fail (shop is still created, map will geocode later).
- Map fetcher pulls shops without coords too. `enrichWithCoords(items)` splits into `ready` / `needsGeocoding`, de-dups the latter by `(city, country)`, and resolves each unique pair once via `Location.geocodeAsync` into a module-scoped cache.
- Logging: every dropped shop produces a single `console.warn` with the reason — `"hiding shop X (id=...): no coordinates and no city to geocode"`, `"geocode returned 0 results for 'Paris, France'"`, etc.

**Key code references**
- Geocode at create: [app/business/create.tsx](app/business/create.tsx) — `candidates = [address+city+country, city+country, country]`
- Client cache + enrichment: [app/(tabs)/map.tsx](app/(tabs)/map.tsx) — `geocodeCache` + `enrichWithCoords`

---

## 7. Admin shop visibility on profile

**Prompt summary** — *"As an admin with this email I have a shop but you hid it. Fix it."*

**Why** — When introducing `isAdmin` in step 1, the profile screen condition was flipped to `!isAdmin`, which hid the entire "My Store" section for admins — including those who legitimately own a shop.

**Pages / sections touched**
- [app/(tabs)/profile.tsx](app/(tabs)/profile.tsx)

**What changed**
- Single-line condition flip: `{!isAdmin && ...}` → `{(hasStore || !isAdmin) && ...}`.
- Result: admin who owns a shop sees the full **My Business / Add Product / Analytics** menu *and* the **Admin Dashboard** link below it. Admin without a shop still doesn't see the "Open Your Store" CTA (they're not the target).

---

## 8. Dashboard products grid

**Prompt summary** — *"Products on the shop dashboard must display in a vertical grid layout. 2 columns on mobile. Compact cards with image, name, price, status, edit/delete."*

**Why** — Dashboard rendered each product as a horizontal row card and showed only `myProducts.slice(0, 5)`. The user wanted a proper grid with all products visible.

**Pages / sections touched**
- [app/business/dashboard.tsx](app/business/dashboard.tsx)

**What changed**
- New responsive width separate from stats/quick-actions: `productCols = isWide ? 3 : 2; productCardWidth = (width - …) / productCols`.
- `myProducts.slice(0, 5)` removed — all products render. The "Manage All Products" link below stays for search/sort/bulk-delete.
- Card layout swapped from row to vertical stack: square image (with corner "Pending" badge overlay) → name → price → stock pill → Edit/Delete actions row.
- Grid uses `flexDirection: 'row'` + `flexWrap: 'wrap'` + `gap: spacing.md`. Outer `ScrollView` provides vertical scroll.

---

## 9. Auth cover image

**Prompt summary** — *"Use this photo as background / cover image for sign in and sign up pages."*

**Why** — User wanted a real photo on both auth screens. Previously they showed only the dark gradient with a brand badge.

**Pages / sections touched**
- [app/(auth)/login.tsx](app/(auth)/login.tsx)
- [app/(auth)/signup.tsx](app/(auth)/signup.tsx)
- [assets/cover.png](assets/cover.png) — saved by the user

**What changed**
- Both screens use `<ImageBackground source={require('../../assets/cover.png')}>` as the hero with a `LinearGradient` overlay (`rgba(7,10,18,0.35) → 0.75 → solid #070A12`) so the bottom of the hero blends into the form area.
- **Login**: 320 px hero with the photo and two ✦ accents; back button anchored top-left.
- **Signup**: new 220 px hero strip at the top; form body slides up with `marginTop: -24` and rounded top corners overlapping the photo's lower edge.
- Both screens reference the same filename — overwriting `assets/cover.png` swaps the visual everywhere.

---

## Files changed (flat index)

| File | Role this cycle |
| ---- | --------------- |
| [supabase/migrations/011_admin_role_lockdown.sql](supabase/migrations/011_admin_role_lockdown.sql) | Admin allowlist + role enum + self-promotion trigger |
| [supabase/migrations/012_profile_fields_and_avatars.sql](supabase/migrations/012_profile_fields_and_avatars.sql) | Adds city/bio columns; owner-scoped avatars storage RLS |
| [src/types/index.ts](src/types/index.ts) | Profile gains `city?` and `bio?` |
| [src/constants/admin.ts](src/constants/admin.ts) | Client mirror of the admin email allowlist |
| [src/contexts/AuthContext.tsx](src/contexts/AuthContext.tsx) | `isAdmin` flag + `SignupRole` + role-coerced `signUp` |
| [src/services/api.ts](src/services/api.ts) | `getBusinessesInBounds`, `getBusinessesByScope`, `inferCountryFromCity`, lat/lng on `createBusiness` |
| [server/src/middleware/auth.ts](server/src/middleware/auth.ts) | Env-driven admin allowlist; strict `requireAdmin` |
| [app/_layout.tsx](app/_layout.tsx) | (no functional change this cycle — already had admin route) |
| [app/(auth)/login.tsx](app/(auth)/login.tsx) | Dark redesign + cover image hero |
| [app/(auth)/signup.tsx](app/(auth)/signup.tsx) | Dark redesign + role selector + cover image hero |
| [app/(tabs)/profile.tsx](app/(tabs)/profile.tsx) | `isAdmin` gating, shop-section logic, accurate per-user stats with realtime |
| [app/(tabs)/map.tsx](app/(tabs)/map.tsx) | Scope ladder (city → country → nearby → worldwide), clustering, geocoding fallback |
| [app/admin/index.tsx](app/admin/index.tsx) | Strict redirect for non-admins; uses `isAdmin` from context |
| [app/profile/edit.tsx](app/profile/edit.tsx) | Avatar picker + upload + city + bio |
| [app/business/create.tsx](app/business/create.tsx) | Geocode at submit; passes lat/lng to `createBusiness` |
| [app/business/dashboard.tsx](app/business/dashboard.tsx) | Products vertical grid (2 / 3 cols), no slice |
| [assets/cover.png](assets/cover.png) | Auth hero photo (replaces placeholder) |

---

## Follow-ups & known limitations

These were flagged in passing and are NOT yet implemented. Pick up when relevant:

- **Lat/lng index** for `businesses` once the table grows past ~10k rows:
  ```sql
  CREATE INDEX IF NOT EXISTS businesses_lat_lng_idx
    ON public.businesses (latitude, longitude)
    WHERE is_approved = TRUE
      AND latitude  IS NOT NULL
      AND longitude IS NOT NULL;
  ```
- **One-shot geocoding backfill** for existing shops with NULL coords. Two paths: an admin-only "Geocode missing shops" button in the Admin Dashboard, or a Node script using the service-role key + a real geocoding provider (Mapbox / Google) so it doesn't depend on each user's device.
- **`profile.country` column** so the GPS-denied fallback doesn't have to infer from a single business row. Cleaner once the user base grows.
- **Clustering library** — current implementation is an in-memory 6×6 grid bucket. For very high marker counts, swap to `react-native-map-clustering` or `supercluster` (drop-in around the `clusters = useMemo(...)` call).
- **Infinite scroll** on the dashboard product grid — once a shop crosses ~50 products, switch the outer `ScrollView` to a `FlatList` with `numColumns={productCols}`.
- **Admin reassignment tool** for shops whose `owner_id` doesn't match the current `auth.uid()` (e.g., recreated user accounts).
- **Real social sign-in** for the Google / Facebook / Apple pills on the signup screen — currently they just show a "coming soon" alert.
- **`ADMIN_EMAILS` env var** on the server — defaults to `nmerahmmed@gmail.com` if unset; set explicitly in production for clarity.

---

*End of build log.*
