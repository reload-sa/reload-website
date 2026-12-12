"use client";

import { IdentityReviews } from "@/components/identity-reviews";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CaseListSkeleton } from "@/components/merchant-skeletons";
import { useDelayedLoad } from "@/hooks/use-delayed-load";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OutcomeBadge, CaseStatusBadge } from "@/components/outcome-badge";
import { ScrollReveal } from "@/components/scroll-reveal";
import { Key, PageHeader } from "@/components/desk/page-header";
import { EmptyState } from "@/components/desk/primitives";
import { formatDateTime, type ReturnCase } from "@/lib/domain";
import { Search, ArrowRight, Package, PackageOpen, AlertCircle, X, Calendar, Bookmark, Plus, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/language-provider";
import { useAuth } from "@/components/auth-provider";
import { useWorkspaceData, workspaceKey } from "@/lib/workspace-data";
import { CaseDrawer, useOpenCase } from "@/components/case-drawer";

interface SavedView {
  id: string;
  name: string;
  filters: { search: string; outcome: string; status: string; dateRange: string };
}

const DEFAULT_VIEWS: SavedView[] = [
  { id: "all", name: "All cases", filters: { search: "", outcome: "all", status: "all", dateRange: "all" } },
  { id: "review", name: "Needs review", filters: { search: "", outcome: "MANUAL_REVIEW", status: "OPEN", dateRange: "all" } },
  { id: "open", name: "Open", filters: { search: "", outcome: "all", status: "OPEN", dateRange: "all" } },
  { id: "resolved", name: "Resolved", filters: { search: "", outcome: "all", status: "RESOLVED", dateRange: "all" } },
];

export function CaseListPage() {
  const { t, locale } = useLanguage();
  const auth = useAuth();
  // Default view names are declared outside the component; translate them by id at render time.
  const defaultViewNames: Record<string, string> = {
    all: t("All cases", "كل الحالات"),
    review: t("Needs review", "تحتاج مراجعة"),
    open: t("Open", "مفتوحة"),
    resolved: t("Resolved", "مغلقة"),
  };
  const [search, setSearch] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [activeView, setActiveView] = useState<string>("all");
  const [customViews, setCustomViews] = useState<SavedView[]>([]);
  const [showSaveView, setShowSaveView] = useState(false);
  const [newViewName, setNewViewName] = useState("");
  const delayPassed = useDelayedLoad(300);
  // Cases come from the shared workspace store (also used by Overview and the
  // sidebar badge). The skeleton waits for real data, so a slow fetch never
  // flashes "No cases match your filters".
  const workspaceData = useWorkspaceData(workspaceKey(auth));
  const allCases = workspaceData.cases;
  const loaded = delayPassed && workspaceData.ready;
  const [openCase, setOpenCase] = useOpenCase();
  /** A plain click opens the drawer; modified clicks keep the link's
   *  default (new tab / window) behaviour. */
  const openInDrawer = (event: React.MouseEvent, id: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    setOpenCase(id);
  };
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.closest("input, textarea, select, [contenteditable='true']");
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const allViews = [...DEFAULT_VIEWS, ...customViews];

  const applyView = (view: SavedView) => {
    setActiveView(view.id);
    setSearch(view.filters.search);
    setOutcomeFilter(view.filters.outcome);
    setStatusFilter(view.filters.status);
    setDateFilter(view.filters.dateRange);
  };

  const handleSaveView = () => {
    if (!newViewName.trim()) return;
    const view: SavedView = {
      id: `view-${Date.now()}`,
      name: newViewName,
      filters: { search, outcome: outcomeFilter, status: statusFilter, dateRange: dateFilter },
    };
    setCustomViews([...customViews, view]);
    setActiveView(view.id);
    setNewViewName("");
    setShowSaveView(false);
  };

  const now = new Date();

  const filtered = allCases.filter((c) => {
    const matchesSearch = !search ||
      c.orderId.toLowerCase().includes(search.toLowerCase()) ||
      c.customerName.toLowerCase().includes(search.toLowerCase()) ||
      c.itemName.toLowerCase().includes(search.toLowerCase());
    const matchesOutcome = outcomeFilter === "all" || c.outcome === outcomeFilter;
    const matchesStatus = statusFilter === "all" || c.caseStatus === statusFilter;
    let matchesDate = true;
    if (dateFilter !== "all") {
      const created = new Date(c.createdAt);
      const diffDays = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24));
      if (dateFilter === "today") matchesDate = diffDays === 0;
      else if (dateFilter === "week") matchesDate = diffDays <= 7;
      else if (dateFilter === "month") matchesDate = diffDays <= 30;
    }
    return matchesSearch && matchesOutcome && matchesStatus && matchesDate;
  });

  const hasFilters = search || outcomeFilter !== "all" || statusFilter !== "all" || dateFilter !== "all";

  /** How many cases a view would show, from its own filters. */
  const countFor = (view: SavedView) =>
    allCases.filter((c) =>
      (view.filters.outcome === "all" || c.outcome === view.filters.outcome) &&
      (view.filters.status === "all" || c.caseStatus === view.filters.status),
    ).length;
  const reviewView = DEFAULT_VIEWS[1];
  const reviewCount = countFor(reviewView);
  const clearFilters = () => { setSearch(""); setOutcomeFilter("all"); setStatusFilter("all"); setDateFilter("all"); setActiveView("all"); };

  const relative = new Intl.RelativeTimeFormat(locale === "ar" ? "ar-SA-u-nu-latn" : "en", { numeric: "auto" });
  const ago = (iso: string) => {
    const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
    if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return relative.format(hours, "hour");
    const days = Math.round(hours / 24);
    if (Math.abs(days) < 30) return relative.format(days, "day");
    return formatDateTime(iso);
  };
  const needsReview = (c: ReturnCase) => c.outcome === "MANUAL_REVIEW" && c.caseStatus === "OPEN";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <IdentityReviews />
      <PageHeader icon={Package} title={t("Return cases", "طلبات الإرجاع")} helpId="cases"
        meta={<span className="inline-flex h-9 items-center rounded-full border border-border bg-card px-3 text-xs tabular-nums text-muted-foreground">{t(`${filtered.length} of ${allCases.length} cases`, `${filtered.length} من ${allCases.length} حالة`)}{hasFilters && t(" · filtered", " · مُصفّاة")}</span>}
        actions={<>
          {reviewCount > 0 && activeView !== "review" && (
            <button type="button" onClick={() => applyView(reviewView)} className="cases-review-pill">
              <span className="cases-review-dot" aria-hidden="true" />
              {t(`${reviewCount} need review`, `${reviewCount} تحتاج مراجعة`)}
              <ArrowRight className="size-3.5 rtl:rotate-180" />
            </button>
          )}
        </>}
        help={t("A case is one return request. Reload has already checked it against the order and your policy, so most arrive decided. The ones marked for review are waiting for you because something about the order couldn't be confirmed.", "الحالة هي طلب إرجاع واحد. يتحقق ريلود منه مقابل الطلب وسياستك، فتصل أغلب الحالات وقد تقرّرت. أما المحالة للمراجعة فتنتظرك لأن شيئًا في الطلب لم يتأكد.")}>
        {t("Every return request and its decision.", "كل طلب إرجاع وقراره.")} <Key>{t("Start with the ones that need you.", "ابدأ بما يحتاجك.")}</Key>
      </PageHeader>

      {/* Views, with live counts — underline tabs matching campaigns.tsx */}
      <ScrollReveal delay={50}>
        {/* Replaced boxed .cases-tabs with campaigns-style underline tabs
        <div className="flex flex-wrap items-center gap-2">
          <div className="cases-tabs" role="tablist" aria-label={t("Case views", "عروض الحالات")}>
            ...
          </div>
        </div>
        */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <div className="-mb-px flex flex-wrap gap-1" role="tablist" aria-label={t("Case views", "عروض الحالات")}>
            {allViews.map((view) => {
              const active = activeView === view.id;
              return (
                <button
                  key={view.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => applyView(view)}
                  className={cn(
                    "inline-flex h-10 items-center gap-1.5 border-b-2 px-3 text-sm font-medium transition-colors duration-200",
                    active
                      ? "border-foreground text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {view.id === "review" && <AlertCircle className="size-3.5" />}
                  {view.id !== "review" && view.id !== "all" && !DEFAULT_VIEWS.some((d) => d.id === view.id) && <Bookmark className="size-3.5" />}
                  <span>{defaultViewNames[view.id] ?? view.name}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{countFor(view)}</span>
                </button>
              );
            })}
          </div>
          {hasFilters && !showSaveView && (
            <button
              type="button"
              onClick={() => setShowSaveView(true)}
              className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <Plus className="size-3" />
              <span>{t("Save view", "حفظ العرض")}</span>
            </button>
          )}
          {showSaveView && (
            <div className="mb-1.5 flex items-center gap-2">
              <Input
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleSaveView(); if (e.key === "Escape") { setShowSaveView(false); setNewViewName(""); } }}
                placeholder={t("View name...", "اسم العرض...")}
                className="h-8 w-36 text-xs"
                autoFocus
              />
              <Button size="sm" variant="ghost" onClick={handleSaveView} disabled={!newViewName.trim()} aria-label={t("Save", "حفظ")}>
                <Check className="size-3" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { setShowSaveView(false); setNewViewName(""); }} aria-label={t("Cancel", "إلغاء")}>
                <X className="size-3" />
              </Button>
            </div>
          )}
        </div>
      </ScrollReveal>

      <ScrollReveal delay={100}>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="cases-search relative w-full sm:min-w-[220px] sm:flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") { setSearch(""); e.currentTarget.blur(); } }}
              placeholder={t("Search by order, customer, or item", "ابحث برقم الطلب أو اسم العميل أو المنتج")}
              className="ps-9 pe-10"
            />
            <kbd className="cases-kbd" aria-hidden="true">/</kbd>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Select value={outcomeFilter} onValueChange={(v) => { setOutcomeFilter(v); setActiveView("custom"); }}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder={t("Outcome", "النتيجة")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("All outcomes", "كل النتائج")}</SelectItem>
                <SelectItem value="ELIGIBLE">{t("Eligible", "مؤهل")}</SelectItem>
                <SelectItem value="NOT_ELIGIBLE">{t("Not eligible", "غير مؤهل")}</SelectItem>
                <SelectItem value="MANUAL_REVIEW">{t("Manual review", "مراجعة بشرية")}</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setActiveView("custom"); }}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder={t("Status", "الحالة")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("All statuses", "كل الحالات")}</SelectItem>
                <SelectItem value="OPEN">{t("Open", "مفتوحة")}</SelectItem>
                <SelectItem value="AWAITING_ITEM">{t("Awaiting item", "بانتظار استلام المنتج")}</SelectItem>
                <SelectItem value="RECEIVED">{t("Received", "تم الاستلام")}</SelectItem>
                <SelectItem value="RESOLVED">{t("Resolved", "مغلقة")}</SelectItem>
                <SelectItem value="CANCELLED">{t("Cancelled", "ملغاة")}</SelectItem>
              </SelectContent>
            </Select>
            <Select value={dateFilter} onValueChange={(v) => { setDateFilter(v); setActiveView("custom"); }}>
              <SelectTrigger className="col-span-2 w-full sm:col-span-1 sm:w-[140px]">
                <Calendar className="me-1 size-3.5 text-muted-foreground" />
                <SelectValue placeholder={t("Date", "التاريخ")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("All time", "كل الفترات")}</SelectItem>
                <SelectItem value="today">{t("Today", "اليوم")}</SelectItem>
                <SelectItem value="week">{t("Past 7 days", "آخر 7 أيام")}</SelectItem>
                <SelectItem value="month">{t("Past 30 days", "آخر 30 يومًا")}</SelectItem>
              </SelectContent>
            </Select>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="col-span-2 text-muted-foreground sm:col-span-1">
                <X className="size-4" />
                <span>{t("Clear", "مسح")}</span>
              </Button>
            )}
          </div>
        </div>
      </ScrollReveal>

      {!loaded ? (
        <CaseListSkeleton />
      ) : filtered.length === 0 ? (
        /* Replaced bespoke Card empty state with admin-card + shared EmptyState primitive
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">...</CardContent>
        </Card>
        */
        <div className="admin-card rounded-2xl border border-border bg-card pb-8">
          <EmptyState
            icon={allCases.length === 0 ? PackageOpen : Search}
            title={allCases.length === 0 ? t("No return cases yet", "لا توجد حالات إرجاع بعد") : t("No cases match these filters", "لا توجد حالات مطابقة")}
            text={allCases.length === 0
              ? t("When a customer starts a return, it appears here with its decision.", "عندما يبدأ عميل طلب إرجاع، يظهر هنا مع قراره.")
              : t("Try another view or clear the filters.", "جرّب عرضًا آخر أو امسح عوامل التصفية.")}
          />
          {hasFilters && (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" onClick={clearFilters}>
                {t("Clear filters", "مسح عوامل التصفية")}
              </Button>
            </div>
          )}
        </div>
      ) : (
        /* Replaced separate .cases-table + mobile .cases-card stack with unified admin-card grid rows matching campaigns.tsx
        <div className="cases-table hidden md:block">...</div>
        <div className="flex flex-col gap-2 md:hidden">...</div>
        */
        <div className="admin-card overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_11rem_9rem_2rem] gap-4 border-b border-border px-5 py-2.5 text-xs font-medium text-muted-foreground md:grid">
            <span>{t("Order", "الطلب")}</span>
            <span>{t("Customer · item", "العميل · المنتج")}</span>
            <span>{t("Outcome", "النتيجة")}</span>
            <span>{t("Status", "الحالة")}</span>
            <span className="sr-only">{t("Open", "فتح")}</span>
          </div>
          <ul className="divide-y divide-border">
            {filtered.map((c) => {
              const review = needsReview(c);
              const selected = openCase === c.id;
              return (
                <li
                  key={c.id}
                  className={cn(
                    "group relative transition-colors duration-150 hover:bg-muted/40",
                    selected && "bg-muted/60",
                    review && "border-s-[3px] border-s-review",
                  )}
                >
                  <Link
                    href={`/app/cases/${c.id}`}
                    onClick={(event) => openInDrawer(event, c.id)}
                    className="grid gap-2.5 px-5 py-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_11rem_9rem_2rem] md:items-center md:gap-4"
                  >
                    <div className="flex items-baseline justify-between gap-3 md:block">
                      <bdi className="block truncate font-medium text-foreground">{c.orderId}</bdi>
                      <span className="shrink-0 text-xs text-muted-foreground md:mt-0.5 md:block" title={formatDateTime(c.createdAt)}>{ago(c.createdAt)}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-foreground">{c.customerName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {c.itemName}{c.quantity > 1 && ` · ×${c.quantity}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 md:contents">
                      <div><OutcomeBadge outcome={c.outcome} size="sm" /></div>
                      <div><CaseStatusBadge status={c.caseStatus} size="sm" /></div>
                    </div>
                    <div className="hidden justify-end md:flex">
                      <ArrowRight className="size-4 text-muted-foreground opacity-40 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-foreground group-hover:opacity-100 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <CaseDrawer caseId={openCase} onOpenChange={setOpenCase} />
    </div>
  );
}
