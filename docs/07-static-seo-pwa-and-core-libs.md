# Guide: Static Pages, SEO, PWA, Caching & Core Libraries (`src/lib/*`)

## 1. Static & Info Pages
All informational pages share the consistent header/footer wrapper `src/components/InfoPageShell.tsx`:
- `src/app/about/page.tsx` (`/about`) — Brand story for customers & partners across Sohawa, Gujar Khan & Dhok Amb
- `src/app/contact/page.tsx` (`/contact`) — WhatsApp support, email & service areas
- `src/app/faq/page.tsx` (`/faq`) — COD, areas, order tracking, partner onboarding & promo FAQ
- `src/app/privacy-policy/page.tsx` (`/privacy-policy`) — Data collection, GPS usage & cookie security policy
- `src/app/terms/page.tsx` (`/terms`) — Marketplace terms, self-delivery & partner plans

---

## 2. Root Layout, SEO & Structured Data
- **`src/app/layout.tsx`**:
  - Loads `Plus_Jakarta_Sans`, sets global `metadata` (OpenGraph, Twitter cards, canonical, icons, Apple Web App tags), and injects global `Organization` + `WebSite` JSON-LD schema.
  - Mounts global client utilities: `<OfflineGuard />`, `<PwaInstallPrompt />`, and `<SitePresenceTracker />`.
- **`src/lib/seo.ts`**: Centralized `SITE_NAME`, `SITE_TAGLINE`, `getSiteUrl()`, and `SEO_KEYWORDS`.
- **`src/app/robots.ts`** (`/robots.txt`): Allows indexing of public marketplace & restaurant pages; disallows `/partner`, `/admin`, `/api`.
- **`src/app/sitemap.ts`** (`/sitemap.xml`): Dynamically generates URLs for static pages plus every active `/restaurants/[area]/[slug]` from PostgreSQL.

---

## 3. Progressive Web App (PWA) & Offline Architecture
- **`src/app/manifest.ts`** (`/manifest.webmanifest`): Configures standalone app name, theme color (`#E11D48`), and tight zero-border Khaofox icons (`public/icons/khaofox-app-192.png`, `512.png`, `maskable-512.png`, `apple-180.png`).
- **`public/sw.js` (Service Worker `v5`)**:
  - Precaches core assets + warms landing page `/` into `khaofox-pages-v5`.
  - **Offline Behavior**:
    - Navigating to `/` uses Network-First with cached `/` fallback so the landing page still loads offline!
    - Navigating to any other route (`/restaurants/*`, `/track`, `/partner/*`, etc.) requires live internet and falls back to the branded `public/offline.html` screen when offline.
    - Never intercepts `/api/*` or SSE streams.
  - **Web Push Handlers**: Listens to `push` (renders notification with Khaofox icon & vibration) and `notificationclick` (focuses or opens `/track?code=...`).
- **`src/components/OfflineGuard.tsx`**: Registers `/sw.js`, sends `WARM_HOME` once controlled, shows an offline pill banner on `/`, and shows a full branded No Internet overlay with **Retry** + **Go to Home** on other routes when offline.
- **`src/components/PwaInstallPrompt.tsx`**: Captures `beforeinstallprompt` (Android/Desktop Chrome/Edge) and detects iOS Safari to show an install prompt + reusable `<FooterInstallAppButton />`.

---

## 4. Core Backend Libraries (`src/lib/*`)

| File | Responsibility |
| --- | --- |
| `src/lib/db.ts` | Singleton `pg.Pool` (`application_name: "khaofox-web"`, `max: 10`, `idleTimeoutMillis: 60s`, `statement_timeout: 20s`, auto-TLS handling, 1x retry on transient connection timeout). |
| `src/lib/restaurants.ts` | All public restaurant/menu/status/banner reads with multi-layer SWR caching, per-slug in-flight deduplication, `withFreshScheduleStatus()` PKT recomputation, Admin+Partner gated payment fields, variant/addon normalizers, and cache invalidation helpers. |
| `src/lib/site-settings.ts` | Global platform settings (`site_settings` table) with 10s cache, `getSiteSettings()`, `isReferralEnabled()`, `setReferralEnabled()`, and `invalidateSiteSettingsCache()`. |
| `src/lib/referral-helper.ts` | Shared referral code validator & applier (`validateReferralCodeForSignup`, `applyReferralCodeToCustomer`) used across Email Signup, WhatsApp Signup, and 1-Time Password Setup. |
| `src/lib/delivery-pricing.ts` | Shared Haversine km distance, KM-based extra delivery fee, max delivery radius check, free-delivery threshold progress math, packaging fee, effective Busy Mode ETA, and preset cancel reasons. |
| `src/lib/store-hours.ts` | Bulletproof `UTC+05:00` Pakistan Time (PKT) helpers (`isWithinStoreHours`, `computeEffectiveIsOpen`, `getCurrentShiftWindow`, `formatStoreHours`, `formatCurrentKarachiTime`) supporting overnight hours like `11:00 – 01:00`. |
| `src/lib/realtime.ts` | EventEmitter + single PostgreSQL `LISTEN/NOTIFY` client serving BOTH `zeelema_restaurant_status` (for `/api/restaurants/status/stream`) AND `khaofox_partner_orders` (for `/api/partner/orders/stream`) with deduplication. |
| `src/lib/media-fetch.ts` | Decodes & caches binary images from `restaurants`, `menu_items`, `home_banners`, and private `orders.payment_proof_url` for `/api/media/*` endpoints + `invalidateMediaCache()`. |
| `src/lib/partner-bootstrap.ts` | Single parallel server-side data loader for all 10 `/partner/*` pages (strips raw base64 to `/api/media/...` URLs). |
| `src/lib/push.ts` | Server-side `web-push` dispatcher (`sendOrderStatusPush`) that sends live order status notifications and prunes expired 404/410 endpoints. |
| `src/lib/whatsapp.ts` | WhatsApp phone normalizer (`92...`) and non-blocking WhatsApp gateway message sender. |
| `src/lib/auth.ts` / `customer-auth.ts` / `admin-auth.ts` | Separate HMAC-SHA256 signed HTTP-only session cookies + `scrypt` password hashing for Partners, Customers, and Super Admin (all using Next.js 16 `await io()` before time checks). |
| `src/lib/rate-limit.ts` | Lightweight in-memory rate limiter for auth and OTP endpoints. |

---

## 5. Safe Checklist When Making Code Changes
1. **Next.js 16 Rules (`AGENTS.md`)**: Never call `Date.now()` or `useSearchParams()` in a Server/Client page without `await connection()` / `await io()` or a `<Suspense>` boundary.
2. **Cache Invalidation**: Whenever you add a write API that modifies `restaurants`, `menu_items`, `reviews`, or `home_banners`, call `invalidateRestaurantCache(slug)` / `invalidateHomeBannersCache()` / `invalidateMediaCache(key)`.
3. **Never Trust Client Prices**: Keep all checkout price math inside `POST /api/orders` reading live PostgreSQL rows directly.
4. **Always Verify Build**: Run `npm run build` before pushing to verify TypeScript, Turbopack compilation, and all static/dynamic routes.
