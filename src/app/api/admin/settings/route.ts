import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { query } from "@/lib/db";
import { getLiveOpenShopsByArea } from "@/lib/engagement-engine";
import { getPublicVapidKey } from "@/lib/push";
import { getSiteSettings, updateSiteSettings } from "@/lib/site-settings";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [settings, statsRes, openInfo] = await Promise.all([
    getSiteSettings({ bypassCache: true }),
    query<{
      sent_24h: number;
      push_subs: number;
      no_order_customers: number;
      total_customers: number;
    }>(`
      SELECT
        (SELECT COUNT(*)::int FROM engagement_notifications WHERE sent_at >= NOW() - INTERVAL '24 hours') AS sent_24h,
        (SELECT COUNT(*)::int FROM push_subscriptions) AS push_subs,
        (SELECT COUNT(*)::int FROM customers c WHERE COALESCE(c.is_blocked, FALSE) = FALSE AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)) AS no_order_customers,
        (SELECT COUNT(*)::int FROM customers WHERE COALESCE(is_blocked, FALSE) = FALSE) AS total_customers
    `).catch(() => ({
      rows: [
        { sent_24h: 0, push_subs: 0, no_order_customers: 0, total_customers: 0 },
      ],
    })),
    getLiveOpenShopsByArea().catch(() => ({
      byArea: new Map<string, { areaName: string; shops: { name: string }[] }>(),
      busiestAreaSlug: null,
    })),
  ]);

  const row = statsRes.rows[0];
  const openAreas = Array.from(openInfo.byArea.entries()).map(([slug, b]) => ({
    slug,
    areaName: b.areaName,
    openCount: b.shops.length,
  }));

  return NextResponse.json(
    {
      settings,
      engagementStats: {
        sentLast24h: row?.sent_24h ?? 0,
        pushSubscribers: row?.push_subs ?? 0,
        noOrderCustomers: row?.no_order_customers ?? 0,
        totalCustomers: row?.total_customers ?? 0,
        vapidConfigured: Boolean(getPublicVapidKey()),
        openAreas,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    referralEnabled?: unknown;
    engagementEngineEnabled?: unknown;
    engagementWhatsappEnabled?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const patch: {
    referralEnabled?: boolean;
    engagementEngineEnabled?: boolean;
    engagementWhatsappEnabled?: boolean;
  } = {};

  if (typeof body.referralEnabled === "boolean") {
    patch.referralEnabled = body.referralEnabled;
  }
  if (typeof body.engagementEngineEnabled === "boolean") {
    patch.engagementEngineEnabled = body.engagementEngineEnabled;
  }
  if (typeof body.engagementWhatsappEnabled === "boolean") {
    patch.engagementWhatsappEnabled = body.engagementWhatsappEnabled;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { error: "At least one valid boolean setting is required." },
      { status: 400 }
    );
  }

  try {
    const settings = await updateSiteSettings(patch);
    return NextResponse.json({ ok: true, settings });
  } catch {
    return NextResponse.json(
      { error: "Could not update site settings." },
      { status: 500 }
    );
  }
}
