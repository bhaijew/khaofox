import type { PartnerCategory } from "@/app/api/partner/categories/route";
import type { PartnerCoupon } from "@/app/api/partner/coupons/route";
import type { PartnerDeletionRequest } from "@/app/api/partner/delete-request/route";
import type { PartnerMenuItem } from "@/app/api/partner/menu/route";
import type { PartnerOrder } from "@/app/api/partner/orders/route";
import type { PromotionRequestItem } from "@/app/api/partner/promotions/route";
import type { SubscriptionRequestItem } from "@/app/api/partner/subscription/route";
import { query } from "@/lib/db";
import {
  normalizeAddonsConfig,
  normalizeVariantsConfig,
  type ProductAddonsConfig,
} from "@/lib/restaurants";
import {
  computeEffectiveIsOpen,
  DEFAULT_CLOSING_TIME,
  DEFAULT_OPENING_TIME,
  getCurrentShiftWindow,
  normalizeTimeHHMM,
  type ShiftWindow,
} from "@/lib/store-hours";

export interface PartnerBootstrapProfile {
  name: string;
  phone: string;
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
  isOpen: boolean;
  effectiveIsOpen: boolean;
  openingTime: string;
  closingTime: string;
  lastOrderTime: string | null;
  enforceSchedule: boolean;
  autoDiscountPercent: number;
  autoDiscountMinPkr: number;
  dineInDealEnabled: boolean;
  dineInDealTitle: string | null;
  dineInDealExpiresAt: string | null;
  offerText: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  fullAddress: string;
  latitude: number | null;
  longitude: number | null;
  areaName: string;
  areaSlug: string;
  onlinePaymentAllowed: boolean;
  onlinePaymentEnabled: boolean;
  easypaisaNumber: string;
  easypaisaTitle: string;
  jazzcashNumber: string;
  jazzcashTitle: string;
  taxAgreementAccepted: boolean;
  taxAgreementAcceptedAt: string | null;
  taxAgreementOwnerName: string | null;
  taxAgreementCnic: string | null;
  taxAgreementIp: string | null;
  taxAgreementVersion: string;
}

export interface PartnerBootstrapData {
  profile: PartnerBootstrapProfile | null;
  orders: PartnerOrder[];
  shiftInfo: ShiftWindow | null;
  totalHistoryCount: number;
  menu: PartnerMenuItem[];
  categories: PartnerCategory[];
  coupons: PartnerCoupon[];
  subscriptions: SubscriptionRequestItem[];
  promotions: PromotionRequestItem[];
  deletionRequest: PartnerDeletionRequest | null;
}

export async function loadPartnerBootstrapData(
  restaurantId: string
): Promise<PartnerBootstrapData> {
  // Step 1: Load restaurant profile (lightweight media URLs — zero raw base64 bloat!)
  const profileRes = await query<{
    id: string;
    slug: string;
    name: string;
    phone: string;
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
    is_open: boolean;
    opening_time: string | null;
    closing_time: string | null;
    last_order_time: string | null;
    enforce_schedule: boolean | null;
    auto_discount_percent: number | null;
    auto_discount_min_pkr: number | null;
    dine_in_deal_enabled: boolean | null;
    dine_in_deal_title: string | null;
    dine_in_deal_expires_at: string | null;
    offer_text: string | null;
    logo_url: string | null;
    banner_url: string | null;
    full_address: string | null;
    latitude: number | null;
    longitude: number | null;
    area_name: string;
    area_slug: string;
    online_payment_allowed: boolean | null;
    online_payment_enabled: boolean | null;
    easypaisa_number: string | null;
    easypaisa_title: string | null;
    jazzcash_number: string | null;
    jazzcash_title: string | null;
    tax_agreement_accepted: boolean | null;
    tax_agreement_accepted_at: string | null;
    tax_agreement_owner_name: string | null;
    tax_agreement_cnic: string | null;
    tax_agreement_ip: string | null;
    tax_agreement_version: string | null;
    updated_at: string;
  }>(
    `SELECT
      r.id,
      r.slug,
      r.name,
      r.phone,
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
      r.is_open,
      r.opening_time,
      r.closing_time,
      r.last_order_time,
      r.enforce_schedule,
      COALESCE(r.auto_discount_percent, 0) AS auto_discount_percent,
      COALESCE(r.auto_discount_min_pkr, 0) AS auto_discount_min_pkr,
      COALESCE(r.dine_in_deal_enabled, FALSE) AS dine_in_deal_enabled,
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
      r.full_address,
      r.latitude,
      r.longitude,
      a.name AS area_name,
      a.slug AS area_slug,
      COALESCE(r.online_payment_allowed, FALSE) AS online_payment_allowed,
      COALESCE(r.online_payment_enabled, FALSE) AS online_payment_enabled,
      r.easypaisa_number,
      r.easypaisa_title,
      r.jazzcash_number,
      r.jazzcash_title,
      COALESCE(r.tax_agreement_accepted, FALSE) AS tax_agreement_accepted,
      r.tax_agreement_accepted_at::text AS tax_agreement_accepted_at,
      r.tax_agreement_owner_name,
      r.tax_agreement_cnic,
      r.tax_agreement_ip,
      COALESCE(r.tax_agreement_version, 'v1.0') AS tax_agreement_version,
      r.updated_at::text AS updated_at
    FROM restaurants r
    INNER JOIN areas a ON a.id = r.area_id
    WHERE r.id = $1
    LIMIT 1`,
    [restaurantId]
  );

  const row = profileRes.rows[0];
  const openingTime = normalizeTimeHHMM(row?.opening_time, DEFAULT_OPENING_TIME);
  const closingTime = normalizeTimeHHMM(row?.closing_time, DEFAULT_CLOSING_TIME);
  const shiftInfo = getCurrentShiftWindow(openingTime, closingTime);

  const profile: PartnerBootstrapProfile | null = row
    ? (() => {
        const manualIsOpen = row.is_open ?? true;
        const enforceSchedule = Boolean(row.enforce_schedule);
        return {
          name: row.name,
          phone: row.phone,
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
          isOpen: manualIsOpen,
          effectiveIsOpen: computeEffectiveIsOpen({
            manualIsOpen,
            openingTime,
            closingTime,
            lastOrderTime: row.last_order_time ? normalizeTimeHHMM(row.last_order_time, "") || null : null,
            enforceSchedule,
          }),
          openingTime,
          closingTime,
          lastOrderTime: row.last_order_time ? normalizeTimeHHMM(row.last_order_time, "") || null : null,
          enforceSchedule,
          autoDiscountPercent: Number(row.auto_discount_percent ?? 0),
          autoDiscountMinPkr: Number(row.auto_discount_min_pkr ?? 0),
          dineInDealEnabled: Boolean(row.dine_in_deal_enabled),
          dineInDealTitle: row.dine_in_deal_title ?? null,
          dineInDealExpiresAt: row.dine_in_deal_expires_at ?? null,
          offerText: row.offer_text,
          logoUrl: row.logo_url,
          bannerUrl: row.banner_url,
          fullAddress: row.full_address ?? "",
          latitude: row.latitude ?? null,
          longitude: row.longitude ?? null,
          areaName: row.area_name,
          areaSlug: row.area_slug,
          onlinePaymentAllowed: Boolean(row.online_payment_allowed),
          onlinePaymentEnabled: Boolean(
            row.online_payment_allowed && row.online_payment_enabled
          ),
          easypaisaNumber: row.easypaisa_number ?? "",
          easypaisaTitle: row.easypaisa_title ?? "",
          jazzcashNumber: row.jazzcash_number ?? "",
          jazzcashTitle: row.jazzcash_title ?? "",
          taxAgreementAccepted: Boolean(row.tax_agreement_accepted),
          taxAgreementAcceptedAt: row.tax_agreement_accepted_at ?? null,
          taxAgreementOwnerName: row.tax_agreement_owner_name ?? null,
          taxAgreementCnic: row.tax_agreement_cnic ?? null,
          taxAgreementIp: row.tax_agreement_ip ?? null,
          taxAgreementVersion: row.tax_agreement_version ?? "v1.0",
        };
      })()
    : null;

  // Step 2: Fetch ALL partner datasets in parallel in one single server-side batch!
  const [
    ordersRes,
    historyCountRes,
    menuRes,
    categoriesRes,
    couponsRes,
    subsRes,
    promosRes,
    deleteReqRes,
  ] = await Promise.all([
    query<{
      id: string;
      order_code: string;
      customer_name: string;
      customer_phone: string;
      delivery_address: string;
      notes: string | null;
      delivery_fee_pkr: number;
      packaging_fee_pkr: number | null;
      distance_km: string | number | null;
      cancel_reason: string | null;
      scheduled_for: string | null;
      discount_pkr: number;
      promo_code: string | null;
      total_pkr: number;
      payment_method: string | null;
      payment_tid: string | null;
      payment_proof_url: string | null;
      status: string;
      is_saved: boolean;
      created_at: string;
      items: Array<{ itemName: string; quantity: number; unitPricePkr: number }>;
    }>(
      `SELECT
        o.id,
        o.order_code,
        o.customer_name,
        o.customer_phone,
        o.delivery_address,
        o.notes,
        o.delivery_fee_pkr,
        o.packaging_fee_pkr,
        o.distance_km,
        o.cancel_reason,
        o.scheduled_for::text AS scheduled_for,
        o.discount_pkr,
        o.promo_code,
        o.total_pkr,
        COALESCE(o.payment_method, 'cod') AS payment_method,
        o.payment_tid,
        CASE
          WHEN o.payment_proof_url IS NULL OR o.payment_proof_url = '' THEN NULL
          WHEN o.payment_proof_url LIKE 'data:%' THEN '/api/media/order-proof/' || o.id::text
          ELSE o.payment_proof_url
        END AS payment_proof_url,
        o.status,
        o.is_saved,
        o.created_at::text AS created_at,
        COALESCE(
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'itemName', oi.item_name,
              'quantity', oi.quantity,
              'unitPricePkr', oi.unit_price_pkr
            )
          ) FILTER (WHERE oi.id IS NOT NULL),
          '[]'
        ) AS items
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE o.restaurant_id = $1
        AND o.created_at >= $2::timestamptz
      GROUP BY o.id
      ORDER BY o.created_at DESC
      LIMIT 200`,
      [restaurantId, shiftInfo.shiftStartIso]
    ),
    query<{ total_all: number }>(
      `SELECT COUNT(*)::int AS total_all FROM orders WHERE restaurant_id = $1`,
      [restaurantId]
    ),
    query<{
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
    }>(
      `SELECT
        id,
        name,
        category,
        price_pkr,
        description,
        CASE
          WHEN image_url IS NULL OR image_url = '' THEN NULL
          WHEN image_url LIKE 'data:%' THEN '/api/media/menu/' || id::text
          ELSE image_url
        END AS image_url,
        is_deal,
        variants_config,
        addons_config,
        is_available
       FROM menu_items
       WHERE restaurant_id = $1
       ORDER BY is_deal DESC, category ASC, name ASC`,
      [restaurantId]
    ),
    query<{ id: string; name: string; created_at: string }>(
      `SELECT id, name, created_at::text AS created_at
       FROM restaurant_categories
       WHERE restaurant_id = $1
       ORDER BY name ASC`,
      [restaurantId]
    ),
    query<{
      id: string;
      code: string;
      discount_type: "flat" | "percent";
      discount_value: number;
      min_order_pkr: number;
      is_active: boolean;
      created_at: string;
    }>(
      `SELECT id, code, discount_type, discount_value, min_order_pkr, is_active, created_at::text AS created_at
       FROM promo_codes
       WHERE restaurant_id = $1
       ORDER BY created_at DESC`,
      [restaurantId]
    ),
    query<{
      id: string;
      amount_pkr: number;
      transaction_id: string;
      status: string;
      created_at: string;
    }>(
      `SELECT id, amount_pkr, transaction_id, status, created_at::text AS created_at
       FROM subscription_requests
       WHERE restaurant_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [restaurantId]
    ),
    query<{
      id: string;
      package_key: string;
      days: number;
      amount_pkr: number;
      transaction_id: string;
      status: string;
      created_at: string;
    }>(
      `SELECT id, package_key, days, amount_pkr, transaction_id, status, created_at::text AS created_at
       FROM promotion_requests
       WHERE restaurant_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [restaurantId]
    ),
    query<{
      id: string;
      reason: string | null;
      status: "pending" | "approved" | "rejected" | "cancelled";
      created_at: string;
      resolved_at: string | null;
    }>(
      `SELECT id, reason, status, created_at::text AS created_at, resolved_at::text AS resolved_at
       FROM deletion_requests
       WHERE restaurant_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [restaurantId]
    ),
  ]);

  const delRow = deleteReqRes.rows[0];

  return {
    profile,
    shiftInfo,
    totalHistoryCount: historyCountRes.rows[0]?.total_all ?? 0,
    orders: ordersRes.rows.map((r) => ({
      id: r.id,
      orderCode: r.order_code,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      deliveryAddress: r.delivery_address,
      notes: r.notes,
      deliveryFeePkr: r.delivery_fee_pkr ?? 0,
      packagingFeePkr: r.packaging_fee_pkr ?? 0,
      distanceKm:
        r.distance_km !== null && r.distance_km !== undefined
          ? Number(r.distance_km)
          : null,
      cancelReason: r.cancel_reason ?? null,
      scheduledFor: r.scheduled_for ?? null,
      discountPkr: r.discount_pkr ?? 0,
      promoCode: r.promo_code,
      totalPkr: r.total_pkr,
      paymentMethod:
        r.payment_method === "easypaisa" || r.payment_method === "jazzcash"
          ? r.payment_method
          : "cod",
      paymentTid: r.payment_tid ?? null,
      paymentProofUrl: r.payment_proof_url ?? null,
      status: r.status,
      isSaved: Boolean(r.is_saved),
      createdAt: r.created_at,
      items: r.items ?? [],
    })),
    menu: menuRes.rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      pricePkr: r.price_pkr,
      description: r.description,
      imageUrl: r.image_url,
      isDeal: Boolean(r.is_deal),
      variants: normalizeVariantsConfig(r.variants_config),
      addonsConfig: normalizeAddonsConfig(r.addons_config),
      isAvailable: r.is_available,
    })),
    categories: categoriesRes.rows.map((r) => ({
      id: r.id,
      name: r.name,
      createdAt: r.created_at,
    })),
    coupons: couponsRes.rows.map((r) => ({
      id: r.id,
      code: r.code,
      discountType: r.discount_type,
      discountValue: r.discount_value,
      minOrderPkr: r.min_order_pkr,
      isActive: r.is_active,
      createdAt: r.created_at,
    })),
    subscriptions: subsRes.rows.map((r) => ({
      id: r.id,
      amountPkr: r.amount_pkr,
      transactionId: r.transaction_id,
      status: r.status,
      createdAt: r.created_at,
    })),
    promotions: promosRes.rows.map((r) => ({
      id: r.id,
      packageKey: r.package_key,
      days: r.days,
      amountPkr: r.amount_pkr,
      transactionId: r.transaction_id,
      status: r.status,
      createdAt: r.created_at,
    })),
    deletionRequest: delRow
      ? {
          id: delRow.id,
          reason: delRow.reason,
          status: delRow.status,
          createdAt: delRow.created_at,
          resolvedAt: delRow.resolved_at,
        }
      : null,
  };
}
