import { NextResponse } from "next/server";
import {
  PARTNER_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { query } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

interface LoginBody {
  email?: unknown;
  password?: unknown;
}

interface PartnerUserRow {
  user_id: string;
  email: string;
  password_hash: string;
  role: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    `login:partner:${getClientIp(request)}`,
    12,
    15 * 60_000
  );
  if (limited) return limited;

  let body: LoginBody;
  try {
    body = (await request.json()) as LoginBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password || email.length > 255 || password.length > 200) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  try {
    const result = await query<PartnerUserRow>(
      `SELECT
        u.id AS user_id,
        u.email,
        u.password_hash,
        u.role,
        r.id AS restaurant_id,
        r.name AS restaurant_name,
        r.slug AS restaurant_slug
      FROM restaurant_users u
      INNER JOIN restaurants r ON r.id = u.restaurant_id
      WHERE LOWER(u.email) = $1
        AND u.is_active = TRUE
      LIMIT 1`,
      [email]
    );

    const user = result.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const sessionToken = signSessionToken({
      userId: user.user_id,
      restaurantId: user.restaurant_id,
      restaurantName: user.restaurant_name,
      restaurantSlug: user.restaurant_slug,
      email: user.email,
      role: user.role,
    });

    const response = NextResponse.json({ ok: true });
    response.cookies.set(PARTNER_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Could not sign in right now. Please try again." },
      { status: 500 }
    );
  }
}
