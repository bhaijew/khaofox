# Page Guide: Partner Dashboard (`/partner/*`, `/partner/login`, `/partner/register`)

## Routes & Files
- **Auth Pages**:
  - `src/app/partner/login/page.tsx` — Email/password Partner login (`POST /api/partner/login`, redirects with `window.location.assign("/partner")`)
  - `src/app/partner/register/page.tsx` — Restaurant onboarding with City selector (`Sohawa`, `Gujar Khan`, `Dhok Amb`), interactive Leaflet `<LocationPickerMap />`, and mandatory 4-digit WhatsApp OTP verification (`POST /api/partner/register`)
- **Dashboard Routes (All SSR-Preloaded with `loadPartnerBootstrapData`)**:
  - `src/app/partner/page.tsx` (`initialTab="orders"`) — Live Shift Orders
  - `src/app/partner/history/page.tsx` (`initialTab="history"`) — Full Order Archive, Search, Bookmarks & CSV Export
  - `src/app/partner/reviews/page.tsx` (`initialTab="reviews"`) — Customer Reviews & Two-Way Replies
  - `src/app/partner/categories/page.tsx` (`initialTab="categories"`) — Custom Menu Categories
  - `src/app/partner/products/page.tsx` (`initialTab="products"`) — Add & Manage Products
  - `src/app/partner/deals/page.tsx` (`initialTab="deals"`) — Add & Manage Combo Deals
  - `src/app/partner/catalog/page.tsx` (`initialTab="catalog"`) — Unified Products & Deals Catalog
  - `src/app/partner/coupons/page.tsx` (`initialTab="coupons"`) — Restaurant Promo / Coupon Codes
  - `src/app/partner/subscription/page.tsx` (`initialTab="subscription"`) — Monthly Subscription Payment Proof
  - `src/app/partner/promotions/page.tsx` (`initialTab="promotions"`) — 3-Day / 6-Day Sponsor Ads
- **Core Components**:
  - `src/components/PartnerDashboard.tsx` — Main dashboard shell & all tabs
  - `src/components/PartnerReviewsPanel.tsx` — Customer reviews list, Avg Rating / Needs Reply / Replied filters, inline official reply composer & customer follow-up display
  - `src/components/PartnerSalesAnalyticsCard.tsx` — Today / 7-Day / 30-Day KPIs & Top 5 Dishes chart
  - `src/components/ProductVariantsEditor.tsx` — Sizes / Variants builder (Pizza S/M/L, Karahi Half/Full, Biryani Single/Double, custom)
  - `src/components/LocationPickerMap.tsx` — Interactive Leaflet OpenStreetMap pin picker + Live GPS reverse geocode
- **Server Bootstrap & APIs**:
  - `src/lib/partner-bootstrap.ts` & `src/app/api/partner/bootstrap/route.ts`
  - `src/app/api/partner/orders/route.ts`, `src/app/api/partner/orders/[id]/route.ts`, & `src/app/api/partner/orders/stream/route.ts` (Real-Time SSE)
  - `src/app/api/partner/reviews/route.ts` (`GET`, `PATCH` + background WhatsApp customer notification)
  - `src/app/api/media/order-proof/[id]/route.ts` (Private Partner/Admin authorized payment screenshot endpoint)
  - `src/app/api/partner/profile/route.ts`
  - `src/app/api/partner/menu/route.ts` & `src/app/api/partner/menu/[id]/route.ts`
  - `src/app/api/partner/categories/route.ts`
  - `src/app/api/partner/coupons/route.ts`
  - `src/app/api/partner/analytics/route.ts`
  - `src/app/api/partner/subscription/route.ts`
  - `src/app/api/partner/promotions/route.ts`
  - `src/app/api/partner/delete-request/route.ts`

---

## 1. Fast Loading, Zero-Latency Navigation & Fast Save Architecture
1. **SSR Preload (`loadPartnerBootstrapData`)**:
   - Every `/partner/*` Server Component verifies `getPartnerSession()` and calls `loadPartnerBootstrapData(session.restaurantId)` in 1 parallel DB batch on the server, passing `initialData` directly into `<PartnerDashboard />`.
   - All `data:image/...` strings (logos, banners, dish photos, and order payment proofs) are replaced with lightweight `/api/media/...` URLs (keeping payload ~5–15 KB instead of megabytes of base64).
   - `PartnerDashboard` hydrates all state synchronously from `initialData` on Frame 1 with zero loading spinner.
2. **Instant 0ms Sidebar Tab Switching (`navigateTab`)**:
   - Sidebar items are buttons that switch `activeTab` in React state instantly (0ms) and update the browser URL via `window.history.pushState()` + a `popstate` listener for Back/Forward navigation. No full unmount or refetch occurs when switching tabs.
3. **Single-Roundtrip Fast Saves + Optimistic 0ms UI + Client Image Compression**:
   - All `PATCH /api/partner/profile` paths (Store Open/Close, Busy Mode, Timings, Full Settings) run **1 single `UPDATE ... RETURNING`** PostgreSQL query and dispatch `pg_notify` inside Next.js `after()` (cutting 3 sequential cross-region DB roundtrips down to 1).
   - Store Open/Close, Busy Mode, Order Status, Bookmark, Dish Availability, Coupon Toggle/Delete, Category/Dish Delete, and Review Reply all apply **instant 0ms optimistic UI updates** with automatic rollback on failure.
   - `readImageAsDataUrl()` auto-compresses uploaded dish/logo/banner photos via `<canvas>` (max 900px, ~60–120 KB WebP/JPEG) for 8x faster uploads.

---

## 2. Key Partner Features & How They Work

### A. Live Header Controls (Always Accessible)
- **Store Timings Shortcut**: Opens Store Timings & Branding tab.
- **Busy Mode Toggle (`handleToggleBusyMode`)**: Instant `PATCH /api/partner/profile` fast-path adding `+15m / +30m / +45m / +60m` extra prep time live to all customers via SSE without closing the store.
- **Live Store Open / Auto-Closed / Closed Button**:
  - Synced every `2 seconds` with Pakistan Time (`Asia/Karachi` `UTC+05:00`) via `computeEffectiveIsOpen()`.
  - Displays `Store OPEN (Auto)` when open inside schedule, `Auto-CLOSED` (amber) when closed by schedule, or `Store CLOSED` (red) when manually paused.

### B. Live Shift Orders Tab (`activeTab === "orders"`)
- **Sales Analytics (`PartnerSalesAnalyticsCard`)**: Expandable card fetching `GET /api/partner/analytics?range=today|week|month` — displays Total Sales, Delivered/Total, Cancelled, Avg Order Value, and Top 5 Best-Selling Dishes bar chart.
- **Quick "Out of Stock" Toggle Strip**: Expandable drawer right inside Live Orders to filter dishes and flip `isAvailable` (`In Stock` / `Sold Out`) in 1 tap via `PATCH /api/partner/menu/[id]`.
- **Real-Time SSE New Orders + Shift Window Filtering**: Loads only real orders since the current shift's `openingTime` (`GET /api/partner/orders?scope=shift`). Subscribes to `EventSource("/api/partner/orders/stream")` (`khaofox_partner_orders` PostgreSQL `NOTIFY`) so new orders appear **instantly in real time** with an audio chime (`playNewOrderChime`) and live toast, backed by a 12-second fallback poll.
- **Order Cards & Payment Proof Lightbox**:
  - Show payment badge (`Cash on Delivery`, emerald `EasyPaisa`, or amber `JazzCash`), `TID` if provided, and a **"Proof"** button opening a secure Payment Proof Lightbox modal (`/api/media/order-proof/[id]`, verified against `session.restaurantId`).
  - Also show Pre-Order purple badge (`scheduledFor`), distance badge (`~X.X km away`), packaging badge (`Packing Rs. X`), bookmark toggle (`isSaved`), and Cancel Reason badge if cancelled.
  - Status action buttons (`Accept Order` → `Start Preparing` → `Out for Delivery` → `Mark Delivered`) call `PATCH /api/partner/orders/[id]`, which automatically triggers **PWA Web Push + WhatsApp status notifications** to the customer inside `after()`.
  - Clicking **Cancel** opens the **Cancel Order Reason Modal** (preset reason chips + custom text input) so the customer sees why on `/track` and WhatsApp.

### C. Order History & Archive Tab (`activeTab === "history"`)
- Calls `GET /api/partner/orders?scope=history&q=...&status=...&from=...&to=...&savedOnly=...`.
- Supports searching by order code, customer name, phone, address, notes, payment TID, or dish name, viewing payment screenshots, bookmarking important orders, and 1-click **CSV Export**.

### C2. Customer Reviews & Two-Way Replies Tab (`activeTab === "reviews"` — `PartnerReviewsPanel.tsx`)
- Calls `GET /api/partner/reviews` and shows Avg Rating, Needs Reply, and Replied summary cards + filter pills.
- Partner can post, edit, or delete an official reply (`PATCH /api/partner/reviews`, 0ms optimistic UI) which immediately invalidates the public storefront cache (`invalidateReviewsCache(slug)`) AND sends a background WhatsApp notification to the customer with a direct link to `/profile#reviews`.
- Displays any customer follow-up reply (`rv.customerReply`) directly beneath the partner's reply.

### D. Menu, Variants, Add-ons & Media Safety (`products`, `deals`, `catalog`)
- Uses `<ProductVariantsEditor />` for size variants (`variants_config` JSONB) and `<AddonsBuilder />` for optional add-ons (`addons_config` JSONB).
- Dish photos, restaurant logo, and banner are accepted as PNG/JPG/WebP up to 750 KB.
- **Image Protection on Edit**: Both `PATCH /api/partner/profile` and `PATCH /api/partner/menu/[id]` use SQL `CASE WHEN $x::text LIKE '/api/media/%' THEN <col> ELSE $x END` so saving text edits never overwrites stored image data, and call `invalidateMediaCache()` + `invalidateRestaurantCache()` when a new image is uploaded.

### E. Store Timings, Smart Delivery & Danger Zone (`branding`)
- **Opening & Closing Timings**: Supports overnight hours (e.g. `11:00` → `01:00`), `Auto-open & auto-close on schedule (PKT)` checkbox (auto-clears manual pause when enabled), and live PKT clock readout.
- **Smart Delivery Settings**:
  - `Home Delivery` & `Self-Pickup` ON/OFF toggles (enforces at least 1 mode stays ON).
  - `Packaging / Box Fee (Rs.)` and `Free Delivery Above (Rs.)`.
  - `Distance-Based KM Delivery Fee`: Base KM included, Extra Fee per KM, Max Delivery Radius KM + live formula preview.
  - `Busy Mode` extra minutes (`+15m / +30m / +45m / +60m`).
- **Interactive GPS Map (`LocationPickerMap`)**: Lets partner pin exact shop coordinates (`latitude`, `longitude`) used for customer KM fee calculation.
- **Super Admin–Gated EasyPaisa / JazzCash Online Payments**:
  - This entire card is **hidden unless Super Admin enables `onlinePaymentAllowed` for this restaurant**.
  - When enabled by Admin, partner can toggle `onlinePaymentEnabled` ON/OFF (Cash on Delivery remains active by default) and configure EasyPaisa Account Number/Title and/or JazzCash Account Number/Title. `PATCH /api/partner/profile` enforces `CASE WHEN COALESCE(online_payment_allowed, FALSE) THEN ... ELSE FALSE END` server-side.
- **Delete Restaurant Request (`#delete-restaurant-zone`)**: Submits an admin-approval deletion request (`POST /api/partner/delete-request`); partner can cancel a pending request before Super Admin approves it.

---

## 3. Common Developer Changes
- **Add a new Partner tab**: Add tab ID to `PartnerTab` union in `PartnerDashboard.tsx`, add sidebar button using `navigateTab()`, add tab render block, and optionally create a thin SSR page wrapper under `src/app/partner/<tab>/page.tsx` calling `loadPartnerBootstrapData()`.
- **Add a new profile setting**: Add column to `restaurants` in `db/schema.sql`, include in `src/lib/partner-bootstrap.ts`, `src/app/api/partner/profile/route.ts`, `src/lib/restaurants.ts`, and `PartnerDashboard.tsx`.
