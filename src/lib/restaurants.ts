import { connection } from "next/server";
import { query } from "@/lib/db";
import {
  computeEffectiveIsOpen,
  DEFAULT_CLOSING_TIME,
  DEFAULT_OPENING_TIME,
  normalizeTimeHHMM,
} from "@/lib/store-hours";

interface CacheEntry<T> {
  data: T;
  freshUntil: number;
  staleUntil: number;
}

const FRESH_TTL_MS = 30_000;
const STALE_TTL_MS = 300_000;
const MENU_POLL_FRESH_TTL_MS = 10_000;
const STATUS_FRESH_TTL_MS = 5_000;
const STATUS_STALE_TTL_MS = 20_000;
const MAX_SLUG_CACHE_ENTRIES = 300;

export interface HomeBanner {
  id: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  ctaText: string;
  ctaHref: string;
  bgGradient: string;
  imageUrl: string | null;
  areaSlug: string | null;
  sortOrder: number;
}

const globalCache = globalThis as unknown as {
  zeelemaPublicRestaurantsCache?: CacheEntry<{
    restaurants: PublicRestaurant[];
    areas: AreaOption[];
    dishes: PublicSearchDish[];
  }>;
  zeelemaPublicRestaurantsInFlight?: Promise<{
    restaurants: PublicRestaurant[];
    areas: AreaOption[];
    dishes: PublicSearchDish[];
  }>;
  zeelemaHomeBannersCache?: CacheEntry<HomeBanner[]>;
  zeelemaHomeBannersInFlight?: Promise<HomeBanner[]>;
  zeelemaRestaurantDetailCache?: Map<string, CacheEntry<RestaurantDetail | null>>;
  zeelemaRestaurantDetailInFlight?: Map<string, Promise<RestaurantDetail | null>>;
  zeelemaStatusSnapshotCache?: Map<string, CacheEntry<RestaurantStatusSnapshot[]>>;
  zeelemaStatusSnapshotInFlight?: Map<string, Promise<RestaurantStatusSnapshot[]>>;
};

export function invalidateHomeBannersCache() {
  globalCache.zeelemaHomeBannersCache = undefined;
}

export async function getActiveHomeBanners(): Promise<HomeBanner[]> {
  await connection();
  const now = Date.now();
  const cached = globalCache.zeelemaHomeBannersCache;
  if (cached && now < cached.freshUntil) {
    return cached.data;
  }

  const refresh = () => {
    if (!globalCache.zeelemaHomeBannersInFlight) {
      globalCache.zeelemaHomeBannersInFlight = query<{
        id: string;
        title: string;
        subtitle: string | null;
        badge_text: string | null;
        cta_text: string | null;
        cta_href: string | null;
        bg_gradient: string;
        image_url: string | null;
        area_slug: string | null;
        sort_order: number;
      }>(
        `SELECT
          id,
          title,
          subtitle,
          badge_text,
          cta_text,
          cta_href,
          bg_gradient,
          CASE
            WHEN image_url IS NULL OR image_url = '' THEN NULL
            WHEN image_url LIKE 'data:%' THEN '/api/media/banner/' || id::text
            ELSE image_url
          END AS image_url,
          area_slug,
          sort_order
         FROM home_banners
         WHERE is_active = TRUE
         ORDER BY sort_order ASC, created_at DESC
         LIMIT 10`
      )
        .then((res) => {
          const rows: HomeBanner[] = res.rows.map((r) => ({
            id: r.id,
            title: r.title,
            subtitle: r.subtitle,
            badgeText: r.badge_text,
            ctaText: r.cta_text ?? "Order Now",
            ctaHref: r.cta_href ?? "#restaurants-list",
            bgGradient: r.bg_gradient,
            imageUrl: r.image_url,
            areaSlug: r.area_slug,
            sortOrder: r.sort_order,
          }));
          const t = Date.now();
          globalCache.zeelemaHomeBannersCache = {
            data: rows,
            freshUntil: t + FRESH_TTL_MS,
            staleUntil: t + STALE_TTL_MS,
          };
          return rows;
        })
        .catch(() => [])
        .finally(() => {
          globalCache.zeelemaHomeBannersInFlight = undefined;
        });
    }
    return globalCache.zeelemaHomeBannersInFlight;
  };

  if (cached && now < cached.staleUntil) {
    void refresh().catch(() => {});
    return cached.data;
  }
  return refresh();
}

export function invalidateRestaurantCache(slug?: string) {
  globalCache.zeelemaPublicRestaurantsCache = undefined;
  globalCache.zeelemaStatusSnapshotCache?.clear();
  if (slug && globalCache.zeelemaRestaurantDetailCache) {
    globalCache.zeelemaRestaurantDetailCache.delete(slug.trim().toLowerCase());
  } else {
    globalCache.zeelemaRestaurantDetailCache?.clear();
  }
}

export interface PublicRestaurant {
  id: string;
  name: string;
  slug: string;
  areaName: string;
  areaSlug: string;
  deliveryTimeMins: number;
  deliveryFeePkr: number;
  minOrderPkr: number;
  freeDeliveryMinPkr: number;
  distancePricingEnabled: boolean;
  baseDeliveryKm: number;
  perKmFeePkr: number;
  maxDeliveryKm: number;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  packagingFeePkr: number;
  busyMode: boolean;
  busyExtraMins: number;
  latitude: number | null;
  longitude: number | null;
  isOpen: boolean;
  manualIsOpen: boolean;
  openingTime: string;
  closingTime: string;
  lastOrderTime: string | null;
  enforceSchedule: boolean;
  offerText: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  rating: number;
  reviewCount: number;
  isSponsored: boolean;
  minMenuPricePkr?: number | null;
  hasDeals?: boolean;
  autoDiscountPercent?: number;
  autoDiscountMinPkr?: number;
  dineInDealActive?: boolean;
  dineInDealTitle?: string | null;
  dineInDealExpiresAt?: string | null;
  onlinePaymentAllowed?: boolean;
  onlinePaymentEnabled?: boolean;
  easypaisaNumber?: string | null;
  easypaisaTitle?: string | null;
  jazzcashNumber?: string | null;
  jazzcashTitle?: string | null;
  categories: string[];
  menuSearchText?: string;
}

export interface PublicSearchDish {
  id: string;
  name: string;
  category: string;
  pricePkr: number;
  originalPricePkr?: number | null;
  hasVariants: boolean;
  imageUrl: string | null;
  isDeal: boolean;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  areaSlug: string;
  areaName: string;
}

export interface ProductVariantOption {
  name: string;
  pricePkr: number;
  originalPricePkr?: number | null;
}

export interface ProductAddonOption {
  name: string;
  pricePkr: number;
  originalPricePkr?: number | null;
}

export interface ProductAddonsConfig {
  toppings: ProductAddonOption[];
  veggies: ProductAddonOption[];
  baseSauces: ProductAddonOption[];
  frequentlyBought: ProductAddonOption[];
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  pricePkr: number;
  originalPricePkr?: number | null;
  description: string | null;
  imageUrl: string | null;
  isDeal: boolean;
  variants: ProductVariantOption[];
  addonsConfig: ProductAddonsConfig;
  isAvailable: boolean;
  isPopular?: boolean;
  orderCount?: number;
}

export interface RestaurantDetail extends PublicRestaurant {
  menuItems: MenuItem[];
}

export interface AreaOption {
  slug: string;
  name: string;
}

interface RestaurantRow {
  id: string;
  name: string;
  slug: string;
  area_name: string;
  area_slug: string;
  delivery_time_mins: number;
  delivery_fee_pkr: number;
  min_order_pkr: number;
  free_delivery_min_pkr: number | null;
  distance_pricing_enabled: boolean | null;
  base_delivery_km: string | number | null;
  per_km_fee_pkr: number | null;
  max_delivery_km: string | number | null;
  delivery_enabled: boolean | null;
  pickup_enabled: boolean | null;
  packaging_fee_pkr: number | null;
  busy_mode: boolean | null;
  busy_extra_mins: number | null;
  latitude: number | null;
  longitude: number | null;
  is_open: boolean;
  opening_time: string | null;
  closing_time: string | null;
  last_order_time: string | null;
  enforce_schedule: boolean | null;
  auto_discount_percent: number | null;
  auto_discount_min_pkr: number | null;
  dine_in_deal_active: boolean | null;
  dine_in_deal_title: string | null;
  dine_in_deal_expires_at: string | null;
  offer_text: string | null;
  logo_url: string | null;
  banner_url: string | null;
  rating: string;
  review_count: number;
  is_sponsored_active: boolean;
  min_menu_price_pkr?: number | null;
  has_deals?: boolean;
  online_payment_allowed?: boolean | null;
  online_payment_enabled?: boolean | null;
  easypaisa_number?: string | null;
  easypaisa_title?: string | null;
  jazzcash_number?: string | null;
  jazzcash_title?: string | null;
  categories: string[] | null;
  menu_search_text?: string | null;
}

async function fetchPublicRestaurantsFromDb(): Promise<{
  restaurants: PublicRestaurant[];
  areas: AreaOption[];
  dishes: PublicSearchDish[];
}> {
  const [areasResult, restaurantsResult, dishesResult] = await Promise.all([
    query<AreaOption>(
      `SELECT slug, name FROM areas WHERE is_active = TRUE ORDER BY name ASC`
    ),
    query<RestaurantRow>(
      `SELECT
        r.id,
        r.name,
        r.slug,
        a.name AS area_name,
        a.slug AS area_slug,
        r.delivery_time_mins,
        r.delivery_fee_pkr,
        r.min_order_pkr,
        r.free_delivery_min_pkr,
        r.distance_pricing_enabled,
        r.base_delivery_km,
        r.per_km_fee_pkr,
        r.max_delivery_km,
        r.delivery_enabled,
        r.pickup_enabled,
        r.packaging_fee_pkr,
        r.busy_mode,
        r.busy_extra_mins,
        r.latitude,
        r.longitude,
        r.is_open,
        r.opening_time,
        r.closing_time,
        r.last_order_time,
        r.enforce_schedule,
        COALESCE(r.auto_discount_percent, 0) AS auto_discount_percent,
        COALESCE(r.auto_discount_min_pkr, 0) AS auto_discount_min_pkr,
        (COALESCE(r.dine_in_deal_enabled, FALSE) AND (r.dine_in_deal_expires_at IS NULL OR r.dine_in_deal_expires_at > NOW())) AS dine_in_deal_active,
        r.dine_in_deal_title,
        r.dine_in_deal_expires_at::text AS dine_in_deal_expires_at,
        r.offer_text,
        CASE
          WHEN r.logo_url IS NULL OR r.logo_url = '' THEN NULL
          WHEN r.logo_url LIKE 'data:%' THEN '/api/media/restaurant/' || r.slug || '?type=logo'
          ELSE r.logo_url
        END AS logo_url,
        CASE
          WHEN r.banner_url IS NULL OR r.banner_url = '' THEN NULL
          WHEN r.banner_url LIKE 'data:%' THEN '/api/media/restaurant/' || r.slug || '?type=banner'
          ELSE r.banner_url
        END AS banner_url,
        COALESCE(
          (SELECT ROUND(AVG(rv.rating)::numeric, 1) FROM reviews rv WHERE rv.restaurant_id = r.id),
          0.0
        )::text AS rating,
        (SELECT COUNT(*)::int FROM reviews rv WHERE rv.restaurant_id = r.id) AS review_count,
        (r.is_sponsored AND r.sponsor_expires_at > NOW()) AS is_sponsored_active,
        (SELECT MIN(m.price_pkr)::int FROM menu_items m WHERE m.restaurant_id = r.id AND m.is_available = TRUE) AS min_menu_price_pkr,
        EXISTS(SELECT 1 FROM menu_items m WHERE m.restaurant_id = r.id AND m.is_available = TRUE AND m.is_deal = TRUE) AS has_deals,
        COALESCE(
          (SELECT ARRAY_AGG(DISTINCT m.category)
           FROM menu_items m
           WHERE m.restaurant_id = r.id AND m.is_available = TRUE),
          '{}'
        ) AS categories,
        COALESCE(
          (SELECT STRING_AGG(DISTINCT LOWER(COALESCE(m.category, '') || ' ' || COALESCE(m.name, '')), ' ')
           FROM menu_items m
           WHERE m.restaurant_id = r.id AND m.is_available = TRUE),
          ''
        ) AS menu_search_text
      FROM restaurants r
      INNER JOIN areas a ON a.id = r.area_id
      WHERE r.is_active = TRUE AND a.is_active = TRUE
      ORDER BY is_sponsored_active DESC, r.rating DESC, r.name ASC`
    ),
    query<{
      id: string;
      name: string;
      category: string;
      price_pkr: number;
      variants_config: unknown;
      image_url: string | null;
      is_deal: boolean;
      restaurant_id: string;
      restaurant_name: string;
      restaurant_slug: string;
      area_slug: string;
      area_name: string;
    }>(
      `SELECT
        m.id,
        m.name,
        m.category,
        m.price_pkr,
        m.variants_config,
        CASE
          WHEN m.image_url IS NULL OR m.image_url = '' THEN NULL
          WHEN m.image_url LIKE 'data:%' THEN '/api/media/menu/' || m.id::text
          ELSE m.image_url
        END AS image_url,
        m.is_deal,
        r.id AS restaurant_id,
        r.name AS restaurant_name,
        r.slug AS restaurant_slug,
        a.slug AS area_slug,
        a.name AS area_name
      FROM menu_items m
      INNER JOIN restaurants r ON r.id = m.restaurant_id
      INNER JOIN areas a ON a.id = r.area_id
      WHERE m.is_available = TRUE AND r.is_active = TRUE AND a.is_active = TRUE
      ORDER BY m.is_deal DESC, m.price_pkr ASC, m.name ASC
      LIMIT 600`
    ),
  ]);

  const dishes: PublicSearchDish[] = dishesResult.rows.map((d) => {
    const variants = normalizeVariantsConfig(d.variants_config);
    const minPrice =
      variants.length > 0
        ? Math.min(...variants.map((v) => v.pricePkr))
        : d.price_pkr;
    return {
      id: d.id,
      name: d.name,
      category: d.category,
      pricePkr: minPrice,
      hasVariants: variants.length > 0,
      imageUrl: d.image_url,
      isDeal: Boolean(d.is_deal),
      restaurantId: d.restaurant_id,
      restaurantName: d.restaurant_name,
      restaurantSlug: d.restaurant_slug,
      areaSlug: d.area_slug,
      areaName: d.area_name,
    };
  });

  return {
    areas: areasResult.rows,
    dishes,
    restaurants: restaurantsResult.rows.map((row) => {
      const openingTime = normalizeTimeHHMM(row.opening_time, DEFAULT_OPENING_TIME);
      const closingTime = normalizeTimeHHMM(row.closing_time, DEFAULT_CLOSING_TIME);
      const lastOrderTime = row.last_order_time ? normalizeTimeHHMM(row.last_order_time, "") || null : null;
      const manualIsOpen = row.is_open ?? true;
      const enforceSchedule = Boolean(row.enforce_schedule);
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        areaName: row.area_name,
        areaSlug: row.area_slug,
        deliveryTimeMins: row.delivery_time_mins,
        deliveryFeePkr: row.delivery_fee_pkr ?? 0,
        minOrderPkr: row.min_order_pkr ?? 0,
        freeDeliveryMinPkr: row.free_delivery_min_pkr ?? 0,
        distancePricingEnabled: Boolean(row.distance_pricing_enabled),
        baseDeliveryKm: Number(row.base_delivery_km ?? 3),
        perKmFeePkr: row.per_km_fee_pkr ?? 0,
        maxDeliveryKm: Number(row.max_delivery_km ?? 0),
        deliveryEnabled: row.delivery_enabled ?? true,
        pickupEnabled: row.pickup_enabled ?? true,
        packagingFeePkr: row.packaging_fee_pkr ?? 0,
        busyMode: Boolean(row.busy_mode),
        busyExtraMins: row.busy_extra_mins ?? 15,
        latitude: row.latitude ?? null,
        longitude: row.longitude ?? null,
        manualIsOpen,
        openingTime,
        closingTime,
        lastOrderTime,
        enforceSchedule,
        isOpen: computeEffectiveIsOpen({
          manualIsOpen,
          openingTime,
          closingTime,
          lastOrderTime,
          enforceSchedule,
        }),
        offerText: row.offer_text,
        logoUrl: row.logo_url,
        bannerUrl: row.banner_url,
        rating: Number(row.rating),
        reviewCount: row.review_count ?? 0,
        isSponsored: row.is_sponsored_active,
        minMenuPricePkr: row.min_menu_price_pkr ?? null,
        hasDeals: Boolean(row.has_deals),
        autoDiscountPercent: Number(row.auto_discount_percent ?? 0),
        autoDiscountMinPkr: Number(row.auto_discount_min_pkr ?? 0),
        dineInDealActive: Boolean(row.dine_in_deal_active),
        dineInDealTitle: row.dine_in_deal_title ?? null,
        dineInDealExpiresAt: row.dine_in_deal_expires_at ?? null,
        categories: row.categories ?? [],
        menuSearchText: row.menu_search_text ?? "",
      };
    }),
  };
}

function withFreshScheduleStatus<
  T extends {
    manualIsOpen: boolean;
    openingTime: string;
    closingTime: string;
    lastOrderTime?: string | null;
    enforceSchedule: boolean;
    isOpen: boolean;
  },
>(r: T): T {
  const freshIsOpen = computeEffectiveIsOpen({
    manualIsOpen: r.manualIsOpen,
    openingTime: r.openingTime,
    closingTime: r.closingTime,
    lastOrderTime: r.lastOrderTime,
    enforceSchedule: r.enforceSchedule,
  });
  return freshIsOpen === r.isOpen ? r : { ...r, isOpen: freshIsOpen };
}

export async function getPublicRestaurants(): Promise<{
  restaurants: PublicRestaurant[];
  areas: AreaOption[];
  dishes: PublicSearchDish[];
}> {
  await connection();
  const now = Date.now();
  const cached = globalCache.zeelemaPublicRestaurantsCache;
  if (cached && now < cached.freshUntil) {
    return {
      areas: cached.data.areas,
      dishes: cached.data.dishes,
      restaurants: cached.data.restaurants.map(withFreshScheduleStatus),
    };
  }

  const refresh = () => {
    if (!globalCache.zeelemaPublicRestaurantsInFlight) {
      globalCache.zeelemaPublicRestaurantsInFlight = fetchPublicRestaurantsFromDb()
        .then((data) => {
          const t = Date.now();
          globalCache.zeelemaPublicRestaurantsCache = {
            data,
            freshUntil: t + FRESH_TTL_MS,
            staleUntil: t + STALE_TTL_MS,
          };
          return data;
        })
        .finally(() => {
          globalCache.zeelemaPublicRestaurantsInFlight = undefined;
        });
    }
    return globalCache.zeelemaPublicRestaurantsInFlight;
  };

  if (cached && now < cached.staleUntil) {
    void refresh().catch(() => {});
    return {
      areas: cached.data.areas,
      dishes: cached.data.dishes,
      restaurants: cached.data.restaurants.map(withFreshScheduleStatus),
    };
  }

  return refresh();
}

interface MenuItemRow {
  id: string;
  name: string;
  category: string;
  price_pkr: number;
  description: string | null;
  image_url: string | null;
  is_deal: boolean;
  variants_config: unknown;
  addons_config: Partial<ProductAddonsConfig> | null;
  is_available: boolean;
  order_count?: number;
}

export function normalizeVariantsConfig(raw: unknown): ProductVariantOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ProductVariantOption[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const rawName = (x as { name?: unknown }).name;
    const rawPrice = (x as { pricePkr?: unknown }).pricePkr;
    if (typeof rawName !== "string") continue;
    const name = rawName.trim().slice(0, 50);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    const pricePkr =
      typeof rawPrice === "number" && Number.isFinite(rawPrice) && rawPrice >= 0
        ? Math.min(100_000, Math.round(rawPrice))
        : 0;
    seen.add(key);
    out.push({ name, pricePkr });
    if (out.length >= 12) break;
  }
  return out;
}

export function normalizeAddonsConfig(
  raw: Partial<ProductAddonsConfig> | null | undefined
): ProductAddonsConfig {
  const cleanList = (arr: unknown): ProductAddonOption[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (x): x is { name: string; pricePkr?: unknown } =>
          Boolean(x) && typeof x === "object" && typeof (x as { name?: unknown }).name === "string"
      )
      .map((x) => ({
        name: x.name.trim(),
        pricePkr:
          typeof x.pricePkr === "number" && Number.isFinite(x.pricePkr) && x.pricePkr >= 0
            ? Math.round(x.pricePkr)
            : 0,
      }))
      .filter((x) => x.name.length > 0);
  };

  return {
    toppings: cleanList(raw?.toppings),
    veggies: cleanList(raw?.veggies),
    baseSauces: cleanList(raw?.baseSauces),
    frequentlyBought: cleanList(raw?.frequentlyBought),
  };
}

export async function getRestaurantBySlugLive(
  slug: string
): Promise<RestaurantDetail | null> {
  const safeSlug = slug.trim().toLowerCase();
  if (!safeSlug || !/^[a-z0-9-]+$/.test(safeSlug)) {
    return null;
  }

  const result = await query<
    Omit<RestaurantRow, "categories"> & { menu_items: MenuItemRow[] | null }
  >(
    `SELECT
      r.id,
      r.name,
      r.slug,
      a.name AS area_name,
      a.slug AS area_slug,
      r.delivery_time_mins,
      r.delivery_fee_pkr,
      r.min_order_pkr,
      r.free_delivery_min_pkr,
      r.distance_pricing_enabled,
      r.base_delivery_km,
      r.per_km_fee_pkr,
      r.max_delivery_km,
      r.delivery_enabled,
      r.pickup_enabled,
      r.packaging_fee_pkr,
      r.busy_mode,
      r.busy_extra_mins,
      r.latitude,
      r.longitude,
      r.is_open,
      r.opening_time,
      r.closing_time,
      r.last_order_time,
      r.enforce_schedule,
      COALESCE(r.auto_discount_percent, 0) AS auto_discount_percent,
      COALESCE(r.auto_discount_min_pkr, 0) AS auto_discount_min_pkr,
      (COALESCE(r.dine_in_deal_enabled, FALSE) AND (r.dine_in_deal_expires_at IS NULL OR r.dine_in_deal_expires_at > NOW())) AS dine_in_deal_active,
      r.dine_in_deal_title,
      r.dine_in_deal_expires_at::text AS dine_in_deal_expires_at,
      r.offer_text,
      CASE
        WHEN r.logo_url IS NULL OR r.logo_url = '' THEN NULL
        WHEN r.logo_url LIKE 'data:%' THEN '/api/media/restaurant/' || r.slug || '?type=logo'
        ELSE r.logo_url
      END AS logo_url,
      CASE
        WHEN r.banner_url IS NULL OR r.banner_url = '' THEN NULL
        WHEN r.banner_url LIKE 'data:%' THEN '/api/media/restaurant/' || r.slug || '?type=banner'
        ELSE r.banner_url
      END AS banner_url,
      COALESCE(
        (SELECT ROUND(AVG(rv.rating)::numeric, 1) FROM reviews rv WHERE rv.restaurant_id = r.id),
        0.0
      )::text AS rating,
      (SELECT COUNT(*)::int FROM reviews rv WHERE rv.restaurant_id = r.id) AS review_count,
      (r.is_sponsored AND r.sponsor_expires_at > NOW()) AS is_sponsored_active,
      COALESCE(r.online_payment_allowed, FALSE) AS online_payment_allowed,
      COALESCE(r.online_payment_enabled, FALSE) AS online_payment_enabled,
      CASE WHEN COALESCE(r.online_payment_allowed, FALSE) AND COALESCE(r.online_payment_enabled, FALSE) THEN r.easypaisa_number ELSE NULL END AS easypaisa_number,
      CASE WHEN COALESCE(r.online_payment_allowed, FALSE) AND COALESCE(r.online_payment_enabled, FALSE) THEN r.easypaisa_title ELSE NULL END AS easypaisa_title,
      CASE WHEN COALESCE(r.online_payment_allowed, FALSE) AND COALESCE(r.online_payment_enabled, FALSE) THEN r.jazzcash_number ELSE NULL END AS jazzcash_number,
      CASE WHEN COALESCE(r.online_payment_allowed, FALSE) AND COALESCE(r.online_payment_enabled, FALSE) THEN r.jazzcash_title ELSE NULL END AS jazzcash_title,
      COALESCE(
        (
          SELECT JSON_AGG(m_row ORDER BY m_row.is_deal DESC, m_row.category ASC, m_row.name ASC)
          FROM (
            SELECT
              mi.id,
              mi.name,
              mi.category,
              mi.price_pkr,
              mi.original_price_pkr,
              mi.description,
              CASE
                WHEN mi.image_url IS NULL OR mi.image_url = '' THEN NULL
                WHEN mi.image_url LIKE 'data:%' THEN '/api/media/menu/' || mi.id::text
                ELSE mi.image_url
              END AS image_url,
              mi.is_deal,
              mi.variants_config,
              mi.addons_config,
              mi.is_available,
              COALESCE(oc.qty, 0)::int AS order_count
            FROM menu_items mi
            LEFT JOIN (
              SELECT oi.menu_item_id, SUM(oi.quantity)::int AS qty
              FROM order_items oi
              INNER JOIN orders o ON o.id = oi.order_id
              WHERE o.restaurant_id = r.id
                AND o.status <> 'cancelled'
                AND o.created_at >= NOW() - INTERVAL '60 days'
              GROUP BY oi.menu_item_id
            ) oc ON oc.menu_item_id = mi.id
            WHERE mi.restaurant_id = r.id AND mi.is_available = TRUE
          ) AS m_row
        ),
        '[]'::json
      ) AS menu_items
    FROM restaurants r
    INNER JOIN areas a ON a.id = r.area_id
    WHERE r.slug = $1 AND r.is_active = TRUE AND a.is_active = TRUE
    LIMIT 1`,
    [safeSlug]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const rawMenu = row.menu_items ?? [];
  const popularIds = new Set(
    rawMenu
      .filter((m) => (m.order_count ?? 0) > 0)
      .sort((a, b) => (b.order_count ?? 0) - (a.order_count ?? 0))
      .slice(0, 3)
      .map((m) => m.id)
  );

  const menuItems: MenuItem[] = rawMenu.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    pricePkr: m.price_pkr,
    originalPricePkr: (m as { original_price_pkr?: number | null }).original_price_pkr ?? null,
    description: m.description,
    imageUrl: m.image_url,
    isDeal: Boolean(m.is_deal),
    variants: normalizeVariantsConfig(m.variants_config),
    addonsConfig: normalizeAddonsConfig(m.addons_config),
    isAvailable: m.is_available,
    isPopular: popularIds.has(m.id),
    orderCount: m.order_count ?? 0,
  }));

  const categories = Array.from(new Set(menuItems.map((m) => m.category)));

  const openingTime = normalizeTimeHHMM(row.opening_time, DEFAULT_OPENING_TIME);
  const closingTime = normalizeTimeHHMM(row.closing_time, DEFAULT_CLOSING_TIME);
  const lastOrderTime = row.last_order_time ? normalizeTimeHHMM(row.last_order_time, "") || null : null;
  const manualIsOpen = row.is_open ?? true;
  const enforceSchedule = Boolean(row.enforce_schedule);

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    areaName: row.area_name,
    areaSlug: row.area_slug,
    deliveryTimeMins: row.delivery_time_mins,
    deliveryFeePkr: row.delivery_fee_pkr ?? 0,
    minOrderPkr: row.min_order_pkr ?? 0,
    freeDeliveryMinPkr: row.free_delivery_min_pkr ?? 0,
    distancePricingEnabled: Boolean(row.distance_pricing_enabled),
    baseDeliveryKm: Number(row.base_delivery_km ?? 3),
    perKmFeePkr: row.per_km_fee_pkr ?? 0,
    maxDeliveryKm: Number(row.max_delivery_km ?? 0),
    deliveryEnabled: row.delivery_enabled ?? true,
    pickupEnabled: row.pickup_enabled ?? true,
    packagingFeePkr: row.packaging_fee_pkr ?? 0,
    busyMode: Boolean(row.busy_mode),
    busyExtraMins: row.busy_extra_mins ?? 15,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    manualIsOpen,
    openingTime,
    closingTime,
    lastOrderTime,
    enforceSchedule,
    autoDiscountPercent: Number(row.auto_discount_percent ?? 0),
    autoDiscountMinPkr: Number(row.auto_discount_min_pkr ?? 0),
    dineInDealActive: Boolean(row.dine_in_deal_active),
    dineInDealTitle: row.dine_in_deal_title ?? null,
    dineInDealExpiresAt: row.dine_in_deal_expires_at ?? null,
    isOpen: computeEffectiveIsOpen({
      manualIsOpen,
      openingTime,
      closingTime,
      lastOrderTime,
      enforceSchedule,
    }),
    offerText: row.offer_text,
    logoUrl: row.logo_url,
    bannerUrl: row.banner_url,
    rating: Number(row.rating),
    reviewCount: row.review_count ?? 0,
    isSponsored: row.is_sponsored_active,
    onlinePaymentAllowed: Boolean(row.online_payment_allowed),
    onlinePaymentEnabled: Boolean(
      row.online_payment_allowed && row.online_payment_enabled
    ),
    easypaisaNumber:
      row.online_payment_allowed && row.online_payment_enabled
        ? row.easypaisa_number ?? null
        : null,
    easypaisaTitle:
      row.online_payment_allowed && row.online_payment_enabled
        ? row.easypaisa_title ?? null
        : null,
    jazzcashNumber:
      row.online_payment_allowed && row.online_payment_enabled
        ? row.jazzcash_number ?? null
        : null,
    jazzcashTitle:
      row.online_payment_allowed && row.online_payment_enabled
        ? row.jazzcash_title ?? null
        : null,
    categories,
    menuItems,
  };
}

export interface RestaurantStatusSnapshot {
  id: string;
  slug: string;
  manualIsOpen: boolean;
  isOpen: boolean;
  openingTime: string;
  closingTime: string;
  lastOrderTime: string | null;
  enforceSchedule: boolean;
  busyMode: boolean;
  busyExtraMins: number;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  rating: number;
  reviewCount: number;
  updatedAt: string;
}

export async function getRestaurantsStatusSnapshot(
  slug?: string,
  options?: { bypassCache?: boolean }
): Promise<RestaurantStatusSnapshot[]> {
  const safeSlug = slug?.trim().toLowerCase();
  const hasSlug = Boolean(safeSlug && /^[a-z0-9-]+$/.test(safeSlug));
  const cacheKey = hasSlug ? `slug:${safeSlug}` : "all";

  if (!globalCache.zeelemaStatusSnapshotCache) {
    globalCache.zeelemaStatusSnapshotCache = new Map();
  }
  if (!globalCache.zeelemaStatusSnapshotInFlight) {
    globalCache.zeelemaStatusSnapshotInFlight = new Map();
  }

  const cacheMap = globalCache.zeelemaStatusSnapshotCache;
  const inFlightMap = globalCache.zeelemaStatusSnapshotInFlight;
  const now = Date.now();
  const cached = !options?.bypassCache ? cacheMap.get(cacheKey) : undefined;

  if (cached && now < cached.freshUntil) {
    return cached.data.map(withFreshScheduleStatus);
  }

  const refresh = () => {
    const existing = inFlightMap.get(cacheKey);
    if (existing) return existing;

    const promise = query<{
      id: string;
      slug: string;
      is_open: boolean;
      opening_time: string | null;
      closing_time: string | null;
      last_order_time: string | null;
      enforce_schedule: boolean | null;
  auto_discount_percent: number | null;
  auto_discount_min_pkr: number | null;
  dine_in_deal_active: boolean | null;
  dine_in_deal_title: string | null;
  dine_in_deal_expires_at: string | null;
      busy_mode: boolean | null;
      busy_extra_mins: number | null;
      delivery_enabled: boolean | null;
      pickup_enabled: boolean | null;
      rating: string;
      review_count: number;
      updated_at: string;
    }>(
      hasSlug
        ? `SELECT r.id, r.slug, r.is_open, r.opening_time, r.closing_time, r.last_order_time, r.enforce_schedule, r.busy_mode, r.busy_extra_mins, r.delivery_enabled, r.pickup_enabled,
                  COALESCE((SELECT ROUND(AVG(rv.rating)::numeric, 1) FROM reviews rv WHERE rv.restaurant_id = r.id), 0.0)::text AS rating,
                  (SELECT COUNT(*)::int FROM reviews rv WHERE rv.restaurant_id = r.id) AS review_count,
                  r.updated_at::text AS updated_at
           FROM restaurants r
           WHERE r.slug = $1 AND r.is_active = TRUE
           LIMIT 1`
        : `SELECT r.id, r.slug, r.is_open, r.opening_time, r.closing_time, r.last_order_time, r.enforce_schedule, r.busy_mode, r.busy_extra_mins, r.delivery_enabled, r.pickup_enabled,
                  COALESCE((SELECT ROUND(AVG(rv.rating)::numeric, 1) FROM reviews rv WHERE rv.restaurant_id = r.id), 0.0)::text AS rating,
                  (SELECT COUNT(*)::int FROM reviews rv WHERE rv.restaurant_id = r.id) AS review_count,
                  r.updated_at::text AS updated_at
           FROM restaurants r
           WHERE r.is_active = TRUE`,
      hasSlug ? [safeSlug] : []
    )
      .then((result) => {
        const rows: RestaurantStatusSnapshot[] = result.rows.map((row) => {
          const openingTime = normalizeTimeHHMM(row.opening_time, DEFAULT_OPENING_TIME);
          const closingTime = normalizeTimeHHMM(row.closing_time, DEFAULT_CLOSING_TIME);
          const lastOrderTime = row.last_order_time ? normalizeTimeHHMM(row.last_order_time, "") || null : null;
          const manualIsOpen = row.is_open ?? true;
          const enforceSchedule = Boolean(row.enforce_schedule);
          return {
            id: row.id,
            slug: row.slug,
            manualIsOpen,
            openingTime,
            closingTime,
            lastOrderTime,
            enforceSchedule,
    autoDiscountPercent: Number(row.auto_discount_percent ?? 0),
    autoDiscountMinPkr: Number(row.auto_discount_min_pkr ?? 0),
    dineInDealActive: Boolean(row.dine_in_deal_active),
    dineInDealTitle: row.dine_in_deal_title ?? null,
    dineInDealExpiresAt: row.dine_in_deal_expires_at ?? null,
            busyMode: Boolean(row.busy_mode),
            busyExtraMins: row.busy_extra_mins ?? 15,
            deliveryEnabled: row.delivery_enabled ?? true,
            pickupEnabled: row.pickup_enabled ?? true,
            rating: Number(row.rating ?? 0),
            reviewCount: row.review_count ?? 0,
            isOpen: computeEffectiveIsOpen({
              manualIsOpen,
              openingTime,
              closingTime,
              lastOrderTime,
              enforceSchedule,
            }),
            updatedAt: row.updated_at,
          };
        });

        const t = Date.now();
        if (cacheMap.size >= MAX_SLUG_CACHE_ENTRIES) {
          cacheMap.clear();
        }
        cacheMap.set(cacheKey, {
          data: rows,
          freshUntil: t + STATUS_FRESH_TTL_MS,
          staleUntil: t + STATUS_STALE_TTL_MS,
        });
        return rows;
      })
      .finally(() => {
        inFlightMap.delete(cacheKey);
      });

    inFlightMap.set(cacheKey, promise);
    return promise;
  };

  if (cached && now < cached.staleUntil) {
    void refresh().catch(() => {});
    return cached.data.map(withFreshScheduleStatus);
  }

  return refresh();
}

async function getRestaurantBySlugWithTtl(
  slug: string,
  freshTtlMs: number
): Promise<RestaurantDetail | null> {
  const key = slug.trim().toLowerCase();
  if (!key) return null;
  if (!globalCache.zeelemaRestaurantDetailCache) {
    globalCache.zeelemaRestaurantDetailCache = new Map();
  }
  if (!globalCache.zeelemaRestaurantDetailInFlight) {
    globalCache.zeelemaRestaurantDetailInFlight = new Map();
  }
  const map = globalCache.zeelemaRestaurantDetailCache;
  const inFlightMap = globalCache.zeelemaRestaurantDetailInFlight;
  const now = Date.now();
  const cached = map.get(key);

  if (cached && now < cached.freshUntil && now < cached.freshUntil - (FRESH_TTL_MS - freshTtlMs)) {
    return cached.data ? withFreshScheduleStatus(cached.data) : null;
  }

  const refresh = () => {
    const existing = inFlightMap.get(key);
    if (existing) return existing;

    const promise = getRestaurantBySlugLive(key)
      .then((data) => {
        if (data) {
          if (map.size >= MAX_SLUG_CACHE_ENTRIES) {
            map.clear();
          }
          const t = Date.now();
          map.set(key, {
            data,
            freshUntil: t + FRESH_TTL_MS,
            staleUntil: t + STALE_TTL_MS,
          });
        } else {
          map.delete(key);
        }
        return data;
      })
      .finally(() => {
        inFlightMap.delete(key);
      });

    inFlightMap.set(key, promise);
    return promise;
  };

  if (cached && now < cached.staleUntil) {
    void refresh().catch(() => {});
    return cached.data ? withFreshScheduleStatus(cached.data) : null;
  }

  return refresh();
}

export async function getRestaurantMenuSnapshotCached(
  slug: string
): Promise<RestaurantDetail | null> {
  return getRestaurantBySlugWithTtl(slug, MENU_POLL_FRESH_TTL_MS);
}

export async function getRestaurantBySlug(
  slug: string
): Promise<RestaurantDetail | null> {
  await connection();
  return getRestaurantBySlugWithTtl(slug, FRESH_TTL_MS);
}
