import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

async function CouponsContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} initialTab="coupons" />;
}

export default function PartnerCouponsPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <CouponsContent />
    </Suspense>
  );
}
