"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthDialog } from "@/components/auth-dialog";
import { useAuth } from "@/components/auth-provider";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { ownPath } from "@/lib/own-path";
import { supabase } from "@/lib/supabase";

/**
 * The platform's sign-in, for companies that Reload's team has set up. The
 * marketing website keeps it closed (src/lib/areas.ts).
 */
export function AuthPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { t } = useLanguage();
  const [open, setOpen] = useState(true);
  const asked = useSearchParams();
  const target = ownPath(asked.get("returnUrl")) ?? "/app";
  const [badLink, setBadLink] = useState(asked.get("error") === "link");

  // For some links the sign-in service writes its refusal after the "#", which
  // no server gets to see: it is still in the address when they arrive here.
  useEffect(() => {
    if (!new URLSearchParams(window.location.hash.slice(1)).has("error")) return;
    setBadLink(true);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  // Asked, not assumed: a session that was ended on another device is still
  // known to this page, and going on with it would only lead back here. Without
  // it the dialog opens. A failed connection says nothing about the session.
  useEffect(() => {
    if (!user || !supabase) return;
    const { auth } = supabase;
    let active = true;
    void auth.getUser().then(({ data, error }: { data: { user: unknown }; error: { name: string; status?: number } | null }) => {
      if (!active) return;
      if (data.user) router.replace(target);
      else if (error?.name === "AuthSessionMissingError" || error?.status === 401 || error?.status === 403) void auth.signOut({ scope: "local" });
    });
    return () => { active = false; };
  }, [router, target, user]);

  return (
    <section className="grid min-h-[70svh] place-items-center px-5 py-16 text-center">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          {t("Your Reload workspace", "مساحة عملك في ريلود")}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {t(
            "For companies whose access Reload's team has set up.",
            "للشركات التي جهّز فريق ريلود دخولها.",
          )}
        </p>
        <Button
          className="nav-cta mt-6 h-11 rounded-full px-6"
          onClick={() => setOpen(true)}
        >
          {t("Sign in", "تسجيل الدخول")}
        </Button>
      </div>
      {/* Not before the session is read: someone already signed in is only passing through. */}
      <AuthDialog open={open && !loading && !user} onOpenChange={setOpen} redirectTo={target}
        notice={badLink
          ? t("That sign-in link has expired, has already been used, or was opened in another browser. Ask for a new one here and open it in this same browser.", "رابط الدخول انتهت صلاحيته، أو استُخدم من قبل، أو فُتح في متصفح آخر. اطلب رابطًا جديدًا من هنا وافتحه في هذا المتصفح نفسه.")
          : undefined} />
    </section>
  );
}
