import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

async function DealsContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} initialTab="deals" />;
}

export default function PartnerDealsPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <DealsContent />
    </Suspense>
  );
}
