"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Mail, Plug } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Key, PageHeader } from "@/components/desk/page-header";
import { useLanguage } from "@/components/language-provider";
import { IntegrationsPageSkeleton } from "@/components/merchant-skeletons";
import { Button } from "@/components/ui/button";
import { formatDateString } from "@/lib/numerals";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/*
 * The company's CRM: Zoho for now. Connecting it from here needs the Zoho
 * functions on this site's Supabase project (docs/zoho-crm-connection.md).
 * Until they are there, Reload connects a company with its owner, and this
 * page says so. The self-service version is in reload-sa/reload.
 */

type CrmConnection = { external_org_name: string | null; status: "CONNECTED" | "EXPIRED" | "REVOKED" | "ERROR"; connected_at: string | null };

export function IntegrationsPage() {
  const { workspace } = useAuth();
  const { t, locale } = useLanguage();
  const storeId = workspace?.storeId;
  const [zoho, setZoho] = useState<CrmConnection | null>(null);
  const [state, setState] = useState<"loading" | "read" | "failed">("loading");

  const load = useCallback(async () => {
    if (!supabase || !storeId) return setState("read");
    setState("loading");
    const { data, error } = await supabase.from("crm_connections").select("external_org_name, status, connected_at").eq("store_id", storeId).eq("provider", "zoho").maybeSingle();
    setZoho(data as CrmConnection | null);
    setState(error ? "failed" : "read");
  }, [storeId]);

  useEffect(() => { void load(); }, [load]);

  if (state === "loading") return <IntegrationsPageSkeleton />;

  const connected = zoho?.status === "CONNECTED";
  const ended = Boolean(zoho && !connected && zoho.status !== "REVOKED");
  const since = connected && zoho?.connected_at ? formatDateString(zoho.connected_at, { year: "numeric", month: "short", day: "numeric" }, locale) : "";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-6">
      <PageHeader icon={Plug} title={t("CRM connection", "ربط الـCRM")} helpId="integrations"
        help={t("Reload works on top of your CRM. Your records stay in Zoho, and nothing is saved there before the sales rep confirms it.", "تعمل ريلود فوق نظام الـCRM لديك. تبقى سجلاتك في Zoho، ولا يُحفظ فيه شيء قبل تأكيد موظف المبيعات.")}>
        <Key>{t("Your company's Zoho account is connected once.", "يُربط حساب شركتك في Zoho مرة واحدة.")}</Key> {t("Your team then works from their phones.", "بعدها يعمل فريقك من الجوال.")}
      </PageHeader>
      <section className="admin-card flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:p-6">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#e8e7ff] text-[#5b4bdb] dark:bg-[#5b4bdb]/20"><Building2 className="size-6" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display font-semibold">Zoho CRM</h2>
            <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
              connected ? "border-transparent bg-eligible-muted text-eligible" : ended || state === "failed" ? "border-transparent bg-review-muted text-review" : "border-border bg-muted/60 text-muted-foreground")}>
              <span className={cn("size-1.5 rounded-full", connected ? "bg-eligible" : ended || state === "failed" ? "bg-review" : "bg-muted-foreground/50")} />
              {state === "failed" ? t("Could not be checked", "تعذّر التحقق") : connected ? t("Connected", "متصل") : ended ? t("Needs attention", "يحتاج انتباهًا") : t("Not connected", "غير متصل")}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {state === "failed"
              ? t("Reload the page to see the connection.", "أعد تحميل الصفحة لترى حالة الربط.")
              : connected
                ? zoho?.external_org_name || t("Your company's Zoho account", "حساب شركتك في Zoho")
                : t("We connect it with you.", "نربطه معك.")}
          </p>
          {since && <p className="mt-1 text-xs text-muted-foreground">{t(`Connected ${since}`, `تم الربط ${since}`)}</p>}
        </div>
        {!connected && state !== "failed" && (
          <Button asChild className="shrink-0 rounded-xl">
            <a href={`mailto:info@reload.sa?subject=${encodeURIComponent(t("Connect our Zoho CRM", "ربط Zoho CRM لشركتنا"))}`}><Mail className="size-4" />{t("Write to us", "راسلنا")}</a>
          </Button>
        )}
      </section>
    </div>
  );
}
