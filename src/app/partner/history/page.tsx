import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";
import { loadPartnerBootstrapData } from "@/lib/partner-bootstrap";

async function HistoryContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  const initialData = await loadPartnerBootstrapData(session.restaurantId);
  return (
    <PartnerDashboard
      session={session}
      initialTab="history"
      initialData={initialData}
    />
  );
}

export default function PartnerOrderHistoryPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <HistoryContent />
    </Suspense>
  );
}
