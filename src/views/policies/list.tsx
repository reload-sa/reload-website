"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { PolicyListSkeleton } from "@/components/merchant-skeletons";
import { useDelayedLoad } from "@/hooks/use-delayed-load";
import { ScrollReveal } from "@/components/scroll-reveal";
import { Key, PageHeader } from "@/components/desk/page-header";
import { EmptyState } from "@/components/desk/primitives";
import { formatDate, type PolicyDraft, type PolicyRule, type PolicyVersion } from "@/lib/domain";
import { Plus, FileText, CheckCircle2, Clock, ChevronDown, ArrowRight, ShieldCheck, History, GitBranch } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/language-provider";
import { useAuth } from "@/components/auth-provider";
import { supabase } from "@/lib/supabase";

export function PolicyListPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const { workspace } = useAuth();
  const [versions, setVersions] = useState<PolicyVersion[]>([]);
  const [drafts, setDrafts] = useState<PolicyDraft[]>([]);
  const [showDrafts, setShowDrafts] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const loaded = useDelayedLoad(300);
  const policy = versions[0];

  useEffect(() => {
    let active = true;
    if (!supabase || !workspace) return;
    void Promise.all([
      supabase.from("policy_versions").select("id, version_label, source_text, rules_snapshot, published_at, published_by").eq("store_id", workspace.storeId).order("published_at", { ascending: false }),
      supabase.from("policy_drafts").select("id, name, source_text, rules, extraction_state, created_at, updated_at").eq("store_id", workspace.storeId).order("updated_at", { ascending: false }),
    ]).then(([versionResult, draftResult]) => {
      if (!active) return;
      setVersions((versionResult.data ?? []).map((row: Record<string, unknown>) => ({
        id: String(row.id), versionLabel: String(row.version_label), publishedAt: String(row.published_at),
        publishedBy: String(row.published_by), rules: (row.rules_snapshot ?? []) as PolicyRule[],
        sourceText: String(row.source_text), frozenSnapshot: String(row.source_text),
      })));
      setDrafts((draftResult.data ?? []).map((row: Record<string, unknown>) => ({
        id: String(row.id), name: String(row.name), sourceText: String(row.source_text),
        rules: (row.rules ?? []) as PolicyRule[], extractionState: row.extraction_state === "failed" ? "error" : String(row.extraction_state) as PolicyDraft["extractionState"],
        createdAt: String(row.created_at), updatedAt: String(row.updated_at),
      })));
    });
    return () => { active = false; };
  }, [workspace]);

  const totalRules = policy?.rules.length ?? 0;

  return (
    <div translate="no" className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader icon={FileText} title={t("Return policy", "سياسة الإرجاع")} helpId="policies"
        actions={<Button onClick={() => router.push("/app/policies/new")} className="group"><Plus className="size-4 transition-transform duration-300 group-hover:rotate-90" />{t("New policy", "سياسة جديدة")}</Button>}
        help={t("Your return policy is the set of rules Reload follows: how many days, which reasons, which items. You paste it once, approve the rules, and publish. Changing it later creates a new version, and old decisions keep the version they were made with.", "سياسة الإرجاع هي القواعد التي يتبعها ريلود: عدد الأيام، والأسباب، والمنتجات. تلصقها مرة واحدة، تعتمد القواعد، ثم تنشرها. أي تعديل لاحق ينشئ إصدارًا جديدًا، والقرارات السابقة تحتفظ بإصدارها.")}>
        <Key>{t("Your rules, written once.", "قواعدك، تُكتب مرة واحدة.")}</Key> {t("Reload applies them the same way to every return.", "يطبّقها ريلود بالطريقة نفسها على كل إرجاع.")}
      </PageHeader>

      {/* Draft-to-published timeline */}
      <ScrollReveal delay={50}>
        {/* Updated to admin-card rounded-2xl and responsive grid on narrow screens to avoid 390px overflow */}
        <div className="admin-card grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-4 sm:flex sm:items-center sm:gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-review-muted text-review">
              <FileText className="size-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-foreground">{t("Draft", "مسودة")}</div>
              <div className="text-[11px] text-muted-foreground">{t(`${drafts.length} pending`, `${drafts.length} بانتظار المراجعة`)}</div>
            </div>
          </div>
          <div className="hidden flex-1 sm:block">
            <div className="flex items-center gap-1">
              <div className="h-px flex-1 bg-border" />
              <GitBranch className="size-3 text-muted-foreground" />
              <div className="h-px flex-1 bg-border" />
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-accent-soft text-brand-accent">
              <ShieldCheck className="size-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-foreground">{t("Review", "المراجعة")}</div>
              <div className="text-[11px] text-muted-foreground">{t("Approve rules", "اعتماد القواعد")}</div>
            </div>
          </div>
          <div className="hidden flex-1 sm:block">
            <div className="flex items-center gap-1">
              <div className="h-px flex-1 bg-border" />
              <ArrowRight className="size-3 text-muted-foreground rtl:rotate-180" />
              <div className="h-px flex-1 bg-border" />
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-eligible-muted text-eligible">
              <CheckCircle2 className="size-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-foreground">{t("Published", "منشورة")}</div>
              <div className="text-[11px] text-muted-foreground">{t(`${versions.length} version${versions.length !== 1 ? "s" : ""}`, `${versions.length} إصدار`)}</div>
            </div>
          </div>
        </div>
      </ScrollReveal>

      {!loaded ? (
        <PolicyListSkeleton />
      ) : (
        <>
          {policy && (
            <ScrollReveal delay={100}>
              <div>
                <div className="mb-3 flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-eligible" />
                  <h2 className="text-[15px] font-semibold text-foreground">{t("Current version", "الإصدار الحالي")}</h2>
                </div>
                {/* Replaced <Card> + <Badge> with admin-card rounded-2xl + tone pill */}
                <div className="admin-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-eligible-muted text-eligible">
                      <ShieldCheck className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-foreground">{policy.versionLabel}</span>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent bg-eligible-muted px-2.5 py-0.5 text-[11px] font-medium text-eligible">
                          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                          {t("Active", "نشط")}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {t(`Published ${formatDate(policy.publishedAt)} · ${totalRules} rules · by ${policy.publishedBy}`, `نُشرت في ${formatDate(policy.publishedAt)} · ${totalRules} قاعدة · بواسطة ${policy.publishedBy}`)}
                      </div>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => router.push("/app/policies/new")} className="group/btn">
                    {t("New version", "إصدار جديد")}
                    <ArrowRight className="size-3.5 transition-transform group-hover/btn:translate-x-0.5 rtl:rotate-180 rtl:group-hover/btn:-translate-x-0.5" />
                  </Button>
                </div>
              </div>
            </ScrollReveal>
          )}

          {/* Version history */}
          {versions.length > 1 && (
            <Collapsible open={showHistory} onOpenChange={setShowHistory}>
              <div className="admin-card overflow-hidden rounded-2xl border border-border bg-card">
                <CollapsibleTrigger asChild>
                  <button type="button" className="flex w-full items-center justify-between px-5 py-4 text-start transition-colors hover:bg-muted/40">
                    <div className="flex items-center gap-2">
                      <History className="size-4 text-muted-foreground" />
                      <span className="text-sm font-medium text-foreground">{t("Version history", "سجل الإصدارات")}</span>
                      <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">{versions.length}</span>
                    </div>
                    <ChevronDown className={cn("size-4 text-muted-foreground transition-transform duration-200", showHistory && "rotate-180")} />
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <ul className="divide-y divide-border border-t border-border">
                    {versions.map((v, i) => (
                      <li key={v.id} className="flex items-center gap-3 px-5 py-3.5">
                        <div className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                          i === 0 ? "bg-eligible-muted text-eligible" : "bg-muted text-muted-foreground",
                        )}>
                          {i === 0 ? <CheckCircle2 className="size-3.5" /> : versions.length - i}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-foreground">{v.versionLabel}</div>
                          <div className="text-xs text-muted-foreground">
                            {t(`${formatDate(v.publishedAt)} · ${v.rules.length} rules · by ${v.publishedBy}`, `${formatDate(v.publishedAt)} · ${v.rules.length} قاعدة · بواسطة ${v.publishedBy}`)}
                          </div>
                        </div>
                        {i === 0 && (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent bg-eligible-muted px-2.5 py-0.5 text-[11px] font-medium text-eligible">
                            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                            {t("Active", "نشط")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </CollapsibleContent>
              </div>
            </Collapsible>
          )}

          {drafts.length > 0 && (
            <ScrollReveal delay={200}>
              <div>
                <button
                  type="button"
                  onClick={() => setShowDrafts(!showDrafts)}
                  className="group mb-3 flex items-center gap-2"
                >
                  <Clock className="size-4 text-review" />
                  <h2 className="text-[15px] font-semibold text-foreground">{t("Drafts", "المسودات")}</h2>
                  <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">{drafts.length}</span>
                  <ChevronDown className={cn("size-3.5 text-muted-foreground transition-transform", !showDrafts && "-rotate-90 rtl:rotate-90")} />
                </button>
                {showDrafts && (
                  /* Replaced individual <Card> list with campaigns-style unified admin-card + divide-y rows */
                  <div className="admin-card overflow-hidden rounded-2xl border border-border bg-card">
                    <div className="hidden grid-cols-[minmax(0,1.6fr)_8rem_10rem] gap-4 border-b border-border px-5 py-2.5 text-xs font-medium text-muted-foreground md:grid">
                      <span>{t("Draft", "المسودة")}</span>
                      <span>{t("Status", "الحالة")}</span>
                      <span className="sr-only">{t("Actions", "الإجراءات")}</span>
                    </div>
                    <ul className="divide-y divide-border">
                      {drafts.map((draft) => (
                        <li
                          key={draft.id}
                          className="grid gap-3 px-5 py-4 transition-colors hover:bg-muted/40 md:grid-cols-[minmax(0,1.6fr)_8rem_10rem] md:items-center md:gap-4"
                        >
                          <div className="flex min-w-0 items-center gap-3.5">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-review-muted text-review">
                              <FileText className="size-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">{draft.name}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                {t(`${draft.rules.length} rules · Updated ${formatDate(draft.updatedAt)}`, `${draft.rules.length} قاعدة · آخر تحديث ${formatDate(draft.updatedAt)}`)}
                              </p>
                            </div>
                          </div>
                          <div>
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                              {t("Draft", "مسودة")}
                            </span>
                          </div>
                          <div className="flex md:justify-end">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => router.push(`/app/policies/review/${draft.id}`)}
                              className="group/btn"
                            >
                              <span>{t("Review", "مراجعة")}</span>
                              <ArrowRight className="size-3.5 transition-transform group-hover/btn:translate-x-0.5 rtl:rotate-180 rtl:group-hover/btn:-translate-x-0.5" />
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </ScrollReveal>
          )}

          {!policy && drafts.length === 0 && (
            /* Replaced bespoke Card empty state with admin-card + shared EmptyState primitive
            <Card>
              <CardContent className="flex flex-col items-center gap-4 py-16 text-center">...</CardContent>
            </Card>
            */
            <div className="admin-card rounded-2xl border border-border bg-card pb-8">
              <EmptyState
                icon={FileText}
                title={t("No policies yet", "لا توجد سياسات بعد")}
                text={t("Create your first return policy to get started.", "أنشئ أول سياسة إرجاع للبدء.")}
              />
              <div className="flex justify-center">
                <Button onClick={() => router.push("/app/policies/new")} className="group">
                  <Plus className="size-4 transition-transform group-hover:rotate-90" />
                  {t("Create policy", "إنشاء سياسة")}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
