import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { getPartnerSession } from "@/lib/auth";

async function ProductsContent() {
  const session = await getPartnerSession();
  if (!session) {
    redirect("/partner/login");
  }
  return <PartnerDashboard session={session} initialTab="products" />;
}

export default function PartnerProductsPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <ProductsContent />
    </Suspense>
  );
}
