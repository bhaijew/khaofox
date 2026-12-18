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

const CHUNK_SIZE = 48_000;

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

  const lenRes = await query<{ len: number | null; prefix: string | null }>(
    `SELECT length(${column})::int AS len, substr(${column}, 1, 200) AS prefix
     FROM ${table}
     WHERE ${whereCol} = $1
     LIMIT 1`,
    [whereVal]
  );

  const meta = lenRes.rows[0];
  if (!meta || !meta.len || !meta.prefix) {
    return null;
  }

  if (!meta.prefix.startsWith("data:")) {
    return { redirectUrl: meta.prefix };
  }

  let fullDataUrl = "";
  if (meta.len <= CHUNK_SIZE) {
    const res = await query<{ val: string | null }>(
      `SELECT ${column} AS val FROM ${table} WHERE ${whereCol} = $1 LIMIT 1`,
      [whereVal]
    );
    fullDataUrl = res.rows[0]?.val ?? "";
  } else {
    const offsets: number[] = [];
    for (let pos = 1; pos <= meta.len; pos += CHUNK_SIZE) {
      offsets.push(pos);
    }
    const chunks = await Promise.all(
      offsets.map((pos) =>
        query<{ chunk: string | null }>(
          `SELECT substr(${column}, $2, $3) AS chunk FROM ${table} WHERE ${whereCol} = $1 LIMIT 1`,
          [whereVal, pos, CHUNK_SIZE]
        ).then((r) => r.rows[0]?.chunk ?? "")
      )
    );
    fullDataUrl = chunks.join("");
  }

  const decoded = decodeDataUrl(fullDataUrl);
  if (!decoded) {
    return null;
  }

  cache.set(cacheKey, decoded);
  return { media: decoded };
}
