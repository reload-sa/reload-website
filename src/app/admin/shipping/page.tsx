import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-access";
import { ShippingSandbox } from "@/components/admin/shipping/sandbox";

// The host's settings say whether the desk is open, when the app runs (src/lib/areas.ts).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reload · Shipping sandbox",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const access = await getAdminAccess();
  if (!access || access.role !== "owner") redirect("/admin");
  return <ShippingSandbox />;
}
