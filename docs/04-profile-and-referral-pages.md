# Page Guide: Customer Profile (`/profile`) & Referral Program (`/referral`)

## Routes & Files
- **Customer Profile Page**: `src/app/profile/page.tsx`
- **Referral Program Page**: `src/app/referral/page.tsx`
- **Reusable Customer Panels**: `src/components/CustomerExtrasModal.tsx`
  - `CustomerAddressesPanel` — Saved delivery addresses CRUD (`Home / Office / Village` + Live GPS)
  - `CustomerReferralPanel` — Referral code display, copy, WhatsApp share, apply friend's code, earned coupons
  - `OrderStatusPushButton` — PWA Push notification opt-in button
- **APIs Used**:
  - `GET /api/customer/me` — Session profile + past order history
  - `POST /api/customer/logout` — Clears customer session cookie
  - `GET / POST / DELETE /api/customer/addresses` — Saved addresses management
  - `GET / POST /api/customer/referral` — Referral code generation, stats & friend code redemption

---

## 1. Customer Profile Page (`/profile`)
1. Fetches `GET /api/customer/me` on mount to get `{ customer, orders }`.
2. If not signed in, shows a friendly sign-in prompt linking back to `/` (where the WhatsApp/Email Auth Modal lives).
3. When signed in, displays a responsive 2-column layout:
   - **Profile Header**: Avatar initial, member name, total orders count, and **Logout** button.
   - **Refer & Earn Promo Card**: Direct link to `/referral`.
   - **Account Details Card**: Full Name, Mobile/WhatsApp, Email (auto-normalized to `@whatsapp.khaofox.pk` for WhatsApp-registered accounts), and Default Address.
   - **Saved Delivery Addresses (`CustomerAddressesPanel`)**:
     - Lists saved addresses (`Home`, `Office`, `Village`) with default badge and delete button.
     - Add form with label presets, **Use Live GPS** button (calls `navigator.geolocation` + `GET /api/geocode/reverse` to save exact text address + `latitude`/`longitude`), and limit of 8 saved addresses per customer.
     - First saved address automatically becomes default and syncs to `customers.default_address`.
   - **My Order History (`#orders`)**:
     - Shows all past orders with order code, status badge, itemized summary, total PKR, **Track** link (`/track?code=...&phone=...`), and **Order Again** link (`/restaurants/<area>/<slug>?reorder=...`).

---

## 2. Dedicated Referral Program Page (`/referral`)
1. Wrapped in `<Suspense fallback={<CircleLoader />}>` so `?code=KF-XXXXXX` URL query parameter works cleanly with Next.js 16 prerendering.
2. When a friend opens a shared WhatsApp link (`https://<your-domain>/referral?code=KF-XXXXXX`), `prefilledCode` is automatically passed into `<CustomerReferralPanel initialFriendCode={prefilledCode} />`.
3. **End-to-End Referral Flow**:
   - **Step 1 (Share)**: Every customer gets a unique `KF-XXXXXX` code stored in `customers.referral_code` (auto-generated on first visit to `GET /api/customer/referral`). Copy button copies the code; **WhatsApp** button shares a clickable `/referral?code=KF-XXXXXX` invite message.
   - **Step 2 (Redeem)**: Friend logs in and submits the code via `POST /api/customer/referral`:
     - Validates customer hasn't already applied a referral and isn't using their own code.
     - Creates a `pending` row in `referrals` (`referrer_id`, `referee_id`, `reward_pkr = 150`).
     - Immediately creates a `REF150-XXXX` global promo code in `promo_codes` (`flat`, `Rs. 150`, `min_order_pkr = 500`, valid 30 days) for the friend to use on checkout.
   - **Step 3 (Auto-Reward Referrer)**: Inside `POST /api/orders` (`src/app/api/orders/route.ts`), when the referred friend places their first order, the backend automatically marks the `referrals` row as `rewarded`, creates a `WIN150-XXXX` Rs. 150 promo code for the referrer, and sends the referrer a WhatsApp notification!
4. Also shows a 3-step visual explainer (`Share Your Code` → `Friend Gets Rs. 150 OFF` → `You Earn Rs. 150 Too!`).

---

## 3. Common Developer Changes
- **Change referral reward amount or minimum order**: Update `REFERRAL_REWARD_PKR` and `REFERRAL_MIN_ORDER_PKR` constants in `src/app/api/customer/referral/route.ts` (and the default `min_order_pkr` in `src/app/api/orders/route.ts` referrer reward block).
- **Allow editing customer name/phone**: Add a `PATCH` handler in `src/app/api/customer/me/route.ts` and wire an edit form inside the Account Details card in `src/app/profile/page.tsx`.
