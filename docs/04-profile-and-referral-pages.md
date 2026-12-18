# Page Guide: Customer Profile (`/profile`) & Referral Program (`/referral`)

## Routes & Files
- **Customer Profile Page**: `src/app/profile/page.tsx`
- **Referral Program Page**: `src/app/referral/page.tsx`
- **Reusable Customer Panels**: `src/components/CustomerExtrasModal.tsx`
  - `CustomerAddressesPanel` — Saved delivery addresses CRUD (`Home / Office / Village` + Live GPS)
  - `CustomerReferralPanel` — Personal referral code display, copy, WhatsApp share (`/?ref=KF-XXXXXX`), welcome & earned coupons (friend code entry form intentionally removed — codes are entered only at Sign Up / 1-Time Password Setup)
  - `OrderStatusPushButton` — PWA Push notification opt-in button
- **APIs Used**:
  - `GET /api/customer/me` — Session profile (`hasCustomPassword`), past order history, and customer's reviews + restaurant replies (`reviews`) fetched in parallel
  - `POST /api/customer/set-password` — 1-time password setup (with optional referral code) & Change Password
  - `PATCH /api/reviews` — Customer follow-up reply to a restaurant's review reply
  - `POST /api/customer/logout` — Clears customer session cookie
  - `GET / POST / DELETE /api/customer/addresses` — Saved addresses management
  - `GET /api/customer/referral` — Admin-gated referral code generation & earned coupons (`POST` disabled)
  - `GET /api/settings` — Public global feature flag `{ referralEnabled }`

---

## 1. Customer Profile Page (`/profile`)
1. Fetches `GET /api/settings` and `GET /api/customer/me` on mount to get `{ referralEnabled }` and `{ customer, orders, reviews }`.
2. If not signed in, shows a friendly sign-in prompt linking back to `/` (where the Auth Modal lives).
3. When signed in, displays a responsive 2-column layout:
   - **Profile Header**: Avatar initial, member name, total orders count, and **Logout** button.
   - **Refer & Earn Promo Card & Header Button**: Direct links to `/referral` — automatically hidden when Super Admin turns Referral System OFF.
   - **One-Time Password Setup Card (when `user.hasCustomPassword === false`)**:
     - Highlighted amber card prompting WhatsApp/Google users who haven't created a password yet to set a login password once (plus an optional **Friend's Referral Code** input when `referralEnabled` is ON) so future logins work with WhatsApp Number + Password and zero OTPs.
   - **Account Details Card**: Full Name, Mobile/WhatsApp, Email (auto-normalized to `@whatsapp.khaofox.pk`), Default Address, and an inline **Change Password** toggle (`POST /api/customer/set-password`).
   - **Saved Delivery Addresses (`CustomerAddressesPanel`)**:
     - Lists saved addresses (`Home`, `Office`, `Village`) with default badge and delete button (max 8 addresses per customer), plus **Use Live GPS** reverse geocoding.
   - **My Order History (`#orders`)**:
     - Shows all past orders with order code, status badge, itemized summary, total PKR, **Track** link (`/track?code=...&phone=...`), and **Order Again** link (`/restaurants/<area>/<slug>?reorder=...`).
   - **My Reviews & Replies (`#reviews`)**:
     - Displays every review the customer submitted along with a green **"Restaurant Replied"** badge and the restaurant's official reply box (`partnerReply`).
     - Lets the customer click **"Reply Back / Edit Your Reply"** right inline (`PATCH /api/reviews` with instant optimistic UI) to reply back to the restaurant!

---

## 2. Dedicated Referral Program Page (`/referral`)
1. Checks `GET /api/settings` and `GET /api/customer/me` inside `<Suspense fallback={<CircleLoader />}>`.
2. **Admin ON/OFF Gate**: If Super Admin has turned `referralEnabled` OFF in **Platform Settings**, `/referral` displays a clean *"Referral Program is Currently Paused"* screen.
3. **End-to-End Referral Flow**:
   - **Step 1 (Share)**: Every customer gets a unique `KF-XXXXXX` code stored in `customers.referral_code` (auto-generated on first visit to `GET /api/customer/referral`). Copy button copies the code; **WhatsApp** button shares a clickable `https://khaofox.vercel.app/?ref=KF-XXXXXX` link.
   - **Step 2 (Enter at Sign Up / Password Setup Only)**: The old "Have a friend's code?" form on `/referral` has been removed. Friends enter the referral code during new account registration (Email signup, WhatsApp OTP signup, or 1-Time Password Setup) — and `/?ref=...` links auto-prefill the field. Shared helper `src/lib/referral-helper.ts` creates the `pending` row in `referrals` and immediately issues a `REF150-XXXX` welcome promo code (`Rs. 150 OFF`, min `Rs. 500`, valid 30 days).
   - **Step 3 (Auto-Reward Referrer)**: Inside `POST /api/orders` (`src/app/api/orders/route.ts`), when the referred friend places their first order (and `referralEnabled` is TRUE), the backend automatically marks the `referrals` row `rewarded`, creates a `WIN150-XXXX` Rs. 150 promo code for the referrer, and sends a WhatsApp notification.
4. Also shows a 3-step visual explainer (`Share Your Code` → `Friend Enters at Sign Up` → `You Earn Rs. 150 Too!`).

---

## 3. Common Developer Changes
- **Change referral reward amount or minimum order**: Update `REFERRAL_REWARD_PKR` and `REFERRAL_MIN_ORDER_PKR` in `src/lib/referral-helper.ts`.
- **Toggle Referral Program live**: Open `/admin` → **Platform Settings** tab and flip the **Referral Program System** switch (no code deploy needed).
