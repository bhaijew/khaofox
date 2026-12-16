# Khaofox — Dil Se, Ghar Tak

**Khaofox** is a modern, full-stack local food delivery marketplace built for **Sohawa & Gujar Khan** (and expandable to any city), supporting **Cash on Delivery (COD)**, **Self-Pickup**, **Real-Time Restaurant Status**, **WhatsApp Order Alerts**, **Partner & Super Admin Dashboards**, and **Progressive Web App (PWA)** installation on mobile and desktop.

---

## Key Features

### Customer Marketplace (`/`, `/restaurants/[area]/[slug]`, `/track`)
- **Area Discovery & GPS Auto-Detection**: Browse restaurants by city/area (`Sohawa`, `Gujar Khan`, or all areas) with GPS auto-detect and saved area preference.
- **English & Urdu (`EN` / `اردو`) Support**: Instant bilingual toggle with RTL layout support.
- **Delivery & Self-Pickup Modes**: Switch seamlessly between delivery (with dynamic delivery fee & minimum order validation) and self-pickup.
- **Rich Menus, Deals & Add-ons**: Categories, combo deals, customizable product add-ons (toppings, veggies, base sauces, frequently bought together), promo/coupon codes, and customer ratings & reviews.
- **Real-Time Open / Closed Status & Store Timings**:
  - Displays each restaurant's opening & closing timings (supports overnight shifts like `11:00 AM – 1:00 AM`).
  - Live updates via **Server-Sent Events (SSE)** + PostgreSQL `LISTEN/NOTIFY` (plus automatic focus/interval fallback) — customers see open/closed status changes instantly without refreshing the page.
  - When a restaurant is closed, **Add to Cart** and **Checkout** are automatically disabled in the UI and blocked server-side (`POST /api/orders`).
- **Customer Accounts & Live Tracking**: Email/password login, WhatsApp OTP registration, past order history with 1-click reorder, and live order tracking at `/track`.
- **Progressive Web App (PWA)**: Installable on Android, iPhone, and Desktop with standalone full-screen mode, custom Khaofox icons, service worker (`public/sw.js`), and an automatic **Install Khaofox App** prompt.

### Partner Dashboard (`/partner`, `/partner/*`)
- **Live Shift Orders (`/partner`)**:
  - Automatically filters live orders to the restaurant's **current business shift** (`Asia/Karachi`, supporting overnight schedules such as `11:00 AM – 1:00 AM`) and starts fresh at the next opening time every day.
  - Real-time 15-second auto-refresh with chime audio notifications and 1-click status progression (`Pending` → `Accepted` → `Preparing` → `Out for Delivery` → `Delivered` / `Cancelled`).
- **Order History, Search & Saved Archive (`/partner/history`)**:
  - Permanent PostgreSQL archive of every previous order.
  - Search by order code (`ZLM-...`), customer name, phone, address, notes, or dish name.
  - Filter by status, date range (`From` / `To`), and **Saved / Bookmarked Orders**, plus 1-click **CSV Export**.
- **Store Timings & Instant Open/Close Toggle**:
  - Instant header **Store OPEN / Store CLOSED** toggle that broadcasts live to all connected customers.
  - Configurable Opening Time, Closing Time, and optional **Auto-Close Outside Hours** schedule enforcement.
- **Full Catalog & Marketing Management**:
  - Custom Categories (`/partner/categories`), Products (`/partner/products`), Deals (`/partner/deals`), Unified Catalog (`/partner/catalog`), Coupons (`/partner/coupons`), Logo/Banner Branding, Monthly Subscriptions (`/partner/subscription`), and Location-Based Sponsor Ads (`/partner/promotions`).

### Super Admin Dashboard (`/admin`)
- Manage all registered restaurants, active/inactive visibility, sponsored ad activations (`3 days` / `6 days`), and subscription/promotion requests.

### Automated WhatsApp Notifications (`src/lib/whatsapp.ts`)
- Powered by a configurable WhatsApp gateway (`WHATSAPP_API_URL` & `WHATSAPP_API_KEY`) and Next.js 16 `after()` for reliable serverless execution:
  - **Restaurant Owner New Order Alert**: Instant formatted order breakdown (order code, items, customer phone, address, notes, COD total, and direct Partner Dashboard link) sent to the restaurant's phone number.
  - **Customer Order Confirmation**: Instant confirmation with order code, total COD amount, and a clickable live tracking link.
  - **Customer OTP Verification**: 4-digit WhatsApp OTP sign-up flow.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js `16.5.1` (App Router, Turbopack, Cache Components, `after()`, `io()`) |
| **UI & Styling** | React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `lucide-react` |
| **Database** | Standard Self-Hosted PostgreSQL (`pg` v8 connection pool + `LISTEN/NOTIFY`) |
| **Realtime** | Server-Sent Events (`/api/restaurants/status/stream`) + PostgreSQL `NOTIFY` |
| **PWA** | Next.js `app/manifest.ts`, custom `public/sw.js`, `PwaInstallPrompt` |
| **Deployment** | Frontend on **Vercel**, Database on **Coolify PostgreSQL** |

---

## Project Structure

```text
├── db/
│   ├── schema.sql               # Full standard PostgreSQL schema (11 tables + indexes)
│   └── seed.sql                 # Initial area/city seed data
├── public/
│   ├── icons/                   # PWA app icons (192, 512, maskable, Apple touch, favicon)
│   ├── categories/              # Food category photography
│   ├── social/                  # Ready-to-post Instagram & TikTok launch graphics
│   ├── favicon.ico              # Multi-resolution browser favicon
│   ├── khaofox-logo.png         # Brand horizontal wordmark + icon
│   ├── khaofox.png              # Brand square icon
│   └── sw.js                    # Lightweight PWA Service Worker
└── src/
    ├── app/
    │   ├── layout.tsx           # Root layout, metadata, viewport, PwaInstallPrompt
    │   ├── manifest.ts          # Dynamic Web App Manifest (/manifest.webmanifest)
    │   ├── page.tsx             # Customer marketplace homepage
    │   ├── track/               # Live order tracking page
    │   ├── restaurants/         # Area redirect & restaurant storefront pages
    │   ├── partner/             # Partner dashboard routes (orders, history, products, deals, etc.)
    │   ├── admin/               # Super Admin dashboard & login
    │   └── api/                 # REST & SSE Route Handlers (orders, partner, admin, customer, status)
    ├── components/
    │   ├── ZeelemaHome.tsx      # Customer marketplace home UI with live SSE status
    │   ├── RestaurantView.tsx   # Storefront menu, cart, add-ons modal, closed-store blocking
    │   ├── PartnerDashboard.tsx # Full partner panel (live shifts, history search, timings, catalog)
    │   ├── SuperAdminDashboard.tsx
    │   └── PwaInstallPrompt.tsx # Native Android/Desktop + iOS Safari install popup
    └── lib/
        ├── db.ts                # PostgreSQL Pool helper with TLS support & auto-retry
        ├── realtime.ts          # In-process + PostgreSQL LISTEN/NOTIFY event bus
        ├── store-hours.ts       # Asia/Karachi timings, overnight shifts & open/close logic
        ├── restaurants.ts       # Cached & live restaurant/menu queries
        ├── whatsapp.ts          # WhatsApp session gateway client
        ├── auth.ts              # Signed Partner session cookies
        ├── customer-auth.ts     # Signed Customer session cookies
        └── admin-auth.ts        # Signed Super Admin session cookies
```

---

## Environment Variables

Copy `.env.example` to `.env.local` for local development (or set these in **Vercel → Project Settings → Environment Variables** for production):

```env
# PostgreSQL connection string (Coolify / Self-Hosted PostgreSQL)
DATABASE_URL="postgresql://zeelema_user:your_password@your_vps_ip:5439/zeelema?sslmode=no-verify"

# Recommended pool size for Vercel serverless
PG_POOL_MAX="5"

# Public site URL (used for clickable WhatsApp order & tracking links)
NEXT_PUBLIC_SITE_URL="https://khaofox.com"

# Session signing secret (REQUIRED in production: 32+ random characters)
SESSION_SECRET="replace-with-long-random-secret-at-least-32-chars"

# Super Admin credentials (REQUIRED in production)
ADMIN_EMAIL="admin@zeelema.pk"
ADMIN_PASSWORD="replace-with-strong-admin-password"

# WhatsApp Session Gateway (New Order Alerts, Customer Confirmations, OTP)
WHATSAPP_API_URL="https://wa.solewhat.store/api/messages/db49a/send"
WHATSAPP_API_KEY="replace-with-your-whatsapp-api-key"
```

---

## Database Setup

Run the schema and initial seed once against your PostgreSQL database:

```bash
psql "$DATABASE_URL" -f db/schema.sql
psql "$DATABASE_URL" -f db/seed.sql
```

Core tables created:
`areas`, `restaurants`, `restaurant_users`, `restaurant_categories`, `menu_items`, `orders`, `order_items`, `promo_codes`, `subscription_requests`, `promotion_requests`, `customers`, `reviews`, and `otp_verifications`.

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local

# 3. Start development server (Turbopack)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js 16 Turbopack dev server |
| `npm run build` | Build optimized production bundle & run TypeScript verification |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint checks |

---

## Production Deployment (Vercel + Self-Hosted PostgreSQL)

1. Import this repository into **Vercel**.
2. Add all environment variables from `.env.example` under **Project Settings → Environment Variables** (`DATABASE_URL`, `PG_POOL_MAX`, `NEXT_PUBLIC_SITE_URL`, `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `WHATSAPP_API_URL`, `WHATSAPP_API_KEY`).
3. Ensure your PostgreSQL database port (e.g., Coolify PostgreSQL public proxy) is reachable from Vercel with TLS enabled.
4. Click **Deploy** — Vercel builds and serves all static, partial-prerendered, and dynamic routes automatically over HTTPS (enabling full PWA installation on Android, iOS, and Desktop).
