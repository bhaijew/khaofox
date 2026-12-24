import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { query } from "@/lib/db";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  normalizeWhatsAppPhone,
  sendWhatsAppMessage,
} from "@/lib/whatsapp";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const ipLimited = enforceRateLimit(`otp:ip:${ip}`, 10, 15 * 60_000);
  if (ipLimited) return ipLimited;

  let body: { channel?: unknown; target?: unknown };
  try {
    body = (await request.json()) as { channel?: unknown; target?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const channel =
    body.channel === "whatsapp"
      ? "whatsapp"
      : body.channel === "email"
      ? "email"
      : null;
  const rawTarget = typeof body.target === "string" ? body.target.trim() : "";

  if (!channel || !rawTarget) {
    return NextResponse.json(
      { error: "Channel and target are required." },
      { status: 400 }
    );
  }

  let target = "";
  if (channel === "email") {
    target = rawTarget.toLowerCase();
    if (!target.includes("@") || target.length > 255) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
  } else {
    target = normalizeWhatsAppPhone(rawTarget);
    if (target.length < 10 || target.length > 15) {
      return NextResponse.json(
        { error: "Please enter a valid WhatsApp number (e.g. 03001234567)." },
        { status: 400 }
      );
    }
  }

  const targetLimited = enforceRateLimit(
    `otp:target:${channel}:${target}`,
    5,
    15 * 60_000
  );
  if (targetLimited) return targetLimited;

  try {
    // Persistent PostgreSQL-backed rate limit (immune to serverless cold starts & IP rotation)
    const recentCountRes = await query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM otp_verifications
       WHERE channel = $1
         AND target = $2
         AND created_at > NOW() - INTERVAL '15 minutes'`,
      [channel, target]
    );
    if ((recentCountRes.rows[0]?.cnt ?? 0) >= 4) {
      return NextResponse.json(
        { error: "Too many verification codes sent. Please wait 15 minutes." },
        { status: 429, headers: { "Retry-After": "900" } }
      );
    }

    const code = String(crypto.randomInt(1000, 10000));
    const codeHash = hashPassword(code);

    await query(
      `INSERT INTO otp_verifications (channel, target, code_hash, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes')`,
      [channel, target, codeHash]
    );

    if (channel === "whatsapp") {
      await sendWhatsAppMessage(
        target,
        `Assalam-o-Alaikum! Your Chaskbox verification code is: *${code}*\nValid for 10 minutes.`
      );
      return NextResponse.json({ ok: true, channel: "whatsapp", target });
    }

    // Email channel: send via Resend if configured, otherwise allow dev testing
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM ?? "Chaskbox <onboarding@resend.dev>",
          to: [target],
          subject: "Your Chaskbox Verification Code",
          text: `Your 4-digit Chaskbox verification code is: ${code} (valid for 10 minutes).`,
        }),
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: "Could not send verification email." },
          { status: 502 }
        );
      }
      return NextResponse.json({ ok: true, channel: "email", target });
    }

    return NextResponse.json({
      ok: true,
      channel: "email",
      target,
      devOtp: process.env.NODE_ENV !== "production" ? code : undefined,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not send verification code.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
