import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

async function PromotionsContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} initialTab="promotions" />;
}

export default function PartnerPromotionsPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <PromotionsContent />
    </Suspense>
  );
}
