import { query } from "@/lib/db";

export interface SiteSettings {
  referralEnabled: boolean;
}

const SETTINGS_TTL_MS = 10_000;

const g = globalThis as unknown as {
  khaofoxSiteSettingsCache?: { data: SiteSettings; expiresAt: number };
};

export function invalidateSiteSettingsCache() {
  g.khaofoxSiteSettingsCache = undefined;
}

export async function getSiteSettings(options?: {
  bypassCache?: boolean;
}): Promise<SiteSettings> {
  const now = Date.now();
  if (
    !options?.bypassCache &&
    g.khaofoxSiteSettingsCache &&
    now < g.khaofoxSiteSettingsCache.expiresAt
  ) {
    return g.khaofoxSiteSettingsCache.data;
  }

  try {
    const res = await query<{ key: string; value: unknown }>(
      `SELECT key, value FROM site_settings WHERE key IN ('referral_enabled')`
    );
    const map = new Map(res.rows.map((r) => [r.key, r.value]));
    const rawRef = map.get("referral_enabled");
    const referralEnabled =
      typeof rawRef === "boolean" ? rawRef : rawRef !== "false";

    const data: SiteSettings = { referralEnabled };
    g.khaofoxSiteSettingsCache = { data, expiresAt: now + SETTINGS_TTL_MS };
    return data;
  } catch {
    return { referralEnabled: true };
  }
}

export async function isReferralEnabled(): Promise<boolean> {
  const settings = await getSiteSettings();
  return settings.referralEnabled;
}

export async function setReferralEnabled(
  enabled: boolean
): Promise<SiteSettings> {
  await query(
    `INSERT INTO site_settings (key, value, updated_at)
     VALUES ('referral_enabled', $1::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_at = NOW()`,
    [JSON.stringify(Boolean(enabled))]
  );
  const data: SiteSettings = { referralEnabled: Boolean(enabled) };
  g.khaofoxSiteSettingsCache = {
    data,
    expiresAt: Date.now() + SETTINGS_TTL_MS,
  };
  return data;
}
