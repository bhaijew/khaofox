import { NextResponse } from "next/server";

interface Bucket {
  count: number;
  resetAt: number;
}

const globalRateStore = globalThis as unknown as {
  zeelemaRateBuckets?: Map<string, Bucket>;
};

function getStore(): Map<string, Bucket> {
  if (!globalRateStore.zeelemaRateBuckets) {
    globalRateStore.zeelemaRateBuckets = new Map();
  }
  return globalRateStore.zeelemaRateBuckets;
}

/**
 * Resolve the client IP safely from trusted proxy headers.
 * Only honors `cf-connecting-ip` when TRUST_CLOUDFLARE_PROXY=true so direct
 * Vercel deployments cannot have their rate limits spoofed via client headers.
 */
export function getClientIp(request: Request): string {
  if (process.env.TRUST_CLOUDFLARE_PROXY === "true") {
    const cfIp = request.headers.get("cf-connecting-ip");
    if (cfIp) return cfIp.trim();
  }
  // Vercel sets x-vercel-forwarded-for / x-real-ip at the edge
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) {
    const parts = vercelIp.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "unknown";
}

/**
 * Fixed-window rate limiter stored in process memory.
 * Returns a 429 NextResponse if exceeded, or null when allowed.
 */
export function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  const store = getStore();
  const now = Date.now();

  if (store.size > 5_000) {
    for (const [k, b] of store.entries()) {
      if (now >= b.resetAt) store.delete(k);
    }
  }

  const existing = store.get(key);
  if (!existing || now >= existing.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  if (existing.count >= limit) {
    const retryAfterSecs = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000)
    );
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSecs) },
      }
    );
  }

  existing.count += 1;
  return null;
}
