import { query } from "@/lib/db";

interface CachedMedia {
  mime: string;
  buffer: Buffer;
}

const globalMediaStore = globalThis as unknown as {
  zeelemaMediaCache?: Map<string, CachedMedia>;
};

function getCache(): Map<string, CachedMedia> {
  if (!globalMediaStore.zeelemaMediaCache) {
    globalMediaStore.zeelemaMediaCache = new Map();
  }
  return globalMediaStore.zeelemaMediaCache;
}

export function invalidateMediaCache(cacheKey: string) {
  globalMediaStore.zeelemaMediaCache?.delete(cacheKey);
}

function decodeDataUrl(dataUrl: string): CachedMedia | null {
  const match =
    /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl
    );
  if (!match) return null;
  return {
    mime: match[1],
    buffer: Buffer.from(match[2], "base64"),
  };
}

export async function fetchMediaFromDb(
  cacheKey: string,
  table: "restaurants" | "menu_items" | "home_banners" | "orders",
  column: "logo_url" | "banner_url" | "image_url" | "payment_proof_url",
  whereCol: "slug" | "id",
  whereVal: string
): Promise<{ media?: CachedMedia; redirectUrl?: string } | null> {
  const cache = getCache();
  const cached = cache.get(cacheKey);
  if (cached) {
    return { media: cached };
  }

  // Single-roundtrip fetch (avoids 6x parallel chunk queries on cold serverless starts)
  const res = await query<{ val: string | null }>(
    `SELECT ${column} AS val
     FROM ${table}
     WHERE ${whereCol} = $1
     LIMIT 1`,
    [whereVal]
  );

  const val = res.rows[0]?.val;
  if (!val) {
    return null;
  }

  if (!val.startsWith("data:")) {
    // Only allow safe local relative paths (block open redirects to external URLs)
    if (val.startsWith("/") && !val.startsWith("//") && !val.includes("\\")) {
      return { redirectUrl: val };
    }
    return null;
  }

  const decoded = decodeDataUrl(val);
  if (!decoded) {
    return null;
  }

  if (cache.size >= 150) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(cacheKey, decoded);
  return { media: decoded };
}
