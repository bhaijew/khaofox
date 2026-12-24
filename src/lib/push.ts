import * as webpush from "web-push";
import { query } from "@/lib/db";

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  const publicKey =
    process.env.VAPID_PUBLIC_KEY?.trim() ||
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:support@khaofox.com";

  if (!publicKey || !privateKey) {
    return false;
  }

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
    return true;
  } catch {
    return false;
  }
}

export function getPublicVapidKey(): string | null {
  const key =
    process.env.VAPID_PUBLIC_KEY?.trim() ||
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  return key && key.length > 20 ? key : null;
}

const STATUS_COPY: Record<
  string,
  { title: string; body: (restaurant: string, code: string, reason?: string | null) => string }
> = {
  accepted: {
    title: "Order Accepted!",
    body: (r, c) => `${r} accepted your order ${c}. Kitchen is getting ready!`,
  },
  preparing: {
    title: "Preparing Your Food!",
    body: (r, c) => `${r} is freshly cooking your order ${c}.`,
  },
  out_for_delivery: {
    title: "Out for Delivery!",
    body: (r, c) => `Your order ${c} from ${r} is on the way!`,
  },
  delivered: {
    title: "Order Delivered — Enjoy!",
    body: (r, c) => `Your Chaskbox order ${c} from ${r} has been delivered.`,
  },
  cancelled: {
    title: "Order Cancelled",
    body: (r, c, reason) =>
      `${r} cancelled order ${c}.${reason ? ` Reason: ${reason}` : ""}`,
  },
};

export async function sendOrderStatusPush(params: {
  orderCode: string;
  customerPhone: string;
  restaurantName: string;
  status: string;
  cancelReason?: string | null;
}): Promise<void> {
  if (!ensureVapidConfigured()) return;

  const copy = STATUS_COPY[params.status];
  if (!copy) return;

  const phoneLast10 = params.customerPhone.replace(/\D/g, "").slice(-10);
  const subsRes = await query<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }>(
    `SELECT id, endpoint, p256dh, auth
     FROM push_subscriptions
     WHERE UPPER(order_code) = $1
        OR ($2 <> '' AND RIGHT(REGEXP_REPLACE(customer_phone, '\\D', '', 'g'), 10) = $2)
     LIMIT 10`,
    [params.orderCode.toUpperCase(), phoneLast10]
  );

  if (subsRes.rows.length === 0) return;

  const payload = JSON.stringify({
    title: copy.title,
    body: copy.body(params.restaurantName, params.orderCode, params.cancelReason),
    icon: "/icons/chaskbox-app-192.png",
    badge: "/icons/chaskbox-favicon-32.png",
    tag: `order-${params.orderCode}`,
    url: `/track?code=${encodeURIComponent(params.orderCode)}&phone=${encodeURIComponent(
      params.customerPhone
    )}`,
  });

  await Promise.allSettled(
    subsRes.rows.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await query(`DELETE FROM push_subscriptions WHERE id = $1`, [sub.id]).catch(
            () => {}
          );
        }
      }
    })
  );
}

export async function sendCustomerPush(params: {
  customerId: string;
  customerPhone?: string | null;
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<number> {
  if (!ensureVapidConfigured()) return 0;

  const phoneLast10 = (params.customerPhone ?? "").replace(/\D/g, "").slice(-10);
  const subsRes = await query<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }>(
    `SELECT id, endpoint, p256dh, auth
     FROM push_subscriptions
     WHERE customer_id = $1
        OR ($2 <> '' AND RIGHT(REGEXP_REPLACE(customer_phone, '\\D', '', 'g'), 10) = $2)
     LIMIT 8`,
    [params.customerId, phoneLast10]
  );

  if (subsRes.rows.length === 0) return 0;

  const payload = JSON.stringify({
    title: params.title,
    body: params.body,
    icon: "/icons/chaskbox-app-192.png",
    badge: "/icons/chaskbox-favicon-32.png",
    tag: params.tag ?? "khaofox-craving",
    url: params.url ?? "/",
  });

  let sentCount = 0;
  await Promise.allSettled(
    subsRes.rows.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload
        );
        sentCount += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await query(`DELETE FROM push_subscriptions WHERE id = $1`, [sub.id]).catch(
            () => {}
          );
        }
      }
    })
  );

  return sentCount;
}
