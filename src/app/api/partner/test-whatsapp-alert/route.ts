import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  normalizeWhatsAppPhone,
  sendWhatsAppMessageWithRetry,
} from "@/lib/whatsapp";

export async function POST() {
  const session = await getPartnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rateLimited = enforceRateLimit(
    `partner-test-wa:${session.restaurantId}`,
    3,
    120_000
  );
  if (rateLimited) return rateLimited;

  try {
    const res = await query<{ name: string; phone: string }>(
      `SELECT name, phone FROM restaurants WHERE id = $1 LIMIT 1`,
      [session.restaurantId]
    );
    const shop = res.rows[0];
    if (!shop || !shop.phone?.trim()) {
      return NextResponse.json(
        { error: "No registered shop WhatsApp number found. Please save your Kitchen Phone first." },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeWhatsAppPhone(shop.phone);
    if (normalizedPhone.length < 10) {
      return NextResponse.json(
        { error: "Registered shop phone number is invalid. Use format 03XXXXXXXXX or 923XXXXXXXXX." },
        { status: 400 }
      );
    }

    const nowPkt = new Date().toLocaleString("en-PK", {
      timeZone: "Asia/Karachi",
      day: "2-digit",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });

    const testMessage = [
      `🔔 *TEST ORDER ALERT — Chaskbox Official*`,
      `━━━━━━━━━━━━━━━━━━`,
      `*Shop:* ${shop.name}`,
      `*Time (PKT):* ${nowPkt}`,
      ``,
      `✅ Aap ka registered WhatsApp number Chaskbox Official Order Automation se successfully connected hai!`,
      `Ab har naye customer order ka real-time alert isi number par khud-ba-khud aayega.`,
      `━━━━━━━━━━━━━━━━━━`,
      `Powered by Chaskbox • Dil Se, Ghar Tak`,
    ].join("\n");

    const result = await sendWhatsAppMessageWithRetry(normalizedPhone, testMessage, 2);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error ?? "WhatsApp alert could not be delivered right now." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      sentTo: normalizedPhone,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not send test WhatsApp alert." },
      { status: 500 }
    );
  }
}
