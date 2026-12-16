import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

async function HistoryContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} initialTab="history" />;
}

export default function PartnerOrderHistoryPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <HistoryContent />
    </Suspense>
  );
}
