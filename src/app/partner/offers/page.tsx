import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerOffersSimple } from "@/components/PartnerOffersSimple";
import { getPartnerSession } from "@/lib/auth";
import { loadPartnerBootstrapData } from "@/lib/partner-bootstrap";

async function OffersContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  const initialData = await loadPartnerBootstrapData(session.restaurantId);
  const p = initialData?.profile;

  return (
    <PartnerOffersSimple
      restaurantName={p?.name ?? session.restaurantName}
      initialDiscountPercent={p?.autoDiscountPercent ?? 0}
      initialDiscountMinPkr={p?.autoDiscountMinPkr ?? 1000}
      initialDealEnabled={Boolean(p?.dineInDealEnabled)}
      initialDealTitle={
        p?.dineInDealTitle ?? "Dine-In Only: All Large Pizzas Rs. 1,000"
      }
      initialDealExpiresAt={p?.dineInDealExpiresAt ?? null}
    />
  );
}

export default function PartnerOffersPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <OffersContent />
    </Suspense>
  );
}
