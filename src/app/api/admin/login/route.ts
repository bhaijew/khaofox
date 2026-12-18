import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  isAdminEnvConfigured,
  signAdminToken,
  verifyAdminCredentials,
} from "@/lib/admin-auth";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `login:admin:${getClientIp(request)}`,
    15,
    15 * 60_000
  );
  if (limited) return limited;

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password || email.length > 255 || password.length > 200) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  if (!isAdminEnvConfigured()) {
    return NextResponse.json(
      {
        error:
          "ADMIN_EMAIL / ADMIN_PASSWORD are not set in Vercel Environment Variables.",
      },
      { status: 503 }
    );
  }

  if (!verifyAdminCredentials(email, password)) {
    return NextResponse.json(
      { error: "Invalid Super Admin email or password." },
      { status: 401 }
    );
  }

  try {
    const token = signAdminToken(email.toLowerCase());
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 3,
    });
    return response;
  } catch (err) {
    console.error("[Admin Login] Token sign failed:", err);
    return NextResponse.json(
      {
        error:
          "SESSION_SECRET is missing or too short (min 16 chars) in Vercel Environment Variables.",
      },
      { status: 503 }
    );
  }
}
