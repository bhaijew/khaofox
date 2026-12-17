import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleLoader } from "@/components/CircleLoader";
import { SuperAdminDashboard } from "@/components/SuperAdminDashboard";
import { getAdminSession } from "@/lib/admin-auth";

export const metadata: Metadata = {
  title: "Super Admin",
  robots: { index: false, follow: false },
};

async function AdminContent() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }
  return <SuperAdminDashboard session={session} />;
}

export default function SuperAdminPage() {
  return (
    <Suspense fallback={<CircleLoader />}>
      <AdminContent />
    </Suspense>
  );
}
