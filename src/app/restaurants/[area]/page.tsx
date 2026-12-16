import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { getRestaurantBySlug } from "@/lib/restaurants";

async function SingleSegmentRedirect({
  params,
}: {
  params: Promise<{ area: string }>;
}) {
  const { area } = await params;
  const restaurant = await getRestaurantBySlug(area);

  if (restaurant) {
    redirect(`/restaurants/${restaurant.areaSlug}/${restaurant.slug}`);
    return null;
  }

  notFound();
}

export default function RestaurantAreaOrLegacyPage({
  params,
}: {
  params: Promise<{ area: string }>;
}) {
  return (
    <Suspense fallback={<CircleLoader />}>
      <SingleSegmentRedirect params={params} />
    </Suspense>
  );
}
