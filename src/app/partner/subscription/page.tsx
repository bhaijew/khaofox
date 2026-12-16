import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

async function SubscriptionContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} initialTab="subscription" />;
}

export default function PartnerSubscriptionPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <SubscriptionContent />
    </Suspense>
  );
}
