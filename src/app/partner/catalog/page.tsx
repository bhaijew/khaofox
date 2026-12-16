import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

async function CatalogContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} initialTab="catalog" />;
}

export default function PartnerCatalogPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <CatalogContent />
    </Suspense>
  );
}
