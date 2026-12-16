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

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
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
