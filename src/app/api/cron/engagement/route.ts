import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { runDailyEngagementEngine } from "@/lib/engagement-engine";

function isAuthorizedCron(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") ?? "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  // Vercel Cron also sends x-vercel-cron header when CRON_SECRET isn't configured yet
  if (!cronSecret && request.headers.get("x-vercel-cron") === "1") {
    return true;
  }
  return false;
}

export async function GET(request: Request) {
  const admin = await getAdminSession();
  if (!admin && !isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runDailyEngagementEngine({ force: false });
    return NextResponse.json({ ok: true, summary });
  } catch {
    return NextResponse.json(
      { error: "Could not run engagement notification engine." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const admin = await getAdminSession();
  if (!admin && !isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let force = false;
  try {
    const body = (await request.json()) as { force?: unknown };
    force = Boolean(body?.force);
  } catch {
    // Optional body
  }

  try {
    const summary = await runDailyEngagementEngine({ force: Boolean(admin && force) });
    return NextResponse.json({ ok: true, summary });
  } catch {
    return NextResponse.json(
      { error: "Could not run engagement notification engine." },
      { status: 500 }
    );
  }
}
