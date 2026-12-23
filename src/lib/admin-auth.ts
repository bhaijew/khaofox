import crypto from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "zeelema_admin_session";
const ADMIN_TTL_SECONDS = 60 * 60 * 24 * 3; // 3 days

export interface AdminSession {
  typ?: "admin";
  email: string;
  role: "super_admin";
  exp: number;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  return "zeelema-local-dev-secret-change-me";
}

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return "";
  return raw.trim().replace(/^["']|["']$/g, "").trim();
}

export function isAdminEnvConfigured(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return Boolean(
    cleanEnvValue(process.env.ADMIN_EMAIL) &&
      cleanEnvValue(process.env.ADMIN_PASSWORD)
  );
}

export function verifyAdminCredentials(email: string, password: string): boolean {
  const expectedEmail =
    cleanEnvValue(process.env.ADMIN_EMAIL) ||
    (process.env.NODE_ENV !== "production" ? "admin@zeelema.pk" : "");
  const expectedPassword =
    cleanEnvValue(process.env.ADMIN_PASSWORD) ||
    (process.env.NODE_ENV !== "production" ? "zeelema-admin-123" : "");

  if (!expectedEmail || !expectedPassword) {
    return false;
  }

  const emailBuf = Buffer.from(email.trim().toLowerCase(), "utf8");
  const expectedEmailBuf = Buffer.from(expectedEmail.toLowerCase(), "utf8");
  const passBuf = Buffer.from(password.trim(), "utf8");
  const expectedPassBuf = Buffer.from(expectedPassword, "utf8");

  const emailMatch =
    emailBuf.length === expectedEmailBuf.length &&
    crypto.timingSafeEqual(emailBuf, expectedEmailBuf);
  const passMatch =
    passBuf.length === expectedPassBuf.length &&
    crypto.timingSafeEqual(passBuf, expectedPassBuf);

  return emailMatch && passMatch;
}

export function signAdminToken(email: string): string {
  const payload: AdminSession = {
    typ: "admin",
    email,
    role: "super_admin",
    exp: Math.floor(Date.now() / 1000) + ADMIN_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(token: string): AdminSession | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as AdminSession & { customerId?: unknown; restaurantId?: unknown };
    if (
      (decoded.typ && decoded.typ !== "admin") ||
      decoded.customerId ||
      decoded.restaurantId ||
      decoded.role !== "super_admin" ||
      !decoded.email ||
      !decoded.exp ||
      decoded.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;
  await io();
  return verifyAdminToken(token);
}
