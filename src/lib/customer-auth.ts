import crypto from "node:crypto";
import { io } from "next/cache";
import { cookies, headers } from "next/headers";

export const CUSTOMER_COOKIE_NAME = "zeelema_customer_session";
const CUSTOMER_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface CustomerSession {
  typ?: "customer";
  customerId: string;
  name: string;
  phone: string;
  email: string;
  defaultAddress: string | null;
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

export function signCustomerToken(
  payload: Omit<CustomerSession, "exp" | "typ">
): string {
  const full: CustomerSession = {
    typ: "customer",
    ...payload,
    exp: Math.floor(Date.now() / 1000) + CUSTOMER_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyCustomerToken(token: string): CustomerSession | null {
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
    ) as CustomerSession & { role?: unknown; restaurantId?: unknown };
    if (
      (decoded.typ && decoded.typ !== "customer") ||
      decoded.role ||
      decoded.restaurantId ||
      !decoded.customerId ||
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

export async function getCustomerSession(): Promise<CustomerSession | null> {
  const cookieStore = await cookies();
  let token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
  if (!token) {
    const reqHeaders = await headers();
    const authHeader = reqHeaders.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }
  if (!token) return null;
  await io();
  return verifyCustomerToken(token);
}
