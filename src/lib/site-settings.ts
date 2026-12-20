import { query } from "@/lib/db";

export interface SiteSettings {
  referralEnabled: boolean;
  engagementEngineEnabled: boolean;
  engagementWhatsappEnabled: boolean;
}

const SETTINGS_TTL_MS = 10_000;

const g = globalThis as unknown as {
  khaofoxSiteSettingsCache?: { data: SiteSettings; expiresAt: number };
};

export function invalidateSiteSettingsCache() {
  g.khaofoxSiteSettingsCache = undefined;
}

function parseBoolSetting(raw: unknown, fallback: boolean): boolean {
  if (typeof raw === "boolean") return raw;
  if (raw === "true") return true;
  if (raw === "false") return false;
  return fallback;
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
      `SELECT key, value FROM site_settings
       WHERE key IN ('referral_enabled', 'engagement_engine_enabled', 'engagement_whatsapp_enabled')`
    );
    const map = new Map(res.rows.map((r) => [r.key, r.value]));
    const data: SiteSettings = {
      referralEnabled: parseBoolSetting(map.get("referral_enabled"), true),
      engagementEngineEnabled: parseBoolSetting(
        map.get("engagement_engine_enabled"),
        true
      ),
      engagementWhatsappEnabled: parseBoolSetting(
        map.get("engagement_whatsapp_enabled"),
        true
      ),
    };
    g.khaofoxSiteSettingsCache = { data, expiresAt: now + SETTINGS_TTL_MS };
    return data;
  } catch {
    return {
      referralEnabled: true,
      engagementEngineEnabled: true,
      engagementWhatsappEnabled: true,
    };
  }
}

export async function isReferralEnabled(): Promise<boolean> {
  const settings = await getSiteSettings();
  return settings.referralEnabled;
}

export async function setReferralEnabled(
  enabled: boolean
): Promise<SiteSettings> {
  return updateSiteSettings({ referralEnabled: Boolean(enabled) });
}

export async function updateSiteSettings(
  partial: Partial<SiteSettings>
): Promise<SiteSettings> {
  const pairs: Array<[string, boolean]> = [];
  if (typeof partial.referralEnabled === "boolean") {
    pairs.push(["referral_enabled", partial.referralEnabled]);
  }
  if (typeof partial.engagementEngineEnabled === "boolean") {
    pairs.push(["engagement_engine_enabled", partial.engagementEngineEnabled]);
  }
  if (typeof partial.engagementWhatsappEnabled === "boolean") {
    pairs.push([
      "engagement_whatsapp_enabled",
      partial.engagementWhatsappEnabled,
    ]);
  }

  for (const [key, val] of pairs) {
    await query(
      `INSERT INTO site_settings (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value,
             updated_at = NOW()`,
      [key, JSON.stringify(val)]
    );
  }

  invalidateSiteSettingsCache();
  return getSiteSettings({ bypassCache: true });
}
