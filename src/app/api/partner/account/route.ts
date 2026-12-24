import crypto from "node:crypto";
import { after, NextResponse } from "next/server";
import {
  getPartnerSession,
  hashPassword,
  PARTNER_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import { getPool, query } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizeWhatsAppPhone, sendWhatsAppMessage } from "@/lib/whatsapp";

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 6) return digits;
  return `${digits.slice(0, 4)}****${digits.slice(-4)}`;
}

function timingSafeCodeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await query<{
      email: string;
      restaurant_name: string;
      phone: string | null;
    }>(
      `SELECT ru.email, r.name AS restaurant_name, r.phone
       FROM restaurant_users ru
       INNER JOIN restaurants r ON r.id = ru.restaurant_id
       WHERE ru.id = $1 AND ru.restaurant_id = $2
       LIMIT 1`,
      [session.userId, session.restaurantId]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const normalizedPhone = row.phone ? normalizeWhatsAppPhone(row.phone) : "";
    return NextResponse.json(
      {
        account: {
          email: row.email,
          restaurantName: row.restaurant_name,
          maskedPhone: normalizedPhone ? maskPhone(normalizedPhone) : "",
          hasPhone: normalizedPhone.length >= 10,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load account details." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = enforceRateLimit(
    `partner:acct-upd:${session.userId}:${getClientIp(request)}`,
    10,
    15 * 60_000
  );
  if (limited) return limited;

  let body: {
    otpCode?: unknown;
    newEmail?: unknown;
    newPassword?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const otpCode = typeof body.otpCode === "string" ? body.otpCode.trim() : "";
  if (!/^\d{4}$/.test(otpCode)) {
    return NextResponse.json(
      { error: "Please enter the valid 4-digit WhatsApp OTP code." },
      { status: 400 }
    );
  }

  const rawEmail =
    typeof body.newEmail === "string" ? body.newEmail.trim().toLowerCase() : "";
  const rawPassword =
    typeof body.newPassword === "string" ? body.newPassword : "";

  const wantsEmailChange =
    rawEmail.length > 0 && rawEmail !== session.email.trim().toLowerCase();
  const wantsPasswordChange = rawPassword.length > 0;

  if (!wantsEmailChange && !wantsPasswordChange) {
    return NextResponse.json(
      { error: "Please enter a new email address or a new password to update." },
      { status: 400 }
    );
  }

  if (
    wantsEmailChange &&
    (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 255)
  ) {
    return NextResponse.json(
      { error: "Please enter a valid new email address." },
      { status: 400 }
    );
  }

  if (wantsPasswordChange && (rawPassword.length < 8 || rawPassword.length > 200)) {
    return NextResponse.json(
      { error: "New password must be between 8 and 200 characters." },
      { status: 400 }
    );
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const restRes = await client.query<{ name: string; phone: string | null }>(
      `SELECT name, phone FROM restaurants WHERE id = $1 LIMIT 1`,
      [session.restaurantId]
    );
    const rest = restRes.rows[0];
    const normalizedPhone = rest?.phone
      ? normalizeWhatsAppPhone(rest.phone)
      : "";

    if (!rest || normalizedPhone.length < 10) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "No valid WhatsApp number linked to this restaurant." },
        { status: 400 }
      );
    }

    // Verify latest unconsumed WhatsApp OTP for this restaurant's registered phone
    const otpRes = await client.query<{ id: string; code: string }>(
      `SELECT id, code
       FROM otp_verifications
       WHERE channel = 'whatsapp'
         AND target = $1
         AND consumed_at IS NULL
         AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [normalizedPhone]
    );

    const latestOtp = otpRes.rows[0];
    if (!latestOtp || !timingSafeCodeEqual(latestOtp.code, otpCode)) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Invalid or expired WhatsApp OTP. Please request a fresh code." },
        { status: 401 }
      );
    }

    if (wantsEmailChange) {
      const dupRes = await client.query<{ id: string }>(
        `SELECT id FROM restaurant_users
         WHERE LOWER(email) = $1 AND id <> $2
         LIMIT 1`,
        [rawEmail, session.userId]
      );
      if (dupRes.rows.length > 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "This email is already registered to another partner account." },
          { status: 409 }
        );
      }
    }

    const finalEmail = wantsEmailChange ? rawEmail : session.email;

    if (wantsEmailChange && wantsPasswordChange) {
      await client.query(
        `UPDATE restaurant_users
         SET email = $1, password_hash = $2
         WHERE id = $3 AND restaurant_id = $4`,
        [finalEmail, hashPassword(rawPassword), session.userId, session.restaurantId]
      );
    } else if (wantsEmailChange) {
      await client.query(
        `UPDATE restaurant_users
         SET email = $1
         WHERE id = $2 AND restaurant_id = $3`,
        [finalEmail, session.userId, session.restaurantId]
      );
    } else if (wantsPasswordChange) {
      await client.query(
        `UPDATE restaurant_users
         SET password_hash = $1
         WHERE id = $2 AND restaurant_id = $3`,
        [hashPassword(rawPassword), session.userId, session.restaurantId]
      );
    }

    await client.query(
      `UPDATE otp_verifications
       SET verified_at = COALESCE(verified_at, NOW()),
           consumed_at = NOW()
       WHERE id = $1`,
      [latestOtp.id]
    );

    await client.query("COMMIT");

    const updatedToken = signSessionToken({
      userId: session.userId,
      restaurantId: session.restaurantId,
      restaurantName: session.restaurantName,
      restaurantSlug: session.restaurantSlug,
      email: finalEmail,
      role: session.role,
    });

    // Send automatic WhatsApp security confirmation in background
    after(async () => {
      try {
        const changes: string[] = [];
        if (wantsEmailChange) changes.push(`Email updated to *${finalEmail}*`);
        if (wantsPasswordChange) changes.push(`Password updated`);
        const msg = [
          `✅ *Chaskbox Partner Account Updated*`,
          ``,
          `Restaurant: *${rest.name}*`,
          `Changes: ${changes.join(" • ")}`,
          ``,
          `If you did not make this change, contact Chaskbox Admin immediately.`,
        ].join("\n");
        await sendWhatsAppMessage(normalizedPhone, msg);
      } catch {
        // Non-fatal confirmation alert
      }
    });

    const response = NextResponse.json({
      ok: true,
      email: finalEmail,
      emailChanged: wantsEmailChange,
      passwordChanged: wantsPasswordChange,
    });
    response.cookies.set(PARTNER_COOKIE_NAME, updatedToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: "Could not update partner account settings." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
