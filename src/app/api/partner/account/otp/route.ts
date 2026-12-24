import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizeWhatsAppPhone, sendWhatsAppMessage } from "@/lib/whatsapp";

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 6) return digits;
  return `${digits.slice(0, 4)}****${digits.slice(-4)}`;
}

export async function POST(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = enforceRateLimit(
    `partner:acct-otp:${session.userId}:${getClientIp(request)}`,
    5,
    15 * 60_000
  );
  if (limited) return limited;

  try {
    const restRes = await query<{ name: string; phone: string }>(
      `SELECT name, phone FROM restaurants WHERE id = $1 LIMIT 1`,
      [session.restaurantId]
    );
    const rest = restRes.rows[0];
    if (!rest || !rest.phone) {
      return NextResponse.json(
        { error: "No registered WhatsApp number found for this restaurant." },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeWhatsAppPhone(rest.phone);
    if (normalizedPhone.length < 10) {
      return NextResponse.json(
        { error: "Restaurant WhatsApp number is invalid. Please update it in Store Settings first." },
        { status: 400 }
      );
    }

    // DB-backed anti-abuse cap: max 5 OTPs per phone per 15 minutes
    const recentRes = await query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM otp_verifications
       WHERE channel = 'whatsapp'
         AND target = $1
         AND created_at >= NOW() - INTERVAL '15 minutes'`,
      [normalizedPhone]
    );
    if ((recentRes.rows[0]?.cnt ?? 0) >= 5) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please wait a few minutes and try again." },
        { status: 429 }
      );
    }

    const code = String(crypto.randomInt(1000, 10000));

    await query(
      `INSERT INTO otp_verifications (channel, target, code, expires_at)
       VALUES ('whatsapp', $1, $2, NOW() + INTERVAL '10 minutes')`,
      [normalizedPhone, code]
    );

    const msg = [
      `🔐 *Chaskbox Partner Account Security OTP*`,
      ``,
      `Your 4-digit verification code to update Email or Password for *${rest.name}* is:`,
      ``,
      `*${code}*`,
      ``,
      `Valid for 10 minutes. Do not share this code with anyone.`,
    ].join("\n");

    await sendWhatsAppMessage(normalizedPhone, msg);

    return NextResponse.json({
      ok: true,
      maskedPhone: maskPhone(normalizedPhone),
    });
  } catch (err) {
    const msg =
      err instanceof Error && err.message.includes("WhatsApp")
        ? err.message
        : "Could not send WhatsApp OTP right now. Please try again.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
