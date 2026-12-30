import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminMfaSetup } from "@/components/admin-mfa-setup";
import { AdminNoAccess } from "@/components/admin/no-access";
import { ADMIN_REQUIRE_MFA } from "@/lib/admin-access";
import { isOpen } from "@/lib/areas";
import { createClient } from "@/lib/supabase/server";

// Reachable whenever the team area is open — even while ADMIN_REQUIRE_MFA is
// false — so every staff account can enroll and verify TOTP before enforcement.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reload · Two-step verification",
  robots: { index: false, follow: false },
};

export default async function AdminMfaPage() {
  if (!isOpen("team")) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");

  let { data: access } = await supabase
    .from("platform_admins")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!access) {
    const { data: claimed } = await supabase.rpc("claim_platform_invite");
    if (claimed) access = { role: claimed as string };
  }
  if (!access) return <AdminNoAccess email={user.email ?? ""} />;

  const [{ data: assurance }, { data: factors }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);

  const initialFactors = (factors?.totp ?? []).map((factor) => ({
    id: factor.id,
    friendlyName: factor.friendly_name ?? null,
    status: factor.status,
  }));

  return (
    <AdminMfaSetup
      email={user.email ?? ""}
      initialAal={(assurance?.currentLevel as "aal1" | "aal2" | null) ?? null}
      initialFactors={initialFactors}
      mfaRequired={ADMIN_REQUIRE_MFA}
      backHref="/admin"
    />
  );
}
