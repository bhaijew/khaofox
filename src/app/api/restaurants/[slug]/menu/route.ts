import { NextResponse } from "next/server";
import { getRestaurantMenuSnapshotCached } from "@/lib/restaurants";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const restaurant = await getRestaurantMenuSnapshotCached(slug);

  if (!restaurant) {
    return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
  }

  return NextResponse.json(
    {
      menuItems: restaurant.menuItems,
      rating: restaurant.rating,
      reviewCount: restaurant.reviewCount,
      offerText: restaurant.offerText,
      deliveryTimeMins: restaurant.deliveryTimeMins,
      deliveryFeePkr: restaurant.deliveryFeePkr,
      minOrderPkr: restaurant.minOrderPkr,
      freeDeliveryMinPkr: restaurant.freeDeliveryMinPkr,
      packagingFeePkr: restaurant.packagingFeePkr,
      deliveryEnabled: restaurant.deliveryEnabled,
      pickupEnabled: restaurant.pickupEnabled,
      busyMode: restaurant.busyMode,
      busyExtraMins: restaurant.busyExtraMins,
      isOpen: restaurant.isOpen,
      manualIsOpen: restaurant.manualIsOpen,
      openingTime: restaurant.openingTime,
      closingTime: restaurant.closingTime,
      enforceSchedule: restaurant.enforceSchedule,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=5, stale-while-revalidate=15",
      },
    }
  );
}
