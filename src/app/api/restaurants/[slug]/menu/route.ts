import { NextResponse } from "next/server";
import { getRestaurantBySlugLive } from "@/lib/restaurants";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const restaurant = await getRestaurantBySlugLive(slug);

  if (!restaurant) {
    return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
  }

  return NextResponse.json(
    {
      menuItems: restaurant.menuItems,
      rating: restaurant.rating,
      offerText: restaurant.offerText,
      deliveryTimeMins: restaurant.deliveryTimeMins,
      deliveryFeePkr: restaurant.deliveryFeePkr,
      minOrderPkr: restaurant.minOrderPkr,
      isOpen: restaurant.isOpen,
      manualIsOpen: restaurant.manualIsOpen,
      openingTime: restaurant.openingTime,
      closingTime: restaurant.closingTime,
      enforceSchedule: restaurant.enforceSchedule,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
