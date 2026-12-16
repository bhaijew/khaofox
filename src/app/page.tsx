import { Suspense } from "react";
import { CircleLoader } from "@/components/CircleLoader";
import { ZeelemaHome } from "@/components/ZeelemaHome";
import { getPublicRestaurants } from "@/lib/restaurants";

async function HomeContent() {
  const { restaurants, areas } = await getPublicRestaurants();

  return <ZeelemaHome initialRestaurants={restaurants} areas={areas} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <HomeContent />
    </Suspense>
  );
}
