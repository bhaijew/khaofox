import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { RestaurantView } from "@/components/RestaurantView";
import { getRestaurantBySlug } from "@/lib/restaurants";

const AREA_ALIAS_MAP: Record<string, string> = {
  soh: "sohawa",
  gk: "gujar-khan",
  gujar: "gujar-khan",
};

async function AreaRestaurantContent({
  params,
}: {
  params: Promise<{ area: string; slug: string }>;
}) {
  const { area, slug } = await params;
  const restaurant = await getRestaurantBySlug(slug);

  if (!restaurant) {
    notFound();
  }

  const normalizedArea = area.trim().toLowerCase();
  const canonicalArea = AREA_ALIAS_MAP[normalizedArea] ?? normalizedArea;

  if (canonicalArea !== restaurant.areaSlug) {
    redirect(`/restaurants/${restaurant.areaSlug}/${restaurant.slug}`);
  }

  return <RestaurantView restaurant={restaurant} />;
}

export default function AreaRestaurantDetailPage({
  params,
}: {
  params: Promise<{ area: string; slug: string }>;
}) {
  return (
    <Suspense fallback={<CircleLoader />}>
      <AreaRestaurantContent params={params} />
    </Suspense>
  );
}
