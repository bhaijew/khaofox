# Page Guide: Live Order Tracking (`/track`)

## Route & Files
- **Page Component**: `src/app/track/page.tsx`
- **Tracking API**: `src/app/api/orders/track/route.ts`
- **Push Subscription UI**: `OrderStatusPushButton` from `src/components/CustomerExtrasModal.tsx`
- **Push Subscription API**: `src/app/api/push/subscribe/route.ts`

---

## 1. How `/track` Works
1. Wrapped in `<Suspense fallback={<CircleLoader />}>` so `useSearchParams()` is compliant with Next.js 16 prerendering.
2. Reads optional `?code=ZLM-1234&phone=03...` URL parameters (auto-filled from WhatsApp order links, checkout confirmation, and Profile Order History) and triggers lookup immediately on mount.
3. Calls `GET /api/orders/track?code=...&phone=...`:
   - Uses indexed lookup `WHERE UPPER(o.order_code) = $1` (`idx_orders_upper_code`).
   - Verifies that the last 7 digits of the provided phone number match `orders.customer_phone` (returns `403` otherwise so random users cannot spy on other orders).
   - Joins `restaurants` and aggregates `order_items` into JSON.
4. **Live Auto-Refresh (`15s`)**:
   - While an order is active (not `delivered` and not `cancelled`), polls `/api/orders/track` every `15 seconds`.
   - If the status changes while the page is open and browser `Notification.permission === "granted"`, fires a local browser Notification immediately.

---

## 2. UI States Displayed
- **5-Step Progress Timeline**: `Order Placed` (`pending`) → `Accepted` (`accepted`) → `Preparing` (`preparing`) → `Out for Delivery` (`out_for_delivery`) → `Delivered` (`delivered`).
- **Scheduled Pre-Order Badge**: Shown in purple when `order.scheduledFor` is set (formatted in `Asia/Karachi` PKT).
- **Busy Mode ETA Banner**: Shown in amber when the restaurant has `busyMode = true` and the order is not yet delivered, showing the adjusted `deliveryTimeMins` (`base + busyExtraMins`).
- **Cancelled State & Reason**: When `order.status === "cancelled"`, replaces the progress timeline with a red alert showing the restaurant's exact `order.cancelReason`.
- **PWA Push Notifications Button**: `<OrderStatusPushButton />` lets customers enable live push notifications with 1 tap:
  - Requests `Notification.requestPermission()`.
  - Fetches public VAPID key from `GET /api/push/subscribe`. If configured, subscribes via `navigator.serviceWorker.ready.then(r => r.pushManager.subscribe(...))` and stores the subscription in `push_subscriptions` linked to `orderCode` and `customerPhone`.
  - Whenever Partner updates status in `PATCH /api/partner/orders/[id]`, `sendOrderStatusPush()` pushes a native notification to the device via `public/sw.js` alongside WhatsApp status messages.

---

## 3. Common Developer Changes
- **Change order code format**: Update regex `/^ZLM-\d{4}$/` in `src/app/api/orders/track/route.ts` and `generateOrderCode()` in `src/app/api/orders/route.ts`.
- **Add new order status steps**: Update `STEPS` in `src/app/track/page.tsx`, `ALLOWED_STATUSES` in `src/app/api/partner/orders/[id]/route.ts`, `STATUS_COPY` in `src/lib/push.ts`, and the SQL `CHECK` constraint on `orders.status`.
