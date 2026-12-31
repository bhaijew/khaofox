export const PRESET_CANCEL_REASONS = [
  "Item currently out of stock",
  "Kitchen is too busy right now",
  "Rider not available at the moment",
  "Delivery address is outside our range",
  "Unable to confirm order by phone",
  "Customer requested cancellation",
] as const;

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getEffectiveDeliveryTimeMins(
  deliveryTimeMins: number,
  busyMode: boolean,
  busyExtraMins: number
): number {
  const base = Number.isFinite(deliveryTimeMins) && deliveryTimeMins > 0 ? deliveryTimeMins : 30;
  const extra = busyMode && Number.isFinite(busyExtraMins) && busyExtraMins > 0 ? busyExtraMins : 0;
  return base + extra;
}

export interface DeliveryPricingInput {
  orderType: "delivery" | "pickup";
  subtotalPkr: number;
  deliveryFeePkr: number;
  freeDeliveryMinPkr: number;
  distancePricingEnabled: boolean;
  baseDeliveryKm: number;
  perKmFeePkr: number;
  maxDeliveryKm: number;
  packagingFeePkr: number;
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  customerLat?: number | null;
  customerLng?: number | null;
}

export interface DeliveryPricingResult {
  distanceKm: number | null;
  locationRequired: boolean;
  outOfRange: boolean;
  baseFeePkr: number;
  distanceExtraPkr: number;
  rawDeliveryFeePkr: number;
  freeDeliveryUnlocked: boolean;
  amountToFreeDeliveryPkr: number;
  freeDeliveryProgressPct: number;
  finalDeliveryFeePkr: number;
  packagingFeePkr: number;
}

export function calculateDeliveryPricing(
  input: DeliveryPricingInput
): DeliveryPricingResult {
  const subtotal = Math.max(0, Math.round(input.subtotalPkr || 0));
  const baseFee = Math.max(0, Math.round(input.deliveryFeePkr || 0));
  const freeMin = Math.max(0, Math.round(input.freeDeliveryMinPkr || 0));
  const baseKm = Math.max(0, Number(input.baseDeliveryKm || 0));
  const perKm = Math.max(0, Math.round(input.perKmFeePkr || 0));
  const maxKm = Math.max(0, Number(input.maxDeliveryKm || 0));
  const packagingFee = Math.max(0, Math.round(input.packagingFeePkr || 0));

  const hasRestaurantCoords =
    typeof input.restaurantLat === "number" &&
    typeof input.restaurantLng === "number" &&
    Number.isFinite(input.restaurantLat) &&
    Number.isFinite(input.restaurantLng);
  const hasCustomerCoords =
    typeof input.customerLat === "number" &&
    typeof input.customerLng === "number" &&
    Number.isFinite(input.customerLat) &&
    Number.isFinite(input.customerLng);

  let distanceKm: number | null = null;
  if (hasRestaurantCoords && hasCustomerCoords) {
    distanceKm = Number(
      haversineKm(
        input.restaurantLat!,
        input.restaurantLng!,
        input.customerLat!,
        input.customerLng!
      ).toFixed(1)
    );
  }

  const effectiveMaxKm = maxKm > 0 ? maxKm : 25;

  const locationRequired =
    input.orderType === "delivery" &&
    maxKm > 0 &&
    hasRestaurantCoords &&
    !hasCustomerCoords;

  const outOfRange =
    input.orderType === "delivery" &&
    hasRestaurantCoords &&
    distanceKm !== null &&
    distanceKm > effectiveMaxKm;

  let distanceExtraPkr = 0;
  if (
    input.orderType === "delivery" &&
    input.distancePricingEnabled &&
    perKm > 0 &&
    distanceKm !== null &&
    distanceKm > baseKm
  ) {
    const extraKm = Math.ceil(distanceKm - baseKm);
    distanceExtraPkr = extraKm * perKm;
  }

  const rawDeliveryFeePkr =
    input.orderType === "delivery" ? baseFee + distanceExtraPkr : 0;

  const freeDeliveryUnlocked =
    input.orderType === "delivery" && freeMin > 0 && subtotal >= freeMin;

  const amountToFreeDeliveryPkr =
    freeMin > 0 ? Math.max(0, freeMin - subtotal) : 0;

  const freeDeliveryProgressPct =
    freeMin > 0 ? Math.min(100, Math.round((subtotal / freeMin) * 100)) : 0;

  const finalDeliveryFeePkr =
    input.orderType === "pickup"
      ? 0
      : freeDeliveryUnlocked
      ? 0
      : rawDeliveryFeePkr;

  return {
    distanceKm,
    locationRequired,
    outOfRange,
    baseFeePkr: input.orderType === "delivery" ? baseFee : 0,
    distanceExtraPkr,
    rawDeliveryFeePkr,
    freeDeliveryUnlocked,
    amountToFreeDeliveryPkr,
    freeDeliveryProgressPct,
    finalDeliveryFeePkr,
    packagingFeePkr: packagingFee,
  };
}
