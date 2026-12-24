"use client";

import { useEffect, useState } from "react";
import { LayoutDashboard, ListChecks, MessageSquareText, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { HeaderChip, Key, PageHeader } from "@/components/desk/page-header";
import { useLanguage } from "@/components/language-provider";
import { OverviewPageSkeleton } from "@/components/merchant-skeletons";
import { SetupChecklist, type SetupStep } from "@/components/setup-checklist";
import { supabase } from "@/lib/supabase";

/*
 * The workspace's home page: what is left before the company's team can use
 * Reload, and how the product works in three lines.
 */

type Crm = { status: string; external_org_name: string | null };

export function OverviewPage() {
  const { t, isArabic } = useLanguage();
  const { user, workspace } = useAuth();
  const storeId = workspace?.storeId;
  // undefined: not read yet. "failed" is said as it is, never shown as "not connected".
  const [crm, setCrm] = useState<Crm | null | "failed" | undefined>(undefined);

  useEffect(() => {
    if (!supabase || !storeId) return setCrm(null);
    let active = true;
    setCrm(undefined);
    void supabase
      .from("crm_connections")
      .select("status, external_org_name")
      .eq("store_id", storeId)
      .eq("provider", "zoho")
      .maybeSingle()
      .then(({ data, error }: { data: unknown; error: unknown }) => {
        if (active) setCrm(error ? "failed" : (data as Crm | null));
      });
    return () => { active = false; };
  }, [storeId]);

  if (crm === undefined) return <OverviewPageSkeleton />;

  const company = workspace?.storeName ?? "";
  const connection = crm === "failed" ? null : crm;
  const connected = connection?.status === "CONNECTED";
  const ended = Boolean(connection && !connected && connection.status !== "REVOKED");

  /** The company's name and its CRM are the owner's and the admins' to set; others see only what is theirs to do. */
  const manages = workspace?.role !== "member";
  const setup: SetupStep[] = [
    {
      id: "company", done: Boolean(company), minutes: 1,
      title: t("Name your company", "اكتب اسم شركتك"),
      status: company || t("The name your team sees", "الاسم الذي يراه فريقك"),
      body: t("It appears at the top of the workspace. You can change it at any time.", "يظهر أعلى مساحة العمل، ويمكنك تغييره في أي وقت."),
      cta: t("Open settings", "افتح الإعدادات"), href: "/app/settings",
    },
    {
      id: "crm", done: connected,
      title: t("Connect Zoho CRM", "اربط Zoho CRM"),
      status: crm === "failed"
        ? t("The connection could not be checked. Reload the page.", "تعذّر التحقق من الربط. أعد تحميل الصفحة.")
        : connected
          ? connection?.external_org_name || t("Connected", "متصل")
          : ended
            ? t("The connection has ended. We connect it with you again.", "انتهى الربط. نربطه معك من جديد.")
            : t("We connect it with you", "نربطه معك"),
      body: t("Your records stay in Zoho, and Zoho stays the source of truth.", "تبقى سجلاتك في Zoho، ويبقى هو المرجع."),
      cta: connected ? t("View connection", "عرض الربط") : t("How to connect", "طريقة الربط"), href: "/app/integrations",
    },
  ];
  const steps = manages ? setup : [];
  const doneCount = steps.filter((step) => step.done).length;
  const ready = doneCount === steps.length;

  const meta = user?.user_metadata as { full_name?: string; name?: string } | undefined;
  const firstName = (meta?.full_name ?? meta?.name ?? "").trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t("Good morning", "صباح الخير") : hour < 18 ? t("Good afternoon", "مساء الخير") : t("Good evening", "مساء الخير");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-4">
      <PageHeader icon={LayoutDashboard} helpId="overview"
        eyebrow={<>{greeting}{firstName && `${isArabic ? "،" : ","} ${firstName}`}</>}
        title={!manages ? t("Your company's workspace", "مساحة عمل شركتك") : ready ? t("Your company is ready", "شركتك جاهزة") : t("Let's get your team ready", "لنجهّز فريقك")}
        meta={manages && <HeaderChip tone={ready ? "ok" : "attention"}>{ready ? t("Ready", "جاهزة") : t(`Setup ${doneCount} of ${steps.length}`, `الإعداد ${doneCount} من ${steps.length}`)}</HeaderChip>}
        help={t("This is your home page. It lists what is left before your team can use Reload.", "هذه صفحتك الرئيسية. تعرض ما بقي قبل أن يستخدم فريقك ريلود.")}>
        {!manages
          ? t("Your company's admin connects the CRM and sets up the team.", "المسؤول في شركتك يربط الـCRM ويجهّز الفريق.")
          : ready
            ? <><Key>{t("We set up your team's accounts with you.", "نجهّز حسابات فريقك معك.")}</Key> {t("Write to", "راسلنا على")} <a href="mailto:info@reload.sa" dir="ltr" className="underline underline-offset-4">info@reload.sa</a></>
            : <><Key>{t("Two steps before your team starts.", "خطوتان قبل أن يبدأ فريقك.")}</Key> {t("Write to", "راسلنا على")} <a href="mailto:info@reload.sa" dir="ltr" className="underline underline-offset-4">info@reload.sa</a>{t(": we connect Zoho and set up your team's app together with you.", " لنربط Zoho ونجهّز تطبيق فريقك معك.")}</>}
      </PageHeader>

      {manages && <SetupChecklist steps={steps} />}

      <section aria-label={t("How Reload works", "كيف تعمل ريلود")} className="desk-stagger grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
        {[
          { icon: MessageSquareText, title: t("One sentence after the meeting", "جملة بعد الاجتماع"), text: t("By voice or text, from the sales rep's phone.", "صوتًا أو كتابة، من جوال موظف المبيعات.") },
          { icon: ListChecks, title: t("A look before saving", "مراجعة قبل الحفظ"), text: t("Reload fills in the deal's fields, and the sales rep checks them.", "تعبّئ ريلود حقول الصفقة، والموظف يراجعها.") },
          { icon: ShieldCheck, title: t("Confirmed, then saved", "تأكيد ثم حفظ"), text: t("Nothing reaches Zoho before the sales rep confirms.", "لا يصل شيء إلى Zoho قبل تأكيد الموظف.") },
        ].map(({ icon: Icon, title, text }, index) => (
          <div key={title} className="admin-card flex gap-3.5 rounded-2xl border border-border bg-card p-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><Icon className="size-4" /></span>
            <div className="min-w-0">
              <p className="flex gap-1.5 text-sm font-semibold"><span className="text-muted-foreground tabular-nums">{index + 1}</span>{title}</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{text}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
