import { query } from "@/lib/db";
import { sendCustomerPush } from "@/lib/push";
import { getSiteSettings } from "@/lib/site-settings";
import {
  computeEffectiveIsOpen,
  DEFAULT_CLOSING_TIME,
  DEFAULT_OPENING_TIME,
  normalizeTimeHHMM,
} from "@/lib/store-hours";
import { sendWhatsAppMessage } from "@/lib/whatsapp";

export interface OpenShopSummary {
  id: string;
  name: string;
  slug: string;
  areaSlug: string;
  areaName: string;
  deliveryFeePkr: number;
  offerText: string | null;
}

export interface EngagementRunSummary {
  skippedReason?: string;
  evaluatedCustomers: number;
  sentTotal: number;
  welcomeSent: number;
  dailyCravingSent: number;
  pushDelivered: number;
  whatsappDelivered: number;
  openByArea: Record<string, { areaName: string; count: number; shops: string[] }>;
}

const VALID_AREAS: Record<string, string> = {
  "dhok-amb": "Dhok Amb",
  sohawa: "Sohawa",
  "gujar-khan": "Gujar Khan",
  jhelum: "Jhelum",
  chakwal: "Chakwal",
  dina: "Dina",
};

export function normalizeAreaSlug(raw?: string | null): string | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (s in VALID_AREAS) return s;
  if (s.includes("dhok") || s.includes("dokh") || s.includes("amb")) {
    return "dhok-amb";
  }
  if (s.includes("gujar") || s.includes("gk")) return "gujar-khan";
  if (s.includes("sohawa") || s.includes("soh")) return "sohawa";
  if (s.includes("jhelum") || s.includes("jehlum")) return "jhelum";
  if (s.includes("chakwal")) return "chakwal";
  if (s === "dina" || s.includes("dina")) return "dina";
  return null;
}

export function getPktHour(): number {
  const pktNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
  return pktNow.getUTCHours();
}

export async function getLiveOpenShopsByArea(): Promise<{
  byArea: Map<string, { areaName: string; shops: OpenShopSummary[] }>;
  busiestAreaSlug: string | null;
}> {
  const res = await query<{
    id: string;
    name: string;
    slug: string;
    area_slug: string;
    area_name: string;
    is_open: boolean;
    opening_time: string | null;
    closing_time: string | null;
    enforce_schedule: boolean | null;
    delivery_fee_pkr: number | null;
    offer_text: string | null;
  }>(
    `SELECT r.id, r.name, r.slug, a.slug AS area_slug, a.name AS area_name,
            r.is_open, r.opening_time, r.closing_time, r.enforce_schedule,
            r.delivery_fee_pkr, r.offer_text
     FROM restaurants r
     INNER JOIN areas a ON a.id = r.area_id
     WHERE r.is_active = TRUE AND a.is_active = TRUE
     ORDER BY r.is_sponsored DESC, r.rating DESC, r.name ASC`
  );

  const byArea = new Map<string, { areaName: string; shops: OpenShopSummary[] }>();

  for (const r of res.rows) {
    const isOpen = computeEffectiveIsOpen({
      manualIsOpen: r.is_open ?? true,
      openingTime: normalizeTimeHHMM(r.opening_time, DEFAULT_OPENING_TIME),
      closingTime: normalizeTimeHHMM(r.closing_time, DEFAULT_CLOSING_TIME),
      enforceSchedule: Boolean(r.enforce_schedule),
    });
    if (!isOpen) continue;

    const bucket = byArea.get(r.area_slug) ?? {
      areaName: r.area_name,
      shops: [],
    };
    bucket.shops.push({
      id: r.id,
      name: r.name,
      slug: r.slug,
      areaSlug: r.area_slug,
      areaName: r.area_name,
      deliveryFeePkr: r.delivery_fee_pkr ?? 0,
      offerText: r.offer_text ?? null,
    });
    byArea.set(r.area_slug, bucket);
  }

  let busiestAreaSlug: string | null = null;
  let maxOpen = 0;
  for (const [slug, bucket] of byArea.entries()) {
    if (bucket.shops.length > maxOpen) {
      maxOpen = bucket.shops.length;
      busiestAreaSlug = slug;
    }
  }

  return { byArea, busiestAreaSlug };
}

function formatShopList(shops: OpenShopSummary[]): string {
  const names = shops.slice(0, 2).map((s) => s.name);
  if (names.length === 0) return "Top local kitchens";
  if (names.length === 1) return names[0];
  return `${names[0]} & ${names[1]}`;
}

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

function buildNotificationMessage(params: {
  kind: "welcome_no_order" | "daily_craving";
  customerId: string;
  customerName: string;
  areaName: string;
  shops: OpenShopSummary[];
}): { title: string; body: string } {
  const firstName = params.customerName.trim().split(/\s+/)[0] || "Foodie";
  const shopNames = formatShopList(params.shops);
  const openCount = params.shops.length;
  const hasFreeDelivery = params.shops.some((s) => s.deliveryFeePkr === 0);

  if (params.kind === "welcome_no_order") {
    return {
      title: `Hungry, ${firstName}? Let's Order! 🍕`,
      body: `${shopNames} abhi ${params.areaName} mein OPEN ${
        openCount > 1 ? "hain" : "hai"
      }! Apna pehla order karein aur garam fresh khana ghar mangwayein${
        hasFreeDelivery ? " (Free Delivery available)" : ""
      } 🛵`,
    };
  }

  const dayOfYear = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  const templates: Array<{ title: string; body: string }> = [
    {
      title: `Oye ${firstName}, bhook lag rahi hai na? 😋`,
      body: `${shopNames} abhi ${params.areaName} mein OPEN hain — garam Pizza ya crispy Zinger mangwao, 30 min mein ghar par! 🍕🔥`,
    },
    {
      title: `Pizza tumhein miss kar raha hai 👀🍕`,
      body: `${firstName}, ${params.areaName} mein ${openCount} ${
        openCount === 1 ? "kitchen" : "kitchens"
      } abhi OPEN hain (${shopNames}). Let's order on Chaskbox!`,
    },
    {
      title: `Aaj kitchen ko chhutti de do 😉🛵`,
      body: `${shopNames} se ${
        hasFreeDelivery ? "Free Delivery par " : ""
      }mazaydar deals order karo — bas 1 tap door hai, ${firstName}! 🍔✨`,
    },
    {
      title: `Dil keh raha hai kuch special khaya jaye 😍`,
      body: `${params.areaName} ke top kitchens (${shopNames}) abhi live OPEN hain! Cash on Delivery par order karo.`,
    },
    {
      title: `Cravings ka perfect ilaaj mil gaya 🔥🍕`,
      body: `${firstName}! ${shopNames} par fresh Pizza, Burger & Combo Deals abhi live hain ${params.areaName} mein — Let's order!`,
    },
    {
      title: `Sirf 1 tap aur garam khana hazir 😋✨`,
      body: `${shopNames} abhi ${params.areaName} mein OPEN hain. Pizza, Zinger ya Shawarma — aaj kya mood hai, ${firstName}?`,
    },
    {
      title: `Bhookh + Garam Pizza = Perfect Match ❤️🍕`,
      body: `${firstName}, ${params.areaName} mein ${shopNames} abhi OPEN hain. Order now before rush hour starts!`,
    },
    {
      title: `Doston ya family ke sath party mood? 🎉🍔`,
      body: `${shopNames} par Family & Super Deals abhi live hain ${params.areaName} mein — abhi Chaskbox par order karo!`,
    },
  ];

  const idx = (dayOfYear + hashSeed(params.customerId)) % templates.length;
  return templates[idx];
}

function resolveSiteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return "https://khaofox.vercel.app";
}

async function deliverNotificationToCustomer(params: {
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  kind: "welcome_no_order" | "daily_craving";
  areaSlug: string;
  areaName: string;
  shops: OpenShopSummary[];
  sendWhatsapp: boolean;
}): Promise<{
  id: string;
  title: string;
  body: string;
  pushCount: number;
  whatsappSent: boolean;
}> {
  const { title, body } = buildNotificationMessage({
    kind: params.kind,
    customerId: params.customerId,
    customerName: params.customerName,
    areaName: params.areaName,
    shops: params.shops,
  });

  const targetPath = `/?area=${encodeURIComponent(params.areaSlug)}`;
  const channels: string[] = ["in_app"];

  const pushCount = await sendCustomerPush({
    customerId: params.customerId,
    customerPhone: params.customerPhone,
    title,
    body,
    url: targetPath,
    tag: `khaofox-${params.kind}`,
  }).catch(() => 0);

  if (pushCount > 0) channels.push("push");

  let whatsappSent = false;
  if (params.sendWhatsapp && params.customerPhone && params.customerPhone.length >= 10) {
    const origin = resolveSiteOrigin();
    const waText = [
      `*${title}*`,
      ``,
      body,
      ``,
      `👉 Order now: ${origin}${targetPath}`,
    ].join("\n");
    try {
      await sendWhatsAppMessage(params.customerPhone, waText);
      whatsappSent = true;
      channels.push("whatsapp");
    } catch {
      // Non-fatal WhatsApp delivery error
    }
  }

  const ins = await query<{ id: string }>(
    `INSERT INTO engagement_notifications
       (customer_id, kind, area_slug, title, body, channels, open_shops_count)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
     RETURNING id`,
    [
      params.customerId,
      params.kind,
      params.areaSlug,
      title,
      body,
      JSON.stringify(channels),
      params.shops.length,
    ]
  );

  return {
    id: ins.rows[0].id,
    title,
    body,
    pushCount,
    whatsappSent,
  };
}

/**
 * Real-time per-customer engagement evaluation (called when a logged-in customer
 * visits Chaskbox — sends their welcome "Let's Order!" or 24h daily craving nudge
 * if shops in their area are OPEN and they haven't received one in 24 hours).
 */
export async function evaluateCustomerEngagementRealtime(
  customerId: string,
  activeAreaSlug?: string | null
): Promise<boolean> {
  const settings = await getSiteSettings();
  if (!settings.engagementEngineEnabled) return false;

  // Respect PKT active meal hours (10 AM - 11:59 PM PKT)
  const pktHour = getPktHour();
  if (pktHour < 10) return false;

  const { byArea, busiestAreaSlug } = await getLiveOpenShopsByArea();
  if (!busiestAreaSlug) return false;

  const custRes = await query<{
    id: string;
    name: string;
    phone: string | null;
    default_address: string | null;
    preferred_area_slug: string | null;
    created_at: string;
    total_orders: number;
    orders_24h: number;
    notifs_24h: number;
  }>(
    `SELECT c.id, c.name, c.phone, c.default_address, c.preferred_area_slug,
            c.created_at::text AS created_at,
            (SELECT COUNT(*)::int FROM orders o WHERE o.customer_id = c.id) AS total_orders,
            (SELECT COUNT(*)::int FROM orders o WHERE o.customer_id = c.id AND o.created_at >= NOW() - INTERVAL '24 hours') AS orders_24h,
            (SELECT COUNT(*)::int FROM engagement_notifications en WHERE en.customer_id = c.id AND en.sent_at >= NOW() - INTERVAL '24 hours') AS notifs_24h
     FROM customers c
     WHERE c.id = $1 AND COALESCE(c.is_blocked, FALSE) = FALSE
     LIMIT 1`,
    [customerId]
  );

  const c = custRes.rows[0];
  if (!c) return false;
  if (c.notifs_24h > 0 || c.orders_24h > 0) return false;

  const resolvedArea =
    normalizeAreaSlug(activeAreaSlug) ||
    normalizeAreaSlug(c.preferred_area_slug) ||
    normalizeAreaSlug(c.default_address) ||
    busiestAreaSlug;

  const areaBucket = byArea.get(resolvedArea) ?? byArea.get(busiestAreaSlug);
  const finalAreaSlug = byArea.has(resolvedArea) ? resolvedArea : busiestAreaSlug;
  if (!areaBucket || areaBucket.shops.length === 0) return false;

  const ageMs = Date.now() - new Date(c.created_at).getTime();
  // For brand-new accounts with 0 orders, wait at least 3 minutes after signup before nudging "Let's Order!"
  if (c.total_orders === 0 && ageMs < 3 * 60 * 1000) {
    return false;
  }

  const kind: "welcome_no_order" | "daily_craving" =
    c.total_orders === 0 ? "welcome_no_order" : "daily_craving";

  // On passive site visits, deliver in-app + web push (reserve WhatsApp blasts for daily cron / admin run so visits don't spam WA)
  await deliverNotificationToCustomer({
    customerId: c.id,
    customerName: c.name,
    customerPhone: c.phone,
    kind,
    areaSlug: finalAreaSlug,
    areaName: areaBucket.areaName,
    shops: areaBucket.shops,
    sendWhatsapp: false,
  });

  return true;
}

/**
 * Batch 24-Hour Location-Aware Engagement Engine (runs via Daily Cron or Super Admin button).
 * Notifies eligible customers whose area has OPEN restaurants right now:
 *  - New customers who signed up and never ordered -> "Let's Order!" nudge
 *  - Active customers with no order in 24h -> Flirty/catchy daily craving nudge
 * Strictly max 1 notification per customer per 24 hours.
 */
export async function runDailyEngagementEngine(options?: {
  force?: boolean;
  limit?: number;
}): Promise<EngagementRunSummary> {
  const settings = await getSiteSettings({ bypassCache: true });
  const { byArea, busiestAreaSlug } = await getLiveOpenShopsByArea();

  const openByArea: EngagementRunSummary["openByArea"] = {};
  for (const [slug, bucket] of byArea.entries()) {
    openByArea[slug] = {
      areaName: bucket.areaName,
      count: bucket.shops.length,
      shops: bucket.shops.map((s) => s.name),
    };
  }

  const summary: EngagementRunSummary = {
    evaluatedCustomers: 0,
    sentTotal: 0,
    welcomeSent: 0,
    dailyCravingSent: 0,
    pushDelivered: 0,
    whatsappDelivered: 0,
    openByArea,
  };

  if (!options?.force && !settings.engagementEngineEnabled) {
    summary.skippedReason = "Engagement Notification Engine is turned OFF in Platform Settings.";
    return summary;
  }

  const pktHour = getPktHour();
  if (!options?.force && (pktHour < 10 || pktHour > 23)) {
    summary.skippedReason = `Quiet hours in PKT (${pktHour}:00). Engine runs between 10:00 AM and 11:59 PM PKT.`;
    return summary;
  }

  if (!busiestAreaSlug) {
    summary.skippedReason = "No restaurants are currently OPEN right now.";
    return summary;
  }

  const maxBatch = Math.min(200, Math.max(1, options?.limit ?? 100));

  const eligibleRes = await query<{
    id: string;
    name: string;
    phone: string | null;
    default_address: string | null;
    preferred_area_slug: string | null;
    sub_area_slug: string | null;
    total_orders: number;
  }>(
    `SELECT c.id, c.name, c.phone, c.default_address, c.preferred_area_slug,
            (SELECT ps.area_slug FROM push_subscriptions ps WHERE ps.customer_id = c.id AND ps.area_slug IS NOT NULL ORDER BY ps.created_at DESC LIMIT 1) AS sub_area_slug,
            (SELECT COUNT(*)::int FROM orders o WHERE o.customer_id = c.id) AS total_orders
     FROM customers c
     WHERE COALESCE(c.is_blocked, FALSE) = FALSE
       AND NOT EXISTS (
         SELECT 1 FROM orders o
         WHERE o.customer_id = c.id AND o.created_at >= NOW() - INTERVAL '24 hours'
       )
       AND NOT EXISTS (
         SELECT 1 FROM engagement_notifications en
         WHERE en.customer_id = c.id AND en.sent_at >= NOW() - INTERVAL '24 hours'
       )
     ORDER BY c.created_at DESC
     LIMIT $1`,
    [maxBatch]
  );

  summary.evaluatedCustomers = eligibleRes.rows.length;

  for (const c of eligibleRes.rows) {
    const preferredArea =
      normalizeAreaSlug(c.preferred_area_slug) ||
      normalizeAreaSlug(c.sub_area_slug) ||
      normalizeAreaSlug(c.default_address) ||
      busiestAreaSlug;

    // Only notify if their location has OPEN shops (or fallback to busiest open area if no area set yet)
    const hasExplicitArea = Boolean(
      normalizeAreaSlug(c.preferred_area_slug) ||
        normalizeAreaSlug(c.sub_area_slug) ||
        normalizeAreaSlug(c.default_address)
    );

    const bucket = byArea.get(preferredArea);
    const chosenSlug = bucket
      ? preferredArea
      : hasExplicitArea
      ? null
      : busiestAreaSlug;
    const chosenBucket = chosenSlug ? byArea.get(chosenSlug) : undefined;

    if (!chosenSlug || !chosenBucket || chosenBucket.shops.length === 0) {
      continue;
    }

    const kind: "welcome_no_order" | "daily_craving" =
      c.total_orders === 0 ? "welcome_no_order" : "daily_craving";

    const res = await deliverNotificationToCustomer({
      customerId: c.id,
      customerName: c.name,
      customerPhone: c.phone,
      kind,
      areaSlug: chosenSlug,
      areaName: chosenBucket.areaName,
      shops: chosenBucket.shops,
      sendWhatsapp: settings.engagementWhatsappEnabled,
    });

    summary.sentTotal += 1;
    if (kind === "welcome_no_order") summary.welcomeSent += 1;
    else summary.dailyCravingSent += 1;
    if (res.pushCount > 0) summary.pushDelivered += 1;
    if (res.whatsappSent) summary.whatsappDelivered += 1;
  }

  return summary;
}
