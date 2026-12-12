"use client";

import { useCallback, useEffect, useState } from "react";
import { Bug, CheckCircle2, MessageSquareText, MessageSquareWarning, RefreshCw } from "lucide-react";
import { Key, PageHeader } from "@/components/desk/page-header";
import { EmptyState, FilterChip } from "@/components/desk/primitives";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { supabase } from "@/lib/supabase";
import { formatDateTimeString } from "@/lib/numerals";
import { cn } from "@/lib/utils";

type Report = { id: string; report_type: "BUG" | "FEEDBACK"; status: "NEW" | "REVIEWING" | "PLANNED" | "RESOLVED" | "CLOSED"; message: string; source_channel: "WHATSAPP" | "WEB"; context: Record<string, unknown>; created_at: string };

const statusTone: Record<Report["status"], string> = {
  NEW: "border-transparent bg-review-muted text-review",
  REVIEWING: "border-transparent bg-brand-accent-soft text-brand-accent",
  PLANNED: "border-transparent bg-brand-accent-soft text-brand-accent",
  RESOLVED: "border-transparent bg-eligible-muted text-eligible",
  CLOSED: "border-border bg-muted/60 text-muted-foreground",
};

export function ReportsPage() {
  const { workspace } = useAuth();
  const { t, locale } = useLanguage();
  const [reports, setReports] = useState<Report[]>([]);
  const [filter, setFilter] = useState<"ALL" | "BUG" | "FEEDBACK">("ALL");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase || !workspace) return setLoading(false);
    const { data, error } = await supabase.from("product_reports").select("id,report_type,status,message,source_channel,context,created_at").eq("store_id", workspace.storeId).order("created_at", { ascending: false });
    if (error) toast.error(t("Could not load reports.", "تعذّر تحميل البلاغات."));
    setReports((data ?? []) as Report[]);
    setLoading(false);
  }, [workspace, t]);

  useEffect(() => { void load(); }, [load]);

  const setStatus = async (id: string, status: Report["status"]) => {
    if (!supabase) return;
    setUpdating(id);
    const { error } = await supabase.functions.invoke("product-report-update", { body: { reportId: id, status } });
    if (error) toast.error(t("Could not update this report.", "تعذّر تحديث البلاغ."));
    else setReports((current) => current.map((report) => report.id === id ? { ...report, status } : report));
    setUpdating(null);
  };

  const visible = filter === "ALL" ? reports : reports.filter((report) => report.report_type === filter);
  const counts = {
    ALL: reports.length,
    BUG: reports.filter((r) => r.report_type === "BUG").length,
    FEEDBACK: reports.filter((r) => r.report_type === "FEEDBACK").length,
  };
  const statusLabel = (s: Report["status"]) => ({
    NEW: t("New", "جديد"),
    REVIEWING: t("Reviewing", "قيد المراجعة"),
    PLANNED: t("Planned", "مخطط"),
    RESOLVED: t("Resolved", "تم الحل"),
    CLOSED: t("Closed", "مغلق"),
  })[s];

  /* Replaced Button filter bar, Spinner loader, dashed Card empty state, and per-item Card/Badge list with campaigns-style FilterChip row, shaped skeletons, shared EmptyState, and admin-card divided rows
  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-7 animate-fade-in">
    ...
  </div>;
  */
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-4">
      <PageHeader
        icon={MessageSquareWarning}
        title={t("Feedback", "الملاحظات")}
        helpId="reports"
        help={t("Customers can flag issues or send feedback directly from WhatsApp. Track each report here and mark it resolved once handled.", "يمكن للعملاء الإبلاغ عن المشكلات أو إرسال الملاحظات مباشرة من واتساب. تابع كل بلاغ هنا وحدده كمحلول عند معالجته.")}
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="size-4" />
            {t("Refresh", "تحديث")}
          </Button>
        }
      >
        {t("Problems and suggestions reported from WhatsApp.", "المشكلات والاقتراحات المبلَّغ عنها من واتساب.")}{" "}
        <Key>{t("Each one keeps the step it happened at.", "كل بلاغ يحتفظ بالخطوة التي حدث عندها.")}</Key>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Filter reports", "تصفية البلاغات")}>
        {([
          ["ALL", t("All", "الكل")],
          ["BUG", t("Problems", "المشكلات")],
          ["FEEDBACK", t("Feedback", "الملاحظات")],
        ] as const).map(([value, label]) => (
          <FilterChip key={value} active={filter === value} onClick={() => setFilter(value)} count={counts[value]}>
            {label}
          </FilterChip>
        ))}
      </div>

      {loading ? (
        <div role="status" className="space-y-3" aria-label={t("Loading reports…", "جارٍ تحميل البلاغات…")}>
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
        </div>
      ) : visible.length === 0 ? (
        <div className="admin-card rounded-2xl border border-border bg-card pb-8">
          <EmptyState
            icon={MessageSquareText}
            title={reports.length === 0 ? t("Nothing here yet", "لا توجد بلاغات بعد") : t("No reports match", "لا توجد بلاغات مطابقة")}
            text={reports.length === 0
              ? t("WhatsApp reports will appear here as soon as they are submitted.", "ستظهر بلاغات واتساب هنا فور إرسالها.")
              : t("Try switching to another filter.", "جرّب تصفية مختلفة.")}
          />
          <div className="flex justify-center">
            {reports.length > 0 ? (
              <Button variant="outline" size="sm" onClick={() => setFilter("ALL")}>
                {t("Show all", "عرض الكل")}
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => void load()}>
                <RefreshCw className="size-4" />
                {t("Refresh", "تحديث")}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="admin-card overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden grid-cols-[minmax(0,1.8fr)_9rem_12rem] gap-4 border-b border-border px-5 py-2.5 text-xs font-medium text-muted-foreground md:grid">
            <span>{t("Report", "البلاغ")}</span>
            <span>{t("Status", "الحالة")}</span>
            <span className="sr-only">{t("Actions", "الإجراءات")}</span>
          </div>
          <ul className="divide-y divide-border">
            {visible.map((report) => {
              const Icon = report.report_type === "BUG" ? Bug : MessageSquareText;
              const isBug = report.report_type === "BUG";
              const isClosed = (["RESOLVED", "CLOSED"] as string[]).includes(report.status);
              return (
                <li
                  key={report.id}
                  className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1.8fr)_9rem_12rem] md:items-start md:gap-4"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", isBug ? "bg-destructive/10 text-destructive" : "bg-brand-accent-soft text-brand-accent")}>
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium", isBug ? "border-transparent bg-destructive/10 text-destructive" : "border-transparent bg-brand-accent-soft text-brand-accent")}>
                          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                          {isBug ? t("Problem", "مشكلة") : t("Feedback", "ملاحظة")}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {report.source_channel} · {formatDateTimeString(report.created_at, { dateStyle: "medium", timeStyle: "short" }, locale)}
                        </span>
                      </div>
                      <p dir="auto" className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">
                        {report.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start md:pt-1">
                    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium", statusTone[report.status])}>
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                      {statusLabel(report.status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    {report.status === "NEW" && (
                      <Button size="sm" variant="outline" onClick={() => void setStatus(report.id, "REVIEWING")} disabled={updating === report.id}>
                        {updating === report.id && <Spinner />}
                        {t("Start reviewing", "بدء المراجعة")}
                      </Button>
                    )}
                    {!isClosed && (
                      <Button size="sm" onClick={() => void setStatus(report.id, "RESOLVED")} disabled={updating === report.id}>
                        <CheckCircle2 className="size-4" />
                        {t("Mark resolved", "تم الحل")}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
