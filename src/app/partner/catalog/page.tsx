import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";
import { loadPartnerBootstrapData } from "@/lib/partner-bootstrap";

async function CatalogContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  const initialData = await loadPartnerBootstrapData(session.restaurantId);
  return (
    <PartnerDashboard
      session={session}
      initialTab="catalog"
      initialData={initialData}
    />
  );
}

export default function PartnerCatalogPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <CatalogContent />
    </Suspense>
  );
}
