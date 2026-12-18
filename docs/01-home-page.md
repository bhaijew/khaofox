# Page Guide: Homepage (`/`)

## Route & Files
- **Server Entry**: `src/app/page.tsx`
- **Main Client Component**: `src/components/ZeelemaHome.tsx`
- **Sub-Components Used**:
  - `src/components/HomeBannerSlider.tsx` — Auto-sliding Flash Deals / Referral banner carousel
  - `src/components/PwaInstallPrompt.tsx` (`FooterInstallAppButton`) — Mobile/Desktop PWA install button in footer
- **Global Root Wrappers** (loaded from `src/app/layout.tsx`):
  - `src/components/OfflineGuard.tsx` — Offline landing cache & No Internet guard
  - `src/components/PwaInstallPrompt.tsx` — Floating PWA install banner
  - `src/components/SitePresenceTracker.tsx` — 45s live visitor heartbeat to `/api/presence`

---

## 1. Server-Side Data Flow (`src/app/page.tsx`)
1. `HomePage` wraps `<HomeContent />` inside `<Suspense fallback={<CircleLoader />}>` (required by Next.js 16 Cache Components).
2. `HomeContent` calls `Promise.all([getPublicRestaurants(), getActiveHomeBanners()])` from `src/lib/restaurants.ts`:
   - `getPublicRestaurants()` returns `{ restaurants, areas }` from the 30s SWR cache and recomputes each restaurant's live `isOpen` against current Pakistan Time (PKT).
   - `getActiveHomeBanners()` returns active `home_banners` sorted by `sort_order ASC` (30s SWR cache).
3. Passes `initialRestaurants`, `areas`, and `initialBanners` as props into `<ZeelemaHome />`.

---

## 2. How Each Component & Section Works

### A. Sticky Top Header & Real-Time Location Selector (`ZeelemaHome.tsx`)
- **Desktop**: Pill dropdown (`areaMenuOpen`) with `"Use Real-Time GPS Location"`, `"All Areas"`, and each active area from DB (`Dhok Amb`, `Gujar Khan`, `Sohawa`). Highlights the GPS-closest area with a green `Nearest` badge.
- **Mobile Header (`md:hidden`)**:
  - Top row: Khaofox logo, quick **Location Icon** (`MapPin` with pulsing green dot when Live GPS is active), Login/Join buttons (when logged out), `EN / اردو` toggle, and Account icon dropdown.
  - Second row: Foodpanda-style **Delivery Location Bar** showing live status (`Live GPS • Auto` / `Delivering to`), active area + distance (`~X.X km`), and 1-tap `Auto / Live` GPS button.
  - Tapping the Location Icon or Delivery Location Bar opens the **Mobile Delivery Location Bottom Sheet** (`mobileLocationSheetOpen`) with restaurant counts per area and `"Use Real-Time GPS Location"`.
- **Real-Time GPS Engine**:
  - Uses `haversineKm()` against known area coordinates + `GET /api/geocode/reverse?lat=...&lng=...` (OpenStreetMap Nominatim with BigDataCloud fallback).
  - Auto-detects nearest area on first visit (unless user explicitly made a manual choice stored in `localStorage.zeelema_area_manual = "1"`).
  - Runs `navigator.geolocation.watchPosition` while in Live GPS mode so moving between areas updates automatically, and stores the resolved address/coords in `localStorage.khaofox_live_location` for checkout prefill.
  - Falls back from high-accuracy GPS to network GPS if indoor GPS times out.

### B. Customer Account Dropdown & Auth Modal (`ZeelemaHome.tsx`)
- On mount, fetches `GET /api/settings` (for global `referralEnabled`) and `GET /api/customer/me` to restore logged-in session + past orders. Also reads `?ref=KF-XXXXXX` from the URL to prefill the signup referral input automatically.
- Listens for the custom `khaofox:user-blocked` window event (dispatched by `SitePresenceTracker` if Super Admin blocks the user) and clears local session immediately.
- **Logged-in User Dropdown** links directly to:
  - `/profile` (`My Profile`)
  - `/referral` (`Refer & Earn — Rs. 150` — **hidden automatically when Super Admin turns Referral System OFF**)
  - `/profile#orders` (`Order History`)
  - Logout (`POST /api/customer/logout`)
- **Password-First Auth Modal (Zero Repeat OTPs)**:
  - **Smart Identifier Check (`POST /api/customer/check-email`)**: Accepts either a **WhatsApp Number** or **Email**. Returning users who already have `has_custom_password = TRUE` go straight to the **Password** screen without sending any OTP!
  - **WhatsApp 1-Time Verification + Password Setup**: New WhatsApp users verify a 4-digit OTP once (`/api/customer/otp/send` → `/api/customer/otp/verify`), then enter **Full Name**, **Password (min 6 chars, required)**, and optional **Referral Code** (when `referralEnabled` is ON) via `POST /api/customer/whatsapp-register`.
  - **1-Time Password Setup for Existing WhatsApp / Google Users**: If a previously registered user without a password logs in via OTP (`needsPasswordSetup: true`), the modal immediately shows the `set_password` step (Password + optional Referral Code → `POST /api/customer/set-password`) so future logins need zero OTPs.
  - **Email Sign Up & Login**: Supports Email/Phone + Password login (`POST /api/customer/login`) and Email signup (`POST /api/customer/register`) with optional Referral Code alongside Password.

### C. Hero Search & Category Strip (`ZeelemaHome.tsx`)
- Search bar filters restaurants live by name, area, offer text, or category.
- `Delivery` / `Pick-up` pill toggle changes card ETA display and appends `?mode=pickup` when opening a restaurant.
- Horizontal/grid category tiles (`All`, `Biryani`, `Zinger`, `Pizza`, `Karahi`, `BBQ`, `Chai`, `Desserts`).

### D. Auto-Sliding Flash Banner Carousel (`HomeBannerSlider.tsx`)
- Filters banners by `selectedArea` (`!b.areaSlug` shows globally; area-specific banners show only in that area).
- Auto-advances every `5.5s` with prev/next arrows and progress dots.
- **Fixed Uniform Height**: `h-[176px] sm:h-[196px]` with real background photography (`imageUrl` or fallback food photo) and directional gradient overlay so slides never resize or jump.
- Clicking a referral CTA banner navigates straight to `/referral`. When Super Admin turns `referralEnabled` OFF in Platform Settings, referral slides are automatically filtered out of `HomeBannerSlider`.

### E. Filter Icon + Slide-Over Filter Drawer (`ZeelemaHome.tsx`)
- Next to the `All Restaurants` heading, a **Filter Icon Button** (`SlidersHorizontal`) shows an active badge when a filter is applied and opens a right-side **Slide-Over Filter Drawer** (`filterDrawerOpen`).
- Supported filters/sorts inside `filteredRestaurants`:
  - `all` — All Kitchens
  - `open` — Open Now (`restaurant.isOpen`)
  - `free_delivery` — Free delivery OR Free Delivery Above Rs. X enabled
  - `fastest` — Sorted ascending by `getEffectiveDeliveryTimeMins()` (accounts for Busy Mode!)
  - `top_rated` — Rating `>= 4.5`, sorted descending
  - `under_500` — `minMenuPricePkr <= 500`
  - `deals` — `hasDeals === true`

### F. Real-Time Restaurant Open/Close & Busy Sync (`ZeelemaHome.tsx`)
- Subscribes to `EventSource("/api/restaurants/status/stream")` for instant updates (`snapshot` and `status` events).
- Also calls `GET /api/restaurants/status` on mount, on tab `visibilitychange`/`focus`, and every `15s` as a serverless-safe fallback.
- Runs a local `2s` wall-clock timer (`computeEffectiveIsOpen`) with zero network calls so restaurants flip between **Open** and **Closed Now** on the exact opening/closing minute in PKT.

---

## 3. Common Developer Changes
- **Add a new city/area**: Insert into PostgreSQL `areas` table, add to `db/seed.sql`, `KNOWN_AREAS` in `ZeelemaHome.tsx`, `AREA_COORDS` in `src/app/api/geocode/reverse/route.ts`, `DEFAULT_CENTERS` in `LocationPickerMap.tsx`, and `ALLOWED_AREAS` in `src/app/api/partner/register/route.ts`.
- **Add a new homepage filter**: Add option to `smartFilter` union, filter logic in `filteredRestaurants`, and option item inside the Filter Drawer in `ZeelemaHome.tsx`.
- **Change banner height or rotation speed**: Edit `h-[176px] sm:h-[196px]` and the `5500`ms interval in `src/components/HomeBannerSlider.tsx`.
