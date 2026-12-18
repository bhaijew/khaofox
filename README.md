# Khaofox — Developer Documentation & Architecture Guide

> **Dil Se, Ghar Tak** — Full-stack local food delivery marketplace built with **Next.js 16 (App Router + Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS 4**, and **Standard PostgreSQL**.

This repository contains complete, per-page developer documentation inside [`docs/`](./docs/) so any engineer can quickly understand how each page, component, API route, caching layer, and database table works before making changes.

---

## Page-by-Page Developer Guides (`docs/`)

| # | Documentation File | Pages & Modules Covered |
| --- | --- | --- |
| 1 | [`docs/01-home-page.md`](./docs/01-home-page.md) | `/` Homepage — `ZeelemaHome`, `HomeBannerSlider` (Admin-gated Referral slides), Real-Time Mobile GPS Header & Bottom Sheet, Slide-Over Filter Drawer, SSE Live Status, Phone/Email + Password Auth Modal with 1-Time Password Setup & Signup Referral Code |
| 2 | [`docs/02-restaurant-and-checkout.md`](./docs/02-restaurant-and-checkout.md) | `/restaurants/[area]` & `/restaurants/[area]/[slug]` — `RestaurantView`, `CustomerQuickLoginModal` (Login-Required Checkout), Admin-Gated EasyPaisa/JazzCash Payment Proof & TID Upload, Variants/Sizes, Add-ons, Popular Badges, Persistent Cart, Free Delivery Bar, KM Fee & Radius, Pre-Order, Saved Addresses, 2-Way Review Replies, 100% Live DB Checkout Pricing |
| 3 | [`docs/03-track-order-page.md`](./docs/03-track-order-page.md) | `/track` — Live 5-step Order Tracker, 15s Auto-Refresh, Pre-Order & Busy Mode ETA, Cancel Reason, PWA Push Notifications |
| 4 | [`docs/04-profile-and-referral-pages.md`](./docs/04-profile-and-referral-pages.md) | `/profile` & `/referral` — Customer Profile, 1-Time Password Setup & Change Password, My Reviews & Restaurant Replies Inbox (2-Way Reply), Saved Delivery Addresses (`Home/Office/Village` + GPS), Order History & Reorder, Admin-Gated `KF-XXXXXX` Referral Sharing Page (`Rs. 150 OFF`) |
| 5 | [`docs/05-partner-dashboard.md`](./docs/05-partner-dashboard.md) | `/partner/*`, `/partner/reviews`, `/partner/login`, `/partner/register` — SSR `partner-bootstrap`, Instant 0ms Tabs & Optimistic UI, Real-Time SSE New-Order Stream (`/api/partner/orders/stream`), Payment Proof Lightbox Viewer, Customer Reviews & Replies (`PartnerReviewsPanel`), Admin-Gated EasyPaisa/JazzCash Settings, Single-Roundtrip Fast Saves & Client Image Compression |
| 6 | [`docs/06-super-admin-dashboard.md`](./docs/06-super-admin-dashboard.md) | `/admin` & `/admin/login` — Restaurant Approvals, Per-Restaurant EasyPaisa/JazzCash Permission Toggle, Platform Settings Tab (Global Referral System ON/OFF), Sponsored Ads, Users & Real-Time Online Visitors + Blocking, Flash Deal Banners Manager, Subscription/Promotion/Deletion Requests |
| 7 | [`docs/07-static-seo-pwa-and-core-libs.md`](./docs/07-static-seo-pwa-and-core-libs.md) | `/about`, `/contact`, `/faq`, `/privacy-policy`, `/terms`, Root `layout.tsx`, SEO (`sitemap`, `robots`, JSON-LD), PWA (`manifest`, `sw.js`, Offline Mode, Push), Caching & Core `src/lib/*` Modules (`site-settings`, `referral-helper`, `realtime` dual channels, private `order-proof` media) |

---

## High-Level System Architecture

```mermaid
flowchart LR
  Browser["Customer / Partner / Admin Browser (PWA)"] --> NextApp["Next.js 16 App Router (SSR + API Routes)"]
  NextApp --> SWR["In-Memory SWR Cache + In-Flight Dedupe\n(Listings, Menus, Status, Reviews, Banners)"]
  NextApp --> DirectDB["Direct Transaction Queries (Zero Cache)\n(Checkout Pricing, Auth, Partner Writes)"]
  SWR --> PG["PostgreSQL Database\n(20 Tables, 56+ Indexes, LISTEN/NOTIFY)"]
  DirectDB --> PG
  NextApp --> SSE["SSE Streams (/api/restaurants/status/stream & /api/partner/orders/stream)"]
  PG --> SSE
  NextApp --> WA["WhatsApp Gateway (after() background)"]
  NextApp --> Push["Web Push Service Worker (after() background)"]
```

### Core Engineering Principles in This Codebase
1. **100% Server-Authoritative Live DB Pricing & Login-Required Ordering**:
   - Client-side pricing (`src/lib/delivery-pricing.ts`) is for instant preview only.
   - `POST /api/orders` strictly requires an authenticated customer session (`401` if logged out), verifies account non-blocked status, validates Admin+Partner-enabled EasyPaisa/JazzCash proof/TID when selected, and reads live `restaurants`, `menu_items` (`price_pkr`, `variants_config`, `addons_config`), and `promo_codes` inside a PostgreSQL transaction before inserting the order and firing a real-time `khaofox_partner_orders` `NOTIFY`.
2. **Multi-Layer Caching with Fast Invalidation & 1-Roundtrip Writes**:
   - High-read endpoints (`/`, `/api/restaurants/status`, `/api/restaurants/[slug]/menu`, `/api/reviews`, `/api/settings`, Home Banners) use in-memory Stale-While-Revalidate (SWR) caches + in-flight request deduplication + HTTP `s-maxage` headers.
   - Partner profile saves use a single `UPDATE ... RETURNING` query + background `after()` `pg_notify`, client-side image compression, and 0ms optimistic UI updates.
   - Every write route calls `invalidateRestaurantCache()` / `invalidateReviewsCache()` / `invalidateHomeBannersCache()` / `invalidateMediaCache()` / `invalidateSiteSettingsCache()`.
   - Schedule `isOpen` status is ALWAYS recomputed fresh against current Pakistan Time (PKT `UTC+05:00`) even on cached hits.
3. **Zero Base64 Bloat in JSON Payloads**:
   - Uploaded logos, banners, dish photos, and private order payment screenshots are served via dedicated binary endpoints (`/api/media/restaurant/[slug]`, `/api/media/menu/[id]`, `/api/media/banner/[id]`, authorized `/api/media/order-proof/[id]`), keeping API JSON payloads tiny.
4. **Next.js 16 Compatibility**:
   - Dynamic server reads use `await connection()` / `await io()` inside `<Suspense>` boundaries (`AGENTS.md` / Next.js 16 Cache Components).
   - Non-blocking side effects (WhatsApp messages, Web Push notifications) run inside Next.js `after()`.

---

## Database Schema Overview (`db/schema.sql`)

| Table | Purpose |
| --- | --- |
| `areas` | Supported service locations (`sohawa`, `gujar-khan`, `dhok-amb`) |
| `restaurants` | Storefront profile, timings, auto-schedule, delivery/KM/free-delivery/packaging/busy settings, GPS pin, sponsor status, Admin-gated EasyPaisa/JazzCash settings (`online_payment_allowed`, `online_payment_enabled`, account numbers & titles) |
| `restaurant_users` | Partner owner/staff login accounts (scrypt hashed passwords) |
| `restaurant_categories` | Custom menu categories per restaurant |
| `menu_items` | Dishes & deals with `price_pkr`, `variants_config` JSONB, `addons_config` JSONB, availability |
| `orders` | Authenticated orders (`cod` / `easypaisa` / `jazzcash`, `payment_tid`, `payment_proof_url`, delivery/pickup, pre-order `scheduled_for`, `packaging_fee_pkr`, `distance_km`, `cancel_reason`, `is_saved`) |
| `order_items` | Immutable snapshot of ordered item names, verified unit prices, and quantities |
| `promo_codes` | Restaurant-specific and global (referral) flat/percent discount coupons |
| `customers` | Customer accounts, `has_custom_password`, `is_blocked`, `last_seen_at`, `referral_code`, `referred_by` |
| `customer_addresses` | Saved customer delivery addresses (`Home` / `Office` / `Village`) with optional GPS coordinates |
| `referrals` | Referrer/referee tracking and Rs. 150 reward coupon issuance |
| `reviews` | Customer ratings (1–5), comments, `customer_id`/`customer_phone`, official `partner_reply`, and customer follow-up `customer_reply` |
| `site_settings` | Global Admin feature toggles (JSONB key-value store, e.g. `referral_enabled`) |
| `home_banners` | Admin-managed homepage Flash Deal banner slides & background images |
| `push_subscriptions` | Browser Web Push subscriptions for live order status notifications |
| `otp_verifications` | Hashed 4-digit WhatsApp/Email OTP codes with expiry & attempt limits |
| `site_visitors` | Anonymous & logged-in live visitor heartbeats for Admin analytics |
| `subscription_requests` | Partner monthly subscription payment proof submissions |
| `promotion_requests` | Partner 3-day / 6-day Sponsor Ad submissions |
| `deletion_requests` | Partner store deletion requests requiring Super Admin approval |

---

## Environment Variables (Names Only — Never Commit Real Values)

Configure these in `.env.local` (development) or your hosting provider's Environment Settings (production):

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Standard PostgreSQL connection string |
| `PG_POOL_MAX` | Optional | Max connections per serverless instance (default `10`) |
| `SESSION_SECRET` | Yes | Random secret string used to HMAC-sign session cookies |
| `ADMIN_EMAIL` | Yes | Super Admin login email |
| `ADMIN_PASSWORD` | Yes | Super Admin login password |
| `NEXT_PUBLIC_SITE_URL` | Yes | Canonical public URL of the deployed site |
| `WHATSAPP_API_URL` | Optional | WhatsApp gateway base URL for OTP & order alerts |
| `WHATSAPP_API_KEY` | Optional | API key for the WhatsApp gateway |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Optional | Web Push VAPID public key (for background closed-app PWA push) |
| `VAPID_PRIVATE_KEY` | Optional | Web Push VAPID private key |
| `VAPID_SUBJECT` | Optional | VAPID contact URI (e.g. `mailto:support@example.com`) |

---

## Local Development Commands

```bash
# Install dependencies
npm install

# Run local development server (Turbopack)
npm run dev

# Type-check & build production bundle
npx tsc --noEmit
npm run build
```

> **Note for Developers:** Before changing any code, read the relevant page guide in [`docs/`](./docs/) and check `AGENTS.md` for Next.js 16 Cache Components rules.
