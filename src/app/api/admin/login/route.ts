import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  signAdminToken,
  verifyAdminCredentials,
} from "@/lib/admin-auth";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `login:admin:${getClientIp(request)}`,
    10,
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

  if (!verifyAdminCredentials(email, password)) {
    return NextResponse.json(
      { error: "Invalid Super Admin credentials." },
      { status: 401 }
    );
  }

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
}
