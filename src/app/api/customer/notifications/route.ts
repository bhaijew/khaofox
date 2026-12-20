import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";
import {
  evaluateCustomerEngagementRealtime,
  normalizeAreaSlug,
} from "@/lib/engagement-engine";

export interface CustomerNotificationItem {
  id: string;
  kind: string;
  areaSlug: string;
  title: string;
  body: string;
  isRead: boolean;
  sentAt: string;
}

export async function GET(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { notifications: [], unreadCount: 0 },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const { searchParams } = new URL(request.url);
  const areaSlug = normalizeAreaSlug(searchParams.get("area"));

  try {
    if (areaSlug) {
      await query(
        `UPDATE customers
         SET preferred_area_slug = $1
         WHERE id = $2 AND (preferred_area_slug IS DISTINCT FROM $1)`,
        [areaSlug, session.customerId]
      ).catch(() => {});
    }

    // Real-time automatic check: creates welcome "Let's Order!" or 24h daily craving alert if eligible
    await evaluateCustomerEngagementRealtime(
      session.customerId,
      areaSlug
    ).catch(() => false);

    const res = await query<{
      id: string;
      kind: string;
      area_slug: string;
      title: string;
      body: string;
      is_read: boolean;
      sent_at: string;
    }>(
      `SELECT id, kind, area_slug, title, body, is_read, sent_at::text AS sent_at
       FROM engagement_notifications
       WHERE customer_id = $1
       ORDER BY sent_at DESC
       LIMIT 10`,
      [session.customerId]
    );

    const notifications: CustomerNotificationItem[] = res.rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      areaSlug: r.area_slug,
      title: r.title,
      body: r.body,
      isRead: Boolean(r.is_read),
      sentAt: r.sent_at,
    }));

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return NextResponse.json(
      { notifications, unreadCount },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { notifications: [], unreadCount: 0 },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { id?: unknown; markAllRead?: unknown };
  try {
    body = (await request.json()) as { id?: unknown; markAllRead?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    if (body.markAllRead) {
      await query(
        `UPDATE engagement_notifications
         SET is_read = TRUE
         WHERE customer_id = $1 AND is_read = FALSE`,
        [session.customerId]
      );
    } else if (
      typeof body.id === "string" &&
      /^[0-9a-f-]{36}$/i.test(body.id.trim())
    ) {
      await query(
        `UPDATE engagement_notifications
         SET is_read = TRUE
         WHERE id = $1 AND customer_id = $2`,
        [body.id.trim(), session.customerId]
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Could not update notification." },
      { status: 500 }
    );
  }
}
