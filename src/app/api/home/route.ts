import { NextResponse } from "next/server";
import {
  getActiveHomeBanners,
  getPublicRestaurants,
} from "@/lib/restaurants";
import { getSiteSettings } from "@/lib/site-settings";

export async function GET() {
  try {
    const [publicData, banners, settings] = await Promise.all([
      getPublicRestaurants(),
      getActiveHomeBanners(),
      getSiteSettings(),
    ]);

    return NextResponse.json(
      {
        areas: publicData.areas,
        restaurants: publicData.restaurants,
        dishes: publicData.dishes,
        banners,
        settings,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load home data." },
      { status: 500 }
    );
  }
}
