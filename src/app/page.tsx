import { Suspense } from "react";
import { CircleLoader } from "@/components/CircleLoader";
import { ZeelemaHome } from "@/components/ZeelemaHome";
import { getActiveHomeBanners, getPublicRestaurants } from "@/lib/restaurants";

async function HomeContent() {
  const [{ restaurants, areas, dishes }, banners] = await Promise.all([
    getPublicRestaurants(),
    getActiveHomeBanners(),
  ]);

  return (
    <ZeelemaHome
      initialRestaurants={restaurants}
      areas={areas}
      initialBanners={banners}
      initialDishes={dishes}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <HomeContent />
    </Suspense>
  );
}
