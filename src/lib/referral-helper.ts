import crypto from "node:crypto";
import { getPool, query } from "@/lib/db";
import { isReferralEnabled } from "@/lib/site-settings";

export const REFERRAL_REWARD_PKR = 150;
export const REFERRAL_MIN_ORDER_PKR = 500;

export function normalizeReferralCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 20);
}

function makeCouponCode(prefix: string): string {
  return `${prefix}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

/**
 * Validate a referral code before creating a new customer account.
 * Returns null if valid (or empty, or if referral system is disabled), or an error string.
 */
export async function validateReferralCodeForSignup(
  rawCode: unknown
): Promise<string | null> {
  const code = normalizeReferralCode(rawCode);
  if (!code) return null;

  const enabled = await isReferralEnabled();
  if (!enabled) return null;

  if (code.length < 4) {
    return "Invalid referral code. Check the code (e.g. KF-A1B2C3) or leave it blank.";
  }

  const res = await query<{ id: string }>(
    `SELECT id FROM customers WHERE UPPER(referral_code) = $1 LIMIT 1`,
    [code]
  );
  if (res.rows.length === 0) {
    return "Referral code not found. Check the code or leave it blank.";
  }

  return null;
}

/**
 * Apply a friend's referral code to a customer account during signup or 1-time password setup.
 */
export async function applyReferralCodeToCustomer(
  customerId: string,
  rawCode: unknown
): Promise<
  | { ok: true; applied: false }
  | { ok: true; applied: true; welcomeCoupon: string; rewardPkr: number }
  | { ok: false; error: string }
> {
  const code = normalizeReferralCode(rawCode);
  if (!code) return { ok: true, applied: false };

  const enabled = await isReferralEnabled();
  if (!enabled) return { ok: true, applied: false };

  if (code.length < 4) {
    return {
      ok: false,
      error: "Invalid referral code. Check the code or leave it blank.",
    };
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const meRes = await client.query<{
      id: string;
      referred_by: string | null;
      referral_code: string | null;
    }>(
      `SELECT id, referred_by, referral_code FROM customers WHERE id = $1 LIMIT 1`,
      [customerId]
    );
    const me = meRes.rows[0];
    if (!me) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Account not found." };
    }
    if (me.referred_by) {
      await client.query("ROLLBACK");
      return { ok: true, applied: false };
    }
    if (me.referral_code && me.referral_code.toUpperCase() === code) {
      await client.query("ROLLBACK");
      return { ok: false, error: "You cannot use your own referral code." };
    }

    const referrerRes = await client.query<{ id: string }>(
      `SELECT id FROM customers WHERE UPPER(referral_code) = $1 LIMIT 1`,
      [code]
    );
    const referrer = referrerRes.rows[0];
    if (!referrer) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        error: "Referral code not found. Check the code or leave it blank.",
      };
    }

    const welcomeCoupon = makeCouponCode("REF150-");
    await client.query(
      `INSERT INTO promo_codes (restaurant_id, code, discount_type, discount_value, min_order_pkr, is_active, max_uses, uses_count, owner_customer_id, expires_at)
       VALUES (NULL, $1, 'flat', $2, $3, TRUE, 1, 0, $4, NOW() + INTERVAL '30 days')`,
      [welcomeCoupon, REFERRAL_REWARD_PKR, REFERRAL_MIN_ORDER_PKR, customerId]
    );

    await client.query(
      `UPDATE customers SET referred_by = $1 WHERE id = $2`,
      [referrer.id, customerId]
    );

    await client.query(
      `INSERT INTO referrals (referrer_id, referee_id, reward_pkr, referee_coupon_code, status)
       VALUES ($1, $2, $3, $4, 'pending')
       ON CONFLICT (referee_id) DO NOTHING`,
      [referrer.id, customerId, REFERRAL_REWARD_PKR, welcomeCoupon]
    );

    await client.query("COMMIT");
    return {
      ok: true,
      applied: true,
      welcomeCoupon,
      rewardPkr: REFERRAL_REWARD_PKR,
    };
  } catch {
    await client.query("ROLLBACK");
    return { ok: false, error: "Could not apply referral code." };
  } finally {
    client.release();
  }
}
