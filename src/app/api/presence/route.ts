import { NextResponse } from "next/server";
import { logCustomerActivity } from "@/lib/customer-activity";
import { CUSTOMER_COOKIE_NAME, getCustomerSession } from "@/lib/customer-auth";
import { query } from "@/lib/db";

const VISITOR_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

export async function GET() {
  try {
    const res = await query<{ live_visitors: number; live_logged_in: number }>(
      `SELECT
        COUNT(*)::int AS live_visitors,
        COUNT(*) FILTER (WHERE customer_id IS NOT NULL)::int AS live_logged_in
       FROM site_visitors
       WHERE last_seen_at >= NOW() - INTERVAL '90 seconds'`
    );
    return NextResponse.json(
      {
        liveVisitors: res.rows[0]?.live_visitors ?? 0,
        liveLoggedIn: res.rows[0]?.live_logged_in ?? 0,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ liveVisitors: 0, liveLoggedIn: 0 });
  }
}

export async function POST(request: Request) {
  let body: { visitorId?: unknown; path?: unknown };
  try {
    body = (await request.json()) as { visitorId?: unknown; path?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const visitorId =
    typeof body.visitorId === "string" ? body.visitorId.trim() : "";
  if (!VISITOR_ID_RE.test(visitorId)) {
    return NextResponse.json({ error: "Invalid visitorId." }, { status: 400 });
  }

  const rawPath = typeof body.path === "string" ? body.path.trim() : "/";
  const currentPath = rawPath.startsWith("/") ? rawPath.slice(0, 200) : "/";
  const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 200);

  const session = await getCustomerSession();
  let customerId: string | null = session?.customerId ?? null;
  let isBlocked = false;

  try {
    if (customerId) {
      const custRes = await query<{ is_blocked: boolean }>(
        `UPDATE customers
         SET last_seen_at = NOW()
         WHERE id = $1
         RETURNING is_blocked`,
        [customerId]
      );
      if (custRes.rows.length === 0) {
        customerId = null;
      } else if (custRes.rows[0].is_blocked) {
        isBlocked = true;
        customerId = null;
      }
    }

    await query(
      `INSERT INTO site_visitors (visitor_id, customer_id, current_path, user_agent, last_seen_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (visitor_id) DO UPDATE
         SET customer_id = EXCLUDED.customer_id,
             current_path = EXCLUDED.current_path,
             user_agent = EXCLUDED.user_agent,
             last_seen_at = NOW()`,
      [visitorId, customerId, currentPath, userAgent]
    );

    // Log customer site return / page visit activity (auto-deduplicated 10 mins per path)
    if (customerId && !isBlocked) {
      const friendlyPage =
        currentPath === "/"
          ? "Returned to Chaskbox Homepage (/)"
          : currentPath.startsWith("/restaurants/")
          ? `Browsed restaurant menu (${currentPath})`
          : currentPath.startsWith("/track")
          ? "Checked Order Tracking (/track)"
          : currentPath.startsWith("/profile")
          ? "Opened Customer Profile (/profile)"
          : `Visited ${currentPath}`;
      void logCustomerActivity({
        customerId,
        eventType: "visit",
        path: currentPath,
        summary: friendlyPage,
      });
    }

    // Occasional lightweight cleanup of visitors older than 24 hours
    if (Math.random() < 0.05) {
      void query(
        `DELETE FROM site_visitors WHERE last_seen_at < NOW() - INTERVAL '24 hours'`
      ).catch(() => {});
    }

    const response = NextResponse.json(
      { ok: true, blocked: isBlocked },
      { headers: { "Cache-Control": "no-store" } }
    );

    if (isBlocked) {
      response.cookies.set(CUSTOMER_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
    }

    return response;
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
