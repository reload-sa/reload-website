import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminLogin } from "@/components/admin-login";
import { isOpen } from "@/lib/areas";

// The host's settings say whether the desk is open, when the app runs (src/lib/areas.ts).
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Reload · Team sign in", robots: { index: false, follow: false } };

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!isOpen("team")) notFound();
  return <AdminLogin badLink={(await searchParams).error === "link"} />;
}
