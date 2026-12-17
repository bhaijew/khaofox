import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Partner Dashboard",
  robots: { index: false, follow: false },
};

async function PartnerContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} />;
}

export default function PartnerPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <PartnerContent />
    </Suspense>
  );
}
