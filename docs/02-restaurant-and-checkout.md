# Page Guide: Restaurant Storefront & Checkout (`/restaurants/[area]/[slug]`)

## Routes & Files
- **Area / Legacy Slug Redirect Route**: `src/app/restaurants/[area]/page.tsx`
  - Handles legacy `/restaurants/<slug>` links by looking up the restaurant and redirecting permanently to `/restaurants/<areaSlug>/<slug>`, or redirects area pages cleanly.
- **Storefront Server Page**: `src/app/restaurants/[area]/[slug]/page.tsx`
  - Handles area spelling aliases (`AREA_ALIAS_MAP`: `soh` → `sohawa`, `gk`/`gujar` → `gujar-khan`, `dokh-amb`/`dhokamb` → `dhok-amb`).
  - Generates dynamic SEO `generateMetadata()` + `Restaurant` & `BreadcrumbList` JSON-LD schema.
  - Loads restaurant + menu via `getRestaurantBySlug(slug)` and renders `<RestaurantView restaurant={restaurant} />`.
- **Main Client Component**: `src/components/RestaurantView.tsx`
- **Shared Pricing Logic**: `src/lib/delivery-pricing.ts`
- **Order Submission API**: `src/app/api/orders/route.ts`
- **Promo Validation API**: `src/app/api/orders/validate-promo/route.ts`
- **Live Menu Poll API**: `src/app/api/restaurants/[slug]/menu/route.ts`
- **Reviews API**: `src/app/api/reviews/route.ts`

---

## 1. Real-Time Storefront Sync (`RestaurantView.tsx`)
1. On mount, subscribes to `EventSource("/api/restaurants/status/stream?slug=...")` AND calls `GET /api/restaurants/[slug]/menu` immediately (bypassing any stale SSR cache).
2. Polls `GET /api/restaurants/[slug]/menu` every `8s` (cached 10s SWR on server) when the tab is visible to keep menu prices, availability (`Sold Out`), ratings, `busyMode`, `deliveryEnabled`, and `pickupEnabled` live.
3. Runs a `2s` local PKT wall-clock interval (`computeEffectiveIsOpen`) so the storefront flips between **Open Now** and **Currently Closed** right on the scheduled minute.
4. Displays live **Busy Mode** badge (`Busy (+15m)`) and adds `busyExtraMins` to the header delivery time automatically.

---

## 2. Menu, Variants, Add-ons & Popular Badges
- **Popular Auto-Badges (`🔥 Popular`)**:
  - Computed in `src/lib/restaurants.ts` (`getRestaurantBySlugLive`) by summing `order_items.quantity` over the last 60 days for non-cancelled orders and flagging the top 3 items (`orderCount > 0`) as `isPopular: true`.
- **Product Sizes / Variants (`item.variants`)**:
  - Menu card shows `from Rs. <minVariantPrice>` and `"X Sizes available"` when variants exist.
  - Clicking `+` or the card opens the **Product Bottom-Sheet Modal** with a **Required Size / Variant Selector** (radio list) plus optional Add-on groups (`Base Sauce`, `Veggies`, `Topping`, `Frequently Bought Together`).
  - Selected variant is saved in `variantByItem[itemId]` and selected add-on names in `addonsExtraByItem[itemId]`.

---

## 3. Persistent Cart & Sticky Mobile Bar
- Cart state (`cart`, `variantByItem`, `addonsExtraByItem`) is persisted in `localStorage` under `khaofox_cart:<restaurant.slug>`.
- Also supports `?reorder=[{"id":"...","qty":1}]` query param (from Profile/Order History 1-Tap Reorder) which takes priority on load.
- On mobile (`lg:hidden`), a fixed bottom pink **Sticky Cart Bar** displays `View Cart • X items` and live `Rs. totalPkr`, opening the slide-in Mobile Cart Drawer.

---

## 4. Smart Checkout Features (`renderCartBody` in `RestaurantView.tsx`)
1. **Delivery vs Self-Pickup Toggles**:
   - Respects live `deliveryEnabled` and `pickupEnabled` from the restaurant. Disabled modes appear struck-through and unclickable.
2. **Free Delivery Progress Bar**:
   - Shown when `orderType === "delivery"` and `restaurant.freeDeliveryMinPkr > 0`.
   - Uses `calculateDeliveryPricing()` to render remaining amount (`"Add Rs. 350 more for FREE Delivery"`), percentage bar, and strikethrough original fee once unlocked.
3. **Distance-Based KM Pricing & Max Delivery Radius**:
   - Auto-loads customer GPS coords from `localStorage.khaofox_live_location` (if < 2 hours old), from Saved Address selection, or when user taps **Live GPS** next to Delivery Address.
   - Calculates Haversine distance (`~X.X km`) from restaurant GPS pin (`restaurant.latitude`, `restaurant.longitude`).
   - Adds `Math.ceil(distanceKm - baseDeliveryKm) * perKmFeePkr` when `distancePricingEnabled` is ON.
   - If `maxDeliveryKm > 0 && distanceKm > maxDeliveryKm`, shows an out-of-range red warning and disables Delivery checkout.
4. **Packaging / Box Fee**:
   - Shown as a dedicated line item when `restaurant.packagingFeePkr > 0`.
5. **Schedule / Pre-Order ("Order for Later")**:
   - Toggle between `Now` and `Pre-Order` (`datetime-local` input, 15 mins to 48 hours ahead).
   - Even when the restaurant is **Currently Closed**, tapping **"Pre-Order for Later"** in the Closed Banner switches `scheduleMode = "later"`, unlocking Add-to-Cart so customers can schedule future orders (e.g. Iftar / Dinner).
6. **Saved Addresses Quick Picker**:
   - Fetches `GET /api/customer/addresses` on mount and renders 1-tap `Home / Office / Village` chips above the Delivery Address box (autofilling both text address and GPS lat/lng).
7. **Promo Code Validation**:
   - Calls `POST /api/orders/validate-promo` for instant UI preview; always re-verified on server during order creation.
8. **Order Confirmation & Push Opt-In**:
   - Displays order code (`ZLM-XXXX`), DB-verified total, `<OrderStatusPushButton />`, and direct link to `/track`.

---

## 5. Server-Side Order Creation (`POST /api/orders`)
> **Security Rule**: Never trust client-submitted prices, totals, or discounts.

Inside a single PostgreSQL `BEGIN ... COMMIT` transaction:
1. Reads live `restaurants` row directly from PostgreSQL (zero cache) and checks `effectiveIsOpen` (or valid `scheduledFor`), `deliveryEnabled` / `pickupEnabled`.
2. Checks `customers.is_blocked` (by logged-in session ID or last-10 digits of phone) using the partial index `idx_customers_blocked_phone`.
3. Fetches live `menu_items` (`price_pkr`, `variants_config`, `addons_config`, `is_available`) directly from PostgreSQL.
4. Computes exact `verifiedUnitPricePkr = matchedDbVariantOrBasePrice + sum(matchedDbAddonPrices)`.
5. Runs `calculateDeliveryPricing()` with DB restaurant rules & customer lat/lng; rejects if `outOfRange` or below `minOrderPkr`.
6. Verifies `promo_codes` directly in PostgreSQL (`is_active = TRUE`, not expired, meets `min_order_pkr`).
7. Inserts `orders` and `order_items`.
8. **Referral Reward Trigger**: If the logged-in customer has a `pending` row in `referrals`, automatically creates a `Rs. 150` global promo code for the referrer, marks the referral `rewarded`, and queues a congratulatory WhatsApp alert.
9. Inside Next.js `after()`, sends WhatsApp notifications to both the customer (with live tracking link) and the restaurant owner (with full itemized order breakdown).

---

## 6. Common Developer Changes
- **Modify delivery fee math**: Edit ONLY `src/lib/delivery-pricing.ts` — both `RestaurantView.tsx` and `POST /api/orders` share this single function so UI and backend always stay 100% identical.
- **Change pre-order time window**: Update the `15 * 60_000` (min) and `48 * 60 * 60_000` (max) checks in `src/app/api/orders/route.ts` and `src/components/RestaurantView.tsx`.
