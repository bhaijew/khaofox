import { NextResponse } from "next/server";
import { getRestaurantsStatusSnapshot } from "@/lib/restaurants";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug") ?? undefined;

  try {
    const restaurants = await getRestaurantsStatusSnapshot(slug);
    return NextResponse.json(
      { restaurants, serverTime: new Date().toISOString() },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3, stale-while-revalidate=10",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load restaurant status." },
      { status: 500 }
    );
  }
}
