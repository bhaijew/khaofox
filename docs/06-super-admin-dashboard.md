# Page Guide: Super Admin Dashboard (`/admin`, `/admin/login`)

## Routes & Files
- **Admin Login Page**: `src/app/admin/login/page.tsx` (`POST /api/admin/login`, redirects with `window.location.assign("/admin")`)
- **Admin Dashboard Server Page**: `src/app/admin/page.tsx` (verifies `getAdminSession()` inside `<Suspense>`, redirects to `/admin/login` if unauthenticated)
- **Main Client Component**: `src/components/SuperAdminDashboard.tsx`
- **Flash Banners Manager Component**: `src/components/AdminBannersManager.tsx`
- **Admin APIs**:
  - `src/app/api/admin/login/route.ts` & `src/app/api/admin/logout/route.ts`
  - `src/app/api/admin/overview/route.ts` — Single aggregated overview endpoint (restaurants including `onlinePaymentAllowed`/`onlinePaymentEnabled`, subscriptions, promotions, deletion requests, users, live visitors)
  - `src/app/api/admin/restaurants/[id]/route.ts` — Approve/deactivate restaurant, toggle sponsored ad status, toggle `onlinePaymentAllowed` (EasyPaisa/JazzCash permission), permanent delete
  - `src/app/api/admin/settings/route.ts` — `GET / PATCH` global platform settings (`site_settings` table, e.g. `referralEnabled`)
  - `src/app/api/admin/users/[id]/route.ts` — Block / unblock customer accounts
  - `src/app/api/admin/requests/route.ts` — Approve/reject subscription, promotion, and restaurant deletion requests
  - `src/app/api/admin/banners/route.ts` — Create, toggle active/paused, and delete homepage Flash Deal banners

---

## 1. Authentication Flow (`src/lib/admin-auth.ts`)
- Admin credentials are read strictly from server environment variables (`ADMIN_EMAIL` and `ADMIN_PASSWORD`) with whitespace/quote trimming and timing-safe comparison (`crypto.timingSafeEqual`).
- On success, sets an HTTP-only HMAC-signed cookie (`khaofox_admin_session`) signed with `SESSION_SECRET`.
- If required env vars are missing in production, `POST /api/admin/login` returns a `503` diagnostic message without leaking secrets.

---

## 2. Dashboard Tabs & Capabilities (`SuperAdminDashboard.tsx`)
1. **Verification Queue (`verification`)**:
   - Lists newly registered restaurants (`is_active = FALSE`) awaiting approval.
   - Plays an optional alert chime (`playAdminAlertChime`) on 30-second auto-refresh when a new restaurant registers.
   - 1-click **Approve** (`PATCH /api/admin/restaurants/[id]`) makes the restaurant live on the marketplace immediately and invalidates public caches.
2. **All Restaurants (`restaurants`)**:
   - Filterable by `All`, `Pending`, `Active`, `Sponsored`.
   - Shows 2-month free trial countdown, menu count, order count, delivery time, quick toggles for Active/Inactive and Sponsored status, and a real **EasyPaisa / JazzCash ON/OFF Toggle Switch** (`onlinePaymentAllowed`):
     - When OFF (default): restaurant is locked to Cash on Delivery only and EasyPaisa/JazzCash settings stay hidden from Partner Dashboard.
     - When ON: EasyPaisa/JazzCash settings become visible in that Partner's dashboard so the partner can enter account numbers and enable online transfers. Turning it OFF automatically forces `online_payment_enabled = FALSE` in PostgreSQL.
3. **Users & Live Visitors (`users`)**:
   - Displays **Live Site Visitors** KPI card (`totalOnline`, `loggedInOnline`, `guestOnline`, and top active page paths from `site_visitors` heartbeats within the last 2 minutes).
   - Lists registered customers with green pulsing online indicator (`last_seen_at` within 2 minutes), login method (`WhatsApp` vs `Email`), order count, total spent, search, and `All / Online / Blocked` filter.
   - **Block / Unblock Button** (`PATCH /api/admin/users/[id]`): Blocking a customer immediately invalidates their active session on next heartbeat/API call and prevents login, OTP verification, and placing orders by session or phone number.
4. **Flash Banners (`banners` — `AdminBannersManager.tsx`)**:
   - Create promotional banners for the homepage slider with headline, subtitle, badge text, CTA label/link, color theme, target area (`All Areas` or specific area), and background image (preset food photography OR custom PNG/JPG/WebP upload under 750 KB).
   - 1-click **Active / Paused** toggle and **Delete** (immediately invalidates `getActiveHomeBanners()` cache).
5. **Subscriptions (`subscriptions`)** & **Promotions & Ads (`promotions`)**:
   - Review partner-submitted payment transaction IDs and approve/reject them (`POST /api/admin/requests`). Approving a promotion automatically sets `is_sponsored = TRUE` and extends `sponsor_expires_at` by `3` or `6` days.
6. **Delete Requests (`deletions`)**:
   - Lists restaurant deletion requests submitted by partners with their stated reason.
   - Requires a 2-step confirmation (`Approve & Delete` → `Yes, Delete Permanently`) before permanently deleting the restaurant, or `Reject` to keep it active.
7. **Platform Settings (`settings`)**:
   - Global **Referral Program System ON/OFF** toggle (`GET / PATCH /api/admin/settings` backed by `site_settings`).
   - Turning it OFF immediately hides referral inputs on all signup/password-setup forms, hides Refer & Earn banners/links on Homepage & Profile, shows a paused state on `/referral`, and pauses automatic referral rewards in `POST /api/orders`.

---

## 3. Common Developer Changes
- **Add a new Admin tab**: Add tab ID to `activeTab` union in `SuperAdminDashboard.tsx`, add sidebar button, and mount the new tab component inside `<main>`.
- **Adjust online visitor window**: Update the `INTERVAL '2 minutes'` threshold in `src/app/api/admin/overview/route.ts`.
