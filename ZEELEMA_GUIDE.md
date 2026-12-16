# Zeelema — Complete System & Architecture Guide

**Tagline:** *Dil Se, Ghar Tak*  
**Meaning:** *Zeeshan + Haleema*  
**Target Cities:** Small cities starting with **Sohawa** & **Gujar Khan**

---

## 1. Business Model & Operations

- **Food Marketplace:** Customers browse approved local restaurants, filter by city/area and food category, and place orders.
- **Zero Rider & Payment Headache:**
  - **Self-Delivery:** Each restaurant delivers orders using its own rider (or customer chooses **Pick-up**).
  - **Cash on Delivery (COD):** Customer pays cash directly to the restaurant rider upon delivery.
- **Pricing & Revenue:**
  - **Launch Phase (First 6–8 Months):** Completely **FREE** (`Rs. 0`) for restaurants to join and receive orders.
  - **Monthly Subscription:** **Rs. 1,500 / month** after the free launch period.
  - **Location-Based Sponsor Ads:**
    - **Rs. 2,000 / 6 Days** (*Most Popular*) or **Rs. 1,000 / 3 Days** (*Starter Boost*).
    - Sponsored restaurants appear at the **TOP** of **Popular Restaurants** & **All Restaurants** only in their own city, and automatically expire after `sponsor_expires_at`.

---

## 2. Tech Stack

- **Framework:** Next.js `16.5.1` (App Router, Turbopack, Cache Components + `<Suspense>`)
- **Language:** TypeScript + React `19.3.1`
- **Styling:** Tailwind CSS v4 + `lucide-react` icons + `Plus Jakarta Sans` font
- **Database:** **100% Standard PostgreSQL** via `pg` (`src/lib/db.ts`), self-hosted on **Coolify PostgreSQL** (zero vendor SDK lock-in — portable to any VPS/Postgres server by changing `DATABASE_URL`).

---

## 3. PostgreSQL Database Schema (`db/schema.sql`)

| Table | Purpose |
| :--- | :--- |
| `areas` | Active cities/areas (`Sohawa`, `Gujar Khan`) |
| `restaurants` | Public restaurant details, `logo_url`, `banner_url`, `offer_text`, `is_active` (approval flag), `is_sponsored`, `sponsor_expires_at` |
| `restaurant_users` | Isolated auth credentials (`email`, `scrypt` `password_hash`, `role`) linked to `restaurants` |
| `menu_items` | Dishes & deals (`name`, `category`, `price_pkr`, `description`, `is_available`) |
| `orders` | Customer COD orders (`order_code`, `customer_name`, `customer_phone`, `delivery_address`, `total_pkr`, `status`) |
| `order_items` | Line-item snapshots (`item_name`, `unit_price_pkr`, `quantity`) at order time |
| `subscription_requests` | Monthly Rs. 1,500 renewal Transaction IDs (`pending` / `approved` / `rejected`) |
| `promotion_requests` | Sponsor Ad package requests (`3days` / `6days`, `amount_pkr`, `transaction_id`, `status`) |

---

## 4. All Pages & Routes

### Customer-Facing Pages
- `/` (`src/app/page.tsx` + `src/components/ZeelemaHome.tsx`)
  - Custom Area Dropdown (`Sohawa` / `Gujar Khan`), Customer Login/Sign Up popup modal, EN/اردو toggle, Compact Hero + Search, **"What are you craving?"** (`All`, `Biryani`, `Zinger`, `Pizza`, `Karahi`, `BBQ`, `Chai`, `Desserts`), **Popular Restaurants**, **All Restaurants**, and White Footer.
- `/restaurants/[slug]` (`src/app/restaurants/[slug]/page.tsx` + `src/components/RestaurantView.tsx`)
  - Breadcrumb, restaurant logo, delivery/rating info, Available Deals card, sticky **Search in menu** + category tabs, 2-column menu cards with `+` / `- qty +`, **Delivery / Pick-up** toggle, and Cash on Delivery checkout (`POST /api/orders`).

### Restaurant Partner Panel
- `/partner/register` (`src/app/partner/register/page.tsx`) — Register kitchen, view Rs. 1,500/month plan, upload Logo & Cover Banner (`POST /api/partner/register`). New restaurants start with `is_active = FALSE` until approved by Super Admin.
- `/partner/login` (`src/app/partner/login/page.tsx`) — Restaurant owner login (`POST /api/partner/login`).
- `/partner` (`src/app/partner/page.tsx` + `src/components/PartnerDashboard.tsx`) — Responsive Sidebar Dashboard with 5 sections:
  1. **Orders** — Live incoming COD orders & status updates (`pending` → `accepted` → `preparing` → `out_for_delivery` → `delivered`).
  2. **Logo, Banner & Deals** — Upload square Logo, wide Banner, set Deal badge, phone, delivery time (`PATCH /api/partner/profile`).
  3. **Menu & Categories** — Add dishes/deals with preset or custom categories, toggle availability, delete items (`/api/partner/menu`).
  4. **Monthly Subscription** (`/partner/subscription`) — View Rs. 1,500/month plan & submit renewal Transaction ID (`/api/partner/subscription`).
  5. **Promotions & Ads** (`/partner/promotions`) — Book 6-day (Rs. 2,000) or 3-day (Rs. 1,000) Top Sponsor Ad (`/api/partner/promotions`).

### Super Admin Panel
- `/admin/login` (`src/app/admin/login/page.tsx`) — Super Admin login (`POST /api/admin/login`).
- `/admin` (`src/app/admin/page.tsx` + `src/components/SuperAdminDashboard.tsx`)
  - **Approve / Suspend** newly registered restaurants (`PATCH /api/admin/restaurants/[id]`).
  - **Activate / Stop** 6-day Sponsor Ads.
  - **Approve / Reject** Monthly Subscription & Sponsor Ad Transaction IDs (`PATCH /api/admin/requests`).

---

## 5. Security Measures

- **SQL Injection Protection:** All PostgreSQL queries in `src/lib/db.ts` and API routes use parameterized `$1, $2...` placeholders.
- **Password & Session Security:** `crypto.scryptSync` with per-user random salt + `crypto.timingSafeEqual`; `HttpOnly`, `SameSite=Lax`, HMAC-SHA256 signed cookies (`zeelema_partner_session` and `zeelema_admin_session`).
- **Server-Side Totals:** `POST /api/orders` recalculates order totals from PostgreSQL `menu_items` prices on the server (never trusts client totals).
- **Security Headers (`next.config.ts`):** `poweredByHeader: false`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`.

---

## 6. Environment Variables (`.env.local`)

Copy `.env.example` to `.env.local` and configure:
- `DATABASE_URL` — PostgreSQL connection string (Coolify self-hosted PostgreSQL or any Postgres server)
- `SESSION_SECRET` — Long random string (32+ chars) for signing cookies
- `ADMIN_EMAIL` & `ADMIN_PASSWORD` — Super Admin credentials (required in production)

**Commands:**
- `npm run dev` — Start development server on `http://localhost:3000`
- `npm run lint` — Run ESLint
- `npx tsc --noEmit` — Run TypeScript typecheck
- `npm run build` — Build production bundle
