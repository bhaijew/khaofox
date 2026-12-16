import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

async function CategoriesContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} initialTab="categories" />;
}

export default function PartnerCategoriesPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <CategoriesContent />
    </Suspense>
  );
}
