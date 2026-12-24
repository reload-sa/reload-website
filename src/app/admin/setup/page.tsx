import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPasswordSetup } from "@/components/admin-password-setup";
import { isOpen } from "@/lib/areas";

// The host's settings say whether the desk is open, when the app runs (src/lib/areas.ts).
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Reload · Set team password", robots: { index: false, follow: false } };

export default function AdminSetupPage() {
  if (!isOpen("team")) notFound();
  return <AdminPasswordSetup />;
}
