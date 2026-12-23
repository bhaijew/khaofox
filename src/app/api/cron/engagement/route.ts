import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { runDailyEngagementEngine } from "@/lib/engagement-engine";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

function isAuthorizedCron(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret || cronSecret.length < 16) {
    // Fail closed: never trust spoofable headers when CRON_SECRET is unset
    return false;
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${cronSecret}`;
  const actualBuf = Buffer.from(authHeader, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export async function GET(request: Request) {
  const limited = enforceRateLimit(
    `cron:eng:get:${getClientIp(request)}`,
    10,
    5 * 60_000
  );
  if (limited) return limited;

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
  const limited = enforceRateLimit(
    `cron:eng:post:${getClientIp(request)}`,
    10,
    5 * 60_000
  );
  if (limited) return limited;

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
    const summary = await runDailyEngagementEngine({
      force: Boolean(admin && force),
    });
    return NextResponse.json({ ok: true, summary });
  } catch {
    return NextResponse.json(
      { error: "Could not run engagement notification engine." },
      { status: 500 }
    );
  }
}
