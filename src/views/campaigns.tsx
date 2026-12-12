"use client";

/*
 * WhatsApp campaigns, laid out after Aziz's approved design (Nov 2026):
 * campaigns list, a four-step builder with a live phone preview, contacts with
 * consent and opt-outs, templates, and per-campaign results.
 *
 * The previous single-panel layout is in git history (759c853). Every backend
 * call below is unchanged; only the presentation moved.
 */

import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CircleAlert,
  Clock,
  FileSpreadsheet,
  Info,
  Lock,
  Megaphone,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Tags,
  Upload,
  UserX,
  Users,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useLanguage } from "@/components/language-provider";
import { Key, PageHeader } from "@/components/desk/page-header";
import { BarRow, EmptyState, FilterChip, Initial, Segmented } from "@/components/desk/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { readCampaignContacts } from "@/lib/campaign-import";
import {
  type CampaignSignupConfig,
  prepareCampaignSignup,
  requestCampaignNumber,
} from "@/lib/campaign-signup";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Template = {
  meta_id: string;
  name: string;
  display_name?: string | null;
  status: string;
  language: string;
  reason: string | null;
  selectable: boolean;
  components: { type: string; text?: string; buttons?: { text: string }[] }[];
};
type Person = { phone: string; name: string; tags: string[] };
type Draft = {
  id?: string;
  name: string;
  template_id: string;
  variables: string[];
  audience: string[] | null;
  reply_language: string;
  status?: string;
  scheduled_at?: string | null;
  pause_reason?: string | null;
};
type Overview = {
  live: boolean;
  signup?: { allowed: boolean; pending: boolean } | null;
  sender: {
    number: string;
    enabled: boolean;
    capacity: number | null;
    used: number;
    qualityHold: boolean;
  } | null;
  templates: Template[];
  campaigns: Draft[];
  contacts: Person[];
  opted: string[];
};
type Quote = {
  count: number;
  estimate: number | null;
  available: number | null;
  capacity: number | null;
  enabled: boolean;
  revision: string;
  fingerprint: string;
  rate: number | null;
};
type Results = {
  campaign: Draft;
  counts: Record<string, number>;
  actual: number | null;
  items: {
    id: string;
    phone: string;
    name: string;
    state: string;
    error_code: string | null;
    reply?: { conversation: string; alert: string } | null;
  }[];
};
type Summary = {
  eligible: number;
  invalid: number;
  duplicates: number;
  optedOut: number;
  imported?: number;
};
type ContactRow = { phone: string; name: string };
type View = "list" | "builder" | "templates" | "contacts" | "results";
type Action = "pause" | "resume" | "cancel";
type Tone = "neutral" | "accent" | "good" | "warn" | "bad";

const blank = (): Draft => ({
  name: "",
  template_id: "",
  variables: [],
  audience: null,
  reply_language: "ar",
});
const statuses: Record<string, string> = {
  DRAFT: "مسودة",
  SCHEDULED: "مجدولة",
  SENDING: "قيد الإرسال",
  PAUSED: "متوقفة مؤقتًا",
  COMPLETED: "مكتملة",
  PARTIAL: "مكتملة جزئيًا",
  FAILED: "فشلت",
  CANCELLED: "ملغاة",
  APPROVED: "معتمدة",
  PENDING: "قيد المراجعة",
  REJECTED: "مرفوضة",
  UNAVAILABLE: "غير متاحة",
  QUEUED: "في قائمة الإرسال",
  SENT: "أُرسلت",
  DELIVERED: "تم التسليم",
  READ: "قُرئت",
  HELD: "تحتاج مراجعة",
  SKIPPED: "تم الاستبعاد",
};
const tones: Record<string, Tone> = {
  DRAFT: "neutral",
  SCHEDULED: "accent",
  SENDING: "accent",
  PAUSED: "warn",
  COMPLETED: "good",
  PARTIAL: "warn",
  FAILED: "bad",
  CANCELLED: "neutral",
  APPROVED: "good",
  PENDING: "warn",
  REJECTED: "bad",
  UNAVAILABLE: "neutral",
  QUEUED: "neutral",
  SENT: "neutral",
  DELIVERED: "accent",
  READ: "good",
  HELD: "warn",
  SKIPPED: "neutral",
};
const toneClass: Record<Tone, string> = {
  neutral: "border-border bg-muted/60 text-muted-foreground",
  accent: "border-transparent bg-brand-accent-soft text-brand-accent",
  good: "border-transparent bg-eligible-muted text-eligible",
  warn: "border-transparent bg-review-muted text-review",
  bad: "border-transparent bg-destructive/10 text-destructive",
};
const card = "admin-card rounded-2xl border border-border bg-card";
const ACTIVE = ["SCHEDULED", "SENDING", "PAUSED"];
const DONE = ["COMPLETED", "PARTIAL"];
const ENDED = ["FAILED", "CANCELLED"];

function price(minor: number | null, ar: boolean) {
  return minor === null ? "—" : new Intl.NumberFormat(ar ? "ar-SA" : "en-SA", {
    style: "currency",
    currency: "SAR",
  }).format(minor / 100);
}
function status(value: string | undefined, ar: boolean) {
  return value
    ? ar
      ? statuses[value] ?? value
      : value.toLowerCase().replaceAll("_", " ").replace(/^./, (c) =>
        c.toUpperCase())
    : "—";
}
function Riyadh(value: string, ar: boolean) {
  return new Intl.DateTimeFormat(ar ? "ar-SA" : "en-SA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(value));
}
function riyadhToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(
    new Date(),
  );
}
function percent(part: number, whole: number) {
  return whole ? Math.round((part * 1000) / whole) / 10 : 0;
}
function Pill({ value, ar }: { value?: string; ar: boolean }) {
  const tone = tones[value ?? ""] ?? "neutral";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        toneClass[tone],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {status(value, ar)}
    </span>
  );
}
function Field(
  { label, hint, children }: { label: string; hint?: string; children: ReactNode },
) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      {children}
      {hint && (
        <span className="text-xs font-normal leading-5 text-muted-foreground">
          {hint}
        </span>
      )}
    </label>
  );
}
function Stat(
  { label, value, note, tone, strong }: {
    label: string;
    value: ReactNode;
    note?: string;
    tone?: "bad" | "accent";
    strong?: boolean;
  },
) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border p-3.5",
        strong && "border-brand-accent/30 bg-brand-accent-soft/50",
      )}
    >
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "mt-1 font-display text-xl font-semibold tabular-nums tracking-tight",
          tone === "bad" && "text-destructive",
          (tone === "accent" || strong) && "text-brand-accent",
        )}
      >
        {value}
      </dd>
      {note && <p className="mt-0.5 text-[11px] text-muted-foreground">{note}</p>}
    </div>
  );
}

/** The template as a customer sees it in WhatsApp on an iPhone, with sample
 *  values marked. Purely visual: no WhatsApp CSS runs in the real message. */
function PhonePreview(
  { storeName, header, body, values, buttons, rtl, empty }: {
    storeName: string;
    header?: string;
    body: string;
    values: (k: number) => string | null;
    buttons: string[];
    rtl: boolean;
    empty: string;
  },
) {
  const parts = body.split(/({{\s*\d+\s*}})/g);
  const clock = new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date());
  return (
    <div className="relative mx-auto w-full max-w-[290px]" dir="ltr">
      {/* Side buttons */}
      <span aria-hidden="true" className="absolute -start-[3px] top-24 h-7 w-[3px] rounded-s bg-foreground/80" />
      <span aria-hidden="true" className="absolute -start-[3px] top-36 h-12 w-[3px] rounded-s bg-foreground/80" />
      <span aria-hidden="true" className="absolute -end-[3px] top-32 h-16 w-[3px] rounded-e bg-foreground/80" />
      <div className="rounded-[2.9rem] bg-[#1c1c1e] p-[9px] shadow-[0_24px_60px_-12px_rgba(15,15,18,.35),inset_0_0_0_1px_rgba(255,255,255,.08)]">
        <div className="relative flex aspect-[9/19.5] flex-col overflow-hidden rounded-[2.35rem] bg-[#efeae2] dark:bg-[#0b141a]">
          {/* Status bar + Dynamic Island */}
          <div className="relative flex h-11 shrink-0 items-center justify-between bg-[#f6f6f6] px-6 pt-1 text-[11px] font-semibold text-black dark:bg-[#1f2c34] dark:text-white">
            <span className="tabular-nums">{clock.replace(/\s?[AP]M/i, "")}</span>
            <span aria-hidden="true" className="absolute start-1/2 top-2 h-[22px] w-[78px] -translate-x-1/2 rounded-full bg-black" />
            <span aria-hidden="true" className="flex items-center gap-1">
              <svg viewBox="0 0 18 12" className="h-2.5 w-3.5 fill-current"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5" width="3" height="7" rx="1" /><rect x="10" y="2.5" width="3" height="9.5" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
              <svg viewBox="0 0 16 12" className="h-2.5 w-3.5 fill-current"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.2-1.3A10.4 10.4 0 0 0 8 .4C5.2.4 2.7 1.5.8 3.3L2 4.6a8.6 8.6 0 0 1 6-2.4Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.2-1.3A6.8 6.8 0 0 0 8 4c-1.8 0-3.4.7-4.6 1.8l1.2 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.5c-.6 0-1.1.2-1.5.6L8 11.6l1.5-1.7c-.4-.4-.9-.6-1.5-.6Z" /></svg>
              <span className="relative inline-block h-[11px] w-[22px] rounded-[3px] border border-current/50 p-[1.5px]"><span className="block h-full w-3/4 rounded-[1.5px] bg-current" /></span>
            </span>
          </div>
          {/* Chat header */}
          <div className="flex shrink-0 items-center gap-2 border-b border-black/5 bg-[#f6f6f6] px-2.5 pb-2 dark:border-white/5 dark:bg-[#1f2c34]">
            <svg aria-hidden="true" viewBox="0 0 10 18" className="h-4 w-2.5 shrink-0 fill-none stroke-[#007aff] stroke-[2.2] dark:stroke-[#53bdeb]"><path d="M8.5 1.5 1.5 9l7 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#dfe5e7] text-[13px] font-semibold uppercase text-[#54656f] dark:bg-[#2a3942] dark:text-[#aebac1]">
              {storeName.trim().slice(0, 1) || "·"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 truncate text-[13px] font-semibold leading-4 text-black dark:text-white">
                <span className="truncate">{storeName}</span>
                <svg aria-label="Verified business" viewBox="0 0 24 24" className="size-3.5 shrink-0"><path fill="#25D366" d="m12 1 2.6 2.1 3.3-.3.9 3.2 2.9 1.7-1.2 3.1 1.2 3.1-2.9 1.7-.9 3.2-3.3-.3L12 23l-2.6-2.1-3.3.3-.9-3.2-2.9-1.7 1.2-3.1-1.2-3.1L5.2 6.4l.9-3.2 3.3.3z" /><path d="m8 12.2 2.6 2.6L16.2 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </p>
              <p className="truncate text-[10px] leading-4 text-[#667781] dark:text-[#8696a0]">Business account</p>
            </div>
          </div>
          {/* Conversation */}
          <div
            className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 py-3"
            style={{ backgroundImage: "radial-gradient(color-mix(in oklab, currentColor 7%, transparent) 1px, transparent 1px)", backgroundSize: "14px 14px" }}
          >
            <span className="mx-auto mb-2 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#54656f] shadow-sm dark:bg-[#182229] dark:text-[#8696a0]">
              Today
            </span>
            {body
              ? (
                <>
                  <div
                    dir={rtl ? "rtl" : "ltr"}
                    className="relative max-w-[88%] rounded-lg rounded-ss-none bg-white px-2.5 pb-1.5 pt-2 text-[12.5px] leading-[1.55] text-[#111b21] shadow-[0_1px_.5px_rgba(11,20,26,.13)] dark:bg-[#202c33] dark:text-[#e9edef]"
                  >
                    <svg aria-hidden="true" viewBox="0 0 8 13" className="absolute -start-2 top-0 h-3 w-2 fill-white dark:fill-[#202c33] rtl:-scale-x-100"><path d="M8 0H1.5C.4 0-.2 1.3.6 2.1L8 10V0Z" /></svg>
                    {header && <b className="block pb-1 font-semibold">{header}</b>}
                    <span className="whitespace-pre-wrap break-words">
                      {parts.map((part, i) => {
                        const slot = part.match(/{{\s*(\d+)\s*}}/);
                        if (!slot) return part;
                        const value = values(Number(slot[1]));
                        return (
                          <mark key={i} className="rounded-[4px] bg-brand-accent-soft px-1 text-brand-accent">
                            {value || part}
                          </mark>
                        );
                      })}
                    </span>
                    <span className="mt-0.5 block text-end text-[9.5px] text-[#667781] dark:text-[#8696a0]">{clock}</span>
                  </div>
                  {buttons.map((button, i) => (
                    <div
                      key={i}
                      dir={rtl ? "rtl" : "ltr"}
                      className="flex max-w-[88%] items-center justify-center gap-1.5 rounded-lg bg-white py-2 text-[12.5px] font-medium text-[#027eb5] shadow-[0_1px_.5px_rgba(11,20,26,.13)] dark:bg-[#202c33] dark:text-[#53bdeb]"
                    >
                      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3 fill-none stroke-current stroke-[1.6]"><path d="M6 4H3.5A1.5 1.5 0 0 0 2 5.5v7A1.5 1.5 0 0 0 3.5 14h7a1.5 1.5 0 0 0 1.5-1.5V10M9 2h5v5M14 2 7 9" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      {button}
                    </div>
                  ))}
                </>
              )
              : (
                <div className="flex flex-1 flex-col">
                  <div aria-hidden="true" className="max-w-[78%] space-y-1.5 rounded-lg rounded-ss-none bg-white/80 p-2.5 shadow-sm dark:bg-[#202c33]/70">
                    <span className="block h-2 w-40 rounded-full bg-black/[.07] dark:bg-white/10" />
                    <span className="block h-2 w-32 rounded-full bg-black/[.07] dark:bg-white/10" />
                    <span className="block h-2 w-24 rounded-full bg-black/[.07] dark:bg-white/10" />
                  </div>
                  <div aria-hidden="true" className="mt-1 h-7 max-w-[78%] rounded-lg bg-white/60 dark:bg-[#202c33]/50" />
                  <p className="m-auto max-w-[80%] rounded-lg bg-white/85 px-3 py-2 text-center text-[11px] leading-4 text-[#54656f] shadow-sm dark:bg-[#182229] dark:text-[#8696a0]">
                    {empty}
                  </p>
                </div>
              )}
          </div>
          {/* Composer */}
          <div aria-hidden="true" className="flex shrink-0 items-center gap-2 bg-[#f6f6f6] px-2.5 pb-6 pt-2 dark:bg-[#1f2c34]">
            <span className="text-lg leading-none text-[#007aff] dark:text-[#8696a0]">+</span>
            <span className="h-7 flex-1 rounded-full border border-black/10 bg-white px-3 text-[11px] leading-7 text-[#8696a0] dark:border-white/5 dark:bg-[#2a3942]">Message</span>
            <span className="grid size-7 place-items-center rounded-full bg-[#25D366]">
              <svg viewBox="0 0 16 16" className="size-3.5 fill-white"><path d="M8 10.5A2.5 2.5 0 0 0 10.5 8V4a2.5 2.5 0 0 0-5 0v4A2.5 2.5 0 0 0 8 10.5Zm4-2.5a.75.75 0 0 0-1.5 0 2.5 2.5 0 0 1-5 0 .75.75 0 0 0-1.5 0 4 4 0 0 0 3.25 3.93V13.5h1.5v-1.57A4 4 0 0 0 12 8Z" /></svg>
            </span>
          </div>
          <span aria-hidden="true" className="absolute bottom-1.5 start-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-black/80 dark:bg-white/70" />
        </div>
      </div>
    </div>
  );
}

export function CampaignsPage() {
  const { workspace } = useAuth();
  const { t } = useLanguage();
  if (!workspace) return null;
  if (workspace.role !== "owner" && workspace.role !== "admin") {
    return (
      <EmptyState
        icon={Lock}
        title={t(
          "Campaigns are managed by workspace admins.",
          "يدير الحملات مسؤولو مساحة العمل.",
        )}
      />
    );
  }
  return (
    <CampaignWorkspace
      key={workspace.storeId}
      storeId={workspace.storeId}
      storeName={workspace.storeName}
    />
  );
}

function CampaignWorkspace(
  { storeId, storeName }: { storeId: string; storeName: string },
) {
  const { t, isArabic: ar } = useLanguage();
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<View>("list");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [signup, setSignup] = useState<CampaignSignupConfig | null>(null);
  const [coexistence, setCoexistence] = useState(true);
  const [draft, setDraft] = useState<Draft>(blank);
  const [step, setStep] = useState(1);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [exact, setExact] = useState(false);
  const [audience, setAudience] = useState("");
  const [timing, setTiming] = useState("now");
  const [sendDate, setSendDate] = useState("");
  const [sendClock, setSendClock] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [results, setResults] = useState<Results | null>(null);
  const [resultPage, setResultPage] = useState(0);
  const [resultFilter, setResultFilter] = useState("all");
  const [contactPage, setContactPage] = useState(0);
  const [query, setQuery] = useState("");
  const [listQuery, setListQuery] = useState("");
  const [listFilter, setListFilter] = useState("all");
  const [contactFilter, setContactFilter] = useState("all");
  const [rows, setRows] = useState<ContactRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [source, setSource] = useState("");
  const [consentDate, setConsentDate] = useState("");
  const [consent, setConsent] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [tagging, setTagging] = useState<Person | null>(null);
  const [tagText, setTagText] = useState("");
  const [optingOut, setOptingOut] = useState<Person | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [tpl, setTpl] = useState({
    name: "",
    displayName: "",
    language: "ar",
    header: "",
    text: "",
    link: "",
    linkLabel: "",
    optOut: true,
    examples: "",
  });
  const time = sendDate && sendClock ? `${sendDate}T${sendClock}` : "";
  const call = useCallback(
    async <T,>(
      action: string,
      body: Record<string, unknown> = {},
    ): Promise<T> => {
      if (!supabase) throw new Error("campaign_unavailable");
      const { data, error } = await supabase.functions.invoke(
        "whatsapp-campaigns",
        { body: { action, storeId, ...body } },
      );
      if (error) {
        const response = error.context;
        let code = "";
        if (response instanceof Response) {
          try {
            code = (await response.clone().json())?.error;
          } catch {}
        }
        throw new Error(code || "campaign_unavailable");
      }
      return data as T;
    },
    [storeId],
  );
  const load = useCallback(
    async () =>
      setData(await call<Overview>("overview", { page: contactPage })),
    [call, contactPage],
  );
  useEffect(() => {
    let current = true;
    call<Overview>("overview", { page: contactPage }).then((value) => {
      if (current) setData(value);
    }).catch(() => {
      if (current) setError("campaign_unavailable");
    });
    return () => {
      current = false;
    };
  }, [call, contactPage]);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "campaign_unavailable");
    } finally {
      setBusy(false);
    }
  };
  const messages: Record<string, [string, string]> = {
    campaign_unavailable: [
      "Couldn’t load campaigns. Try again.",
      "تعذّر تحميل الحملات. حاول مرة أخرى.",
    ],
    invalid_file: [
      "Choose a CSV or Excel file with phone and name columns.",
      "اختر ملف CSV أو Excel يحتوي على عمودي رقم الجوال والاسم.",
    ],
    invalid_consent: [
      "Enter a valid consent date and source and confirm permission.",
      "أدخل تاريخ ومصدر الموافقة وأكّد الإذن.",
    ],
    marketing_balance_required: [
      "There isn’t enough marketing balance for this send.",
      "رصيد التسويق غير كافٍ لهذا الإرسال.",
    ],
    campaign_live_disabled: [
      "Campaign sending is disabled for this environment.",
      "إرسال الحملات متوقف في هذه البيئة.",
    ],
    review_changed: [
      "Campaign details changed. Review the latest quote.",
      "تغيرت تفاصيل الحملة. راجع التقدير الجديد.",
    ],
    sender_unavailable: [
      "Connect an eligible sender before scheduling.",
      "اربط رقم إرسال مؤهلًا قبل الجدولة.",
    ],
    signup_unavailable: [
      "Meta number setup could not start. Try again.",
      "تعذّر بدء إعداد الرقم في ميتا. حاول مرة أخرى.",
    ],
    signup_incomplete: [
      "Meta number setup did not finish. Start again when you're ready.",
      "لم يكتمل إعداد الرقم في ميتا. ابدأ من جديد عندما تكون جاهزًا.",
    ],
    signup_rate_limited: [
      "Wait a few minutes before starting another connection.",
      "انتظر بضع دقائق قبل بدء عملية ربط أخرى.",
    ],
    template_not_approved: [
      "Choose an approved, supported marketing template.",
      "اختر قالبًا تسويقيًا معتمدًا ومدعومًا.",
    ],
    campaign_quote_unavailable: [
      "Current cost or sending capacity is unavailable.",
      "التكلفة الحالية أو سعة الإرسال غير متوفرة.",
    ],
    invalid_audience_size: [
      "Use between 1 and 5,000 eligible Saudi mobile numbers.",
      "استخدم من 1 إلى 5000 رقم جوال سعودي مؤهل.",
    ],
    invalid_send_time: [
      "Choose a future send time in Riyadh.",
      "اختر وقت إرسال مستقبليًا بتوقيت الرياض.",
    ],
    invalid_contact: [
      "Enter a valid Saudi mobile number.",
      "أدخل رقم جوال سعودي صحيحًا.",
    ],
    template_examples_required: [
      "Enter one example for each variable.",
      "أدخل مثالًا لكل متغير.",
    ],
    template_invalid: [
      "Enter a valid template name and message.",
      "أدخل اسم قالب ورسالة صالحين.",
    ],
    provider_receipt_unknown: [
      "Check Meta before submitting this template again.",
      "تحقق في ميتا قبل إعادة تقديم القالب.",
    ],
  };
  const label = (code: string) =>
    messages[code] ? t(...messages[code]) : t(
      "Couldn’t complete this action. Refresh and try again.",
      "تعذّر إتمام العملية. حدّث الصفحة وحاول مرة أخرى.",
    );
  const selected = data?.templates.find((x) => x.meta_id === draft.template_id);
  const editable = selected?.components.find((c) => c.type === "BODY")?.text ??
    "";
  const slots = [
    ...new Set(
      [...editable.matchAll(/{{\s*(\d+)\s*}}/g)].map((m) => Number(m[1])),
    ),
  ].sort((a, b) => a - b);
  const sample = (k: number) => {
    const value = draft.variables[k - 1];
    return value === "{name}" ? t("Omar", "عمر") : value || null;
  };
  const templateName = (x?: Template) => x ? x.display_name || x.name : "—";
  const buttonsOf = (x?: Template) =>
    x?.components.find((c) => c.type === "BUTTONS")?.buttons?.map((b) =>
      b.text
    ) ?? [];
  const openDraft = (next: Draft) => {
    setDraft({ ...next });
    setStep(1);
    setExact(next.audience !== null);
    setAudience(next.audience?.join("\n") ?? "");
    setQuote(null);
    setConfirmed(false);
    setTiming("now");
    setSendDate("");
    setSendClock("");
    setError("");
    setTab("builder");
  };
  const save = async () => {
    const next = await call<{ id: string }>("draft", {
      id: draft.id,
      name: draft.name,
      templateId: draft.template_id,
      variables: draft.variables,
      language: draft.reply_language,
      audience: exact
        ? audience.split(/[\n,]+/).map((v) => v.trim()).filter(Boolean)
        : null,
    });
    setDraft((value) => ({ ...value, id: next.id }));
    return next.id;
  };
  const review = async () => {
    const id = await save();
    setQuote(await call<Quote>("quote", { id }));
    setConfirmed(false);
    setStep(4);
  };
  const result = async (id: string) => {
    setResults(await call<Results>("results", { id }));
    setResultPage(0);
    setResultFilter("all");
    setTab("results");
  };
  const act = (a: Action, id: string) =>
    void run(async () => {
      await call(a, { id });
      await load();
      if (tab === "results") await result(id);
    });
  const actions = (c: Draft): Action[] =>
    (["pause", "resume", "cancel"] as const).filter((a) =>
      a === "pause"
        ? ["SCHEDULED", "SENDING"].includes(c.status ?? "")
        : a === "resume"
        ? c.status === "PAUSED"
        : ["DRAFT", "SCHEDULED", "SENDING", "PAUSED"].includes(c.status ?? "")
    );
  const actionLabel = (a: Action) =>
    a === "pause"
      ? t("Pause", "إيقاف مؤقت")
      : a === "resume"
      ? t("Resume", "استئناف")
      : t("Cancel campaign", "إلغاء الحملة");
  const actionIcon = { pause: Pause, resume: Play, cancel: XCircle };
  const resetImport = () => {
    setRows([]);
    setSummary(null);
    setFileName("");
    setConsent(false);
  };

  const campaigns = useMemo(() => {
    const list = data?.campaigns ?? [];
    const q = listQuery.trim().toLowerCase();
    return list.filter((c) =>
      (listFilter === "all" ||
        (listFilter === "active" && ACTIVE.includes(c.status ?? "")) ||
        (listFilter === "draft" && c.status === "DRAFT") ||
        (listFilter === "done" && DONE.includes(c.status ?? "")) ||
        (listFilter === "ended" && ENDED.includes(c.status ?? ""))) &&
      (!q || c.name.toLowerCase().includes(q) ||
        templateName(data?.templates.find((x) => x.meta_id === c.template_id))
          .toLowerCase().includes(q))
    );
  }, [data, listFilter, listQuery]);
  const counts = useMemo(() => {
    const list = data?.campaigns ?? [];
    return {
      all: list.length,
      active: list.filter((c) => ACTIVE.includes(c.status ?? "")).length,
      draft: list.filter((c) => c.status === "DRAFT").length,
      done: list.filter((c) => DONE.includes(c.status ?? "")).length,
      ended: list.filter((c) => ENDED.includes(c.status ?? "")).length,
    };
  }, [data]);
  const people = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.contacts ?? []).filter((p) => {
      const out = data?.opted.includes(p.phone);
      return (contactFilter === "all" ||
        (contactFilter === "out" ? out : !out)) &&
        (!q || [p.name, p.phone, ...p.tags].join(" ").toLowerCase().includes(q));
    });
  }, [data, query, contactFilter]);
  const optedOnPage = (data?.contacts ?? []).filter((p) =>
    data?.opted.includes(p.phone)
  ).length;
  const contactCount = data
    ? data.contacts.length === 100
      ? `${contactPage * 100 + 100}+`
      : String(contactPage * 100 + data.contacts.length)
    : "—";

  const sender = data?.sender
    ? (
      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs">
        <span
          aria-hidden="true"
          className={cn(
            "size-2 rounded-full",
            data.sender.qualityHold
              ? "bg-review"
              : data.sender.enabled
              ? "bg-eligible"
              : "bg-muted-foreground/50",
          )}
        />
        <span className="text-muted-foreground">
          {t("Sending from", "الإرسال من")}
        </span>
        <bdi className="font-medium">{data.sender.number}</bdi>
      </span>
    )
    : (
      <span className="inline-flex items-center gap-2 rounded-full border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground">
        <span aria-hidden="true" className="size-2 rounded-full bg-muted-foreground/40" />
        {t("No sending number yet", "لا يوجد رقم إرسال بعد")}
      </span>
    );

  const steps = [
    t("Name & message", "الاسم والرسالة"),
    t("Recipients", "المستلمون"),
    t("Send time", "وقت الإرسال"),
    t("Review & send", "المراجعة والإرسال"),
  ];
  const audienceCount = audience.split(/[\n,]+/).map((v) => v.trim()).filter(
    Boolean,
  ).length;
  const stepSummary = [
    `${draft.name || "—"} · ${templateName(selected)}`,
    exact
      ? t(`${audienceCount} specific numbers`, `${audienceCount} رقم محدد`)
      : t("All contacts with consent", "كل جهات الاتصال التي وافقت"),
    timing === "now"
      ? t("Send right after confirmation", "الإرسال فور التأكيد")
      : time
      ? `${Riyadh(`${time}:00+03:00`, ar)} · ${t("Riyadh", "الرياض")}`
      : "—",
  ];
  const canContinue = !busy &&
    !(step === 1 &&
      (!draft.name.trim() || !selected?.selectable ||
        slots.some((k) => !draft.variables[k - 1]?.trim()))) &&
    !(step === 2 && exact && !audience.trim()) &&
    !(step === 3 && timing === "later" && !time);
  const canSend = !busy && confirmed && !!quote?.enabled && !!quote.count &&
    quote.estimate !== null && quote.available !== null &&
    quote.estimate <= quote.available && quote.capacity !== null;
  const sendBlocker = !quote
    ? ""
    : !quote.enabled
    ? t(
      "Sending is off for this number, so this campaign can be reviewed but not sent yet.",
      "الإرسال متوقف لهذا الرقم، لذا يمكن مراجعة الحملة دون إرسالها الآن.",
    )
    : !quote.count
    ? t("No eligible recipients.", "لا يوجد مستلمون مؤهلون.")
    : quote.estimate === null || quote.capacity === null
    ? t(
      "Cost or sending capacity isn’t available yet.",
      "التكلفة أو سعة الإرسال غير متوفرة بعد.",
    )
    : quote.available === null || quote.estimate > quote.available
    ? t(
      "Your marketing balance doesn’t cover this campaign.",
      "رصيد التسويق لا يغطي هذه الحملة.",
    )
    : "";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {tab !== "builder" && tab !== "results" && (
        <PageHeader
          icon={Megaphone}
          title={t("WhatsApp Campaigns", "حملات واتساب")}
          meta={sender}
          actions={
            <Button onClick={() => openDraft(blank())}>
              <Plus className="size-4" />
              {t("Create campaign", "إنشاء حملة")}
            </Button>
          }
          helpId="campaigns"
          help={t(
            "Pick an approved WhatsApp message, choose who gets it and when, and Reload sends it within Meta’s daily limit. People who opt out are never messaged again.",
            "اختر رسالة واتساب معتمدة، وحدد من يستلمها ومتى، وريلود يرسلها ضمن الحد اليومي لميتا. من يلغي اشتراكه لا تصله رسائل بعد ذلك.",
          )}
        >
          {t("Send offers and track their results in one place. ", "أرسل العروض وتابع نتائجها في مكان واحد. ")}
          <Key>{t("Replies land in your Inbox.", "الردود تصل إلى صندوق المحادثات.")}</Key>
        </PageHeader>
      )}

      {data?.signup?.allowed && !data.sender && tab === "list" && (
        <section className={cn(card, "flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6")}>
          <div className="max-w-xl">
            <h2 className="text-[15px] font-semibold">
              {t("Send from your own WhatsApp number", "أرسل من رقم واتساب الخاص بك")}
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {data.signup.pending
                ? t(
                  "Your number is pending review. Campaign sending stays off until it is approved.",
                  "رقمك قيد المراجعة. يبقى إرسال الحملات متوقفًا حتى تتم الموافقة عليه.",
                )
                : t(
                  "Connect your business number through Meta. Customers see your name, not Reload’s.",
                  "اربط رقم نشاطك عبر ميتا. يرى العملاء اسمك وليس اسم ريلود.",
                )}
            </p>
          </div>
          {!data.signup.pending && (
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-foreground"
                  checked={coexistence}
                  onChange={(event) => setCoexistence(event.target.checked)}
                />
                {t(
                  "Keep using the WhatsApp Business app",
                  "متابعة استخدام تطبيق واتساب للأعمال",
                )}
              </label>
              {signup
                ? (
                  <Button
                    disabled={busy}
                    onClick={() => {
                      const config = signup;
                      setSignup(null);
                      void run(async () => {
                        const details = await requestCampaignNumber(
                          config,
                          coexistence,
                        );
                        await call("signup_finish", details);
                        await load();
                        setNotice(
                          t(
                            "Number submitted for review.",
                            "تم تقديم الرقم للمراجعة.",
                          ),
                        );
                      });
                    }}
                  >
                    {t("Continue to Meta", "المتابعة إلى ميتا")}
                  </Button>
                )
                : (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await prepareCampaignSignup();
                        setSignup(
                          await call<CampaignSignupConfig>("signup_start"),
                        );
                      })}
                  >
                    {t("Connect your number", "اربط رقمك")}
                  </Button>
                )}
            </div>
          )}
        </section>
      )}

      {(tab === "list" || tab === "contacts" || tab === "templates") && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <nav aria-label={t("Campaign sections", "أقسام الحملات")} className="-mb-px flex gap-1">
            {([
              ["list", t("Campaigns", "الحملات"), data ? counts.all : null],
              ["contacts", t("Contacts", "جهات الاتصال"), data ? contactCount : null],
              ["templates", t("Messages", "الرسائل"), data?.templates.length ?? null],
            ] as const).map(([id, name, count]) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => {
                  setTab(id);
                  setError("");
                }}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 border-b-2 px-3 text-sm font-medium transition-colors duration-200",
                  tab === id
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {name}
                {count !== null && (
                  <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
                )}
              </button>
            ))}
          </nav>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void run(load)}
            aria-label={t("Refresh", "تحديث")}
          >
            <RefreshCw className={cn("size-4", busy && "animate-spin")} />
          </Button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {label(error)}
        </p>
      )}
      {notice && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-eligible/30 bg-eligible-muted p-3 text-sm text-eligible">
          <Check className="mt-0.5 size-4 shrink-0" />
          {notice}
        </p>
      )}
      {!data && !error && (
        <div role="status" className="space-y-3" aria-label={t("Loading campaigns…", "جارٍ تحميل الحملات…")}>
          {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-muted/60" />)}
        </div>
      )}
      {!data && error && (
        <div className={card}>
          <EmptyState
            icon={CircleAlert}
            title={t("Campaigns couldn’t load", "تعذّر تحميل الحملات")}
            text={t(
              "Check your connection and try again. If it keeps happening, the campaigns service may still be starting.",
              "تحقق من اتصالك وحاول مرة أخرى. إن تكرر ذلك فقد تكون خدمة الحملات قيد التشغيل.",
            )}
          />
          <div className="flex justify-center pb-8">
            <Button variant="outline" disabled={busy} onClick={() => void run(load)}>
              <RefreshCw className="size-4" />
              {t("Try again", "حاول مرة أخرى")}
            </Button>
          </div>
        </div>
      )}
      {data && !data.live && tab !== "results" && (
        <p className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          {t(
            "Sending is off for now. You can import contacts, prepare messages and save drafts.",
            "الإرسال متوقف حاليًا. يمكنك استيراد جهات الاتصال وتجهيز الرسائل وحفظ المسودات.",
          )}
        </p>
      )}

      {/* Campaigns list */}
      {tab === "list" && data && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={listQuery}
                onChange={(e) => setListQuery(e.target.value)}
                placeholder={t("Search campaigns or messages", "ابحث في الحملات أو الرسائل")}
                aria-label={t("Search campaigns", "البحث في الحملات")}
                className="ps-9"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([
                ["all", t("All", "الكل")],
                ["active", t("Active", "نشطة")],
                ["draft", t("Drafts", "المسودات")],
                ["done", t("Completed", "مكتملة")],
                ["ended", t("Stopped", "متوقفة")],
              ] as const).map(([id, name]) => (
                <FilterChip
                  key={id}
                  active={listFilter === id}
                  onClick={() => setListFilter(id)}
                  count={counts[id]}
                >
                  {name}
                </FilterChip>
              ))}
            </div>
          </div>
          <div className={card}>
            {data.campaigns.length === 0
              ? (
                <div className="pb-8">
                  <EmptyState
                    icon={Megaphone}
                    title={t("No campaigns yet", "لا توجد حملات بعد")}
                    text={t(
                      "Import your contacts, pick an approved message and send your first campaign.",
                      "استورد جهات الاتصال، واختر رسالة معتمدة، وأرسل حملتك الأولى.",
                    )}
                  />
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="outline" onClick={() => setTab("contacts")}>
                      <Users className="size-4" />
                      {t("Import contacts", "استيراد جهات الاتصال")}
                    </Button>
                    <Button onClick={() => openDraft(blank())}>
                      <Plus className="size-4" />
                      {t("Create campaign", "إنشاء حملة")}
                    </Button>
                  </div>
                </div>
              )
              : campaigns.length === 0
              ? (
                <EmptyState
                  icon={Search}
                  title={t("No campaigns match", "لا توجد حملات مطابقة")}
                  text={t("Try another search or filter.", "جرّب بحثًا أو تصفية مختلفة.")}
                />
              )
              : (
                <>
                  <div className="hidden grid-cols-[minmax(0,1.6fr)_9rem_minmax(0,1fr)_11rem] gap-4 border-b border-border px-5 py-2.5 text-xs font-medium text-muted-foreground md:grid">
                    <span>{t("Campaign", "الحملة")}</span>
                    <span>{t("Status", "الحالة")}</span>
                    <span>{t("Send time (Riyadh)", "وقت الإرسال (الرياض)")}</span>
                    <span className="sr-only">{t("Actions", "الإجراءات")}</span>
                  </div>
                  <ul className="divide-y divide-border">
                    {campaigns.map((c) => {
                      const more = actions(c);
                      return (
                        <li
                          key={c.id}
                          className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1.6fr)_9rem_minmax(0,1fr)_11rem] md:items-center md:gap-4"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{c.name}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {templateName(data.templates.find((x) => x.meta_id === c.template_id))}
                            </p>
                          </div>
                          <div className="flex flex-col items-start gap-1">
                            <Pill value={c.status} ar={ar} />
                            {c.pause_reason && (
                              <span className="text-[11px] text-muted-foreground">
                                {t("Needs a check", "تحتاج مراجعة")}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {c.scheduled_at ? Riyadh(c.scheduled_at, ar) : "—"}
                          </p>
                          <div className="flex items-center gap-1 md:justify-end">
                            {c.status === "DRAFT"
                              ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    openDraft({ ...c, template_id: c.template_id ?? "" })}
                                >
                                  {t("Continue draft", "متابعة المسودة")}
                                </Button>
                              )
                              : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={busy}
                                  onClick={() => void run(() => result(c.id!))}
                                >
                                  {t("View results", "عرض النتائج")}
                                </Button>
                              )}
                            {more.length > 0 && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={busy}
                                    aria-label={t("More actions", "إجراءات أخرى")}
                                  >
                                    <MoreHorizontal className="size-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {more.map((a) => {
                                    const Icon = actionIcon[a];
                                    return (
                                      <DropdownMenuItem
                                        key={a}
                                        variant={a === "cancel" ? "destructive" : undefined}
                                        onSelect={() =>
                                          a === "cancel" ? setCancelling(c.id!) : act(a, c.id!)}
                                      >
                                        <Icon className="size-4" />
                                        {actionLabel(a)}
                                      </DropdownMenuItem>
                                    );
                                  })}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
          </div>
        </section>
      )}

      {/* Builder */}
      {tab === "builder" && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="icon"
                aria-label={t("Back to campaigns", "العودة إلى الحملات")}
                onClick={() => {
                  setTab("list");
                  void run(load);
                }}
              >
                <ArrowLeft className="size-4 rtl:rotate-180" />
              </Button>
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight">
                  {draft.id ? t("Edit campaign", "تعديل الحملة") : t("Create campaign", "إنشاء حملة")}
                </h1>
                <p className="text-xs text-muted-foreground">
                  {draft.id
                    ? <span className="inline-flex items-center gap-1"><Check className="size-3 text-eligible" />{t("Saved as a draft", "محفوظة كمسودة")}</span>
                    : t("Saved as a draft when you continue", "تُحفظ كمسودة عند المتابعة")}
                </p>
              </div>
            </div>
            {sender}
          </div>

          <ol className="flex flex-wrap gap-x-1 gap-y-2">
            {steps.map((title, i) => {
              const n = i + 1;
              const done = n < step;
              return (
                <li key={title} className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!done || busy}
                    onClick={() => setStep(n)}
                    aria-current={step === n ? "step" : undefined}
                    className={cn(
                      "inline-flex h-8 items-center gap-2 rounded-full px-3 text-xs font-medium transition-colors duration-200",
                      step === n
                        ? "bg-brand-accent-soft text-brand-accent"
                        : done
                        ? "text-foreground hover:bg-muted"
                        : "text-muted-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-5 place-items-center rounded-full text-[10px]",
                        step === n
                          ? "bg-brand-accent text-white"
                          : done
                          ? "bg-eligible-muted text-eligible"
                          : "border border-border",
                      )}
                    >
                      {done ? <Check className="size-3" /> : n}
                    </span>
                    {title}
                  </button>
                  {n < 4 && <span aria-hidden="true" className="hidden h-px w-4 bg-border sm:block" />}
                </li>
              );
            })}
          </ol>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-3">
              {steps.slice(0, step - 1).map((title, i) => (
                <div key={title} className={cn(card, "flex items-center gap-3 px-4 py-3")}>
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-eligible-muted text-eligible">
                    <Check className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-muted-foreground">{title}</p>
                    <p className="truncate text-sm font-medium">{stepSummary[i]}</p>
                  </div>
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => setStep(i + 1)}>
                    {t("Edit", "تعديل")}
                  </Button>
                </div>
              ))}

              <div className={cn(card, "space-y-5 p-5 sm:p-6")}>
                {step === 1 && (
                  <>
                    <div>
                      <h2 className="text-lg font-semibold">{t("Name & message", "الاسم والرسالة")}</h2>
                      <p className="text-sm text-muted-foreground">
                        {t(
                          "Only messages Meta has approved can be sent.",
                          "لا يمكن إرسال إلا الرسائل التي اعتمدتها ميتا.",
                        )}
                      </p>
                    </div>
                    <Field
                      label={t("Campaign name", "اسم الحملة")}
                      hint={t("Just for you. Customers won’t see it.", "لك فقط. لن يراه العملاء.")}
                    >
                      <Input
                        value={draft.name}
                        maxLength={120}
                        placeholder={t("Weekend offer", "عرض نهاية الأسبوع")}
                        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      />
                    </Field>
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{t("Message", "الرسالة")}</span>
                        <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setTemplateOpen(true)}>
                          <Plus className="size-3.5" />
                          {t("Create new message", "إنشاء رسالة جديدة")}
                        </Button>
                      </div>
                      {data?.templates.length
                        ? (
                          <div role="radiogroup" aria-label={t("Message", "الرسالة")} className="grid gap-2">
                            {data.templates.map((x) => {
                              const active = x.meta_id === draft.template_id;
                              const body = x.components.find((c) => c.type === "BODY")?.text ?? "";
                              return (
                                <button
                                  key={x.meta_id}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  disabled={!x.selectable}
                                  onClick={() =>
                                    setDraft({
                                      ...draft,
                                      template_id: x.meta_id,
                                      variables: [],
                                      reply_language: x.language.startsWith("ar") ? "ar" : "en",
                                    })}
                                  className={cn(
                                    "rounded-xl border p-3.5 text-start transition-colors duration-200",
                                    active
                                      ? "border-brand-accent bg-brand-accent-soft/40 ring-1 ring-brand-accent"
                                      : "border-border hover:border-foreground/30",
                                    !x.selectable && "cursor-not-allowed opacity-60 hover:border-border",
                                  )}
                                >
                                  <span className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-medium">{templateName(x)}</span>
                                    <span className="flex items-center gap-2">
                                      <span className="text-[11px] uppercase text-muted-foreground">{x.language}</span>
                                      <Pill value={x.status} ar={ar} />
                                    </span>
                                  </span>
                                  {body && (
                                    <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground" dir={x.language.startsWith("ar") ? "rtl" : "ltr"}>
                                      {body}
                                    </span>
                                  )}
                                  {!x.selectable && x.status === "APPROVED" && (
                                    <span className="mt-1 block text-[11px] text-muted-foreground">
                                      {t("Not a supported marketing message for this number.", "ليست رسالة تسويقية مدعومة لهذا الرقم.")}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )
                        : (
                          <div className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                            {t("No messages yet. Create one and send it to Meta for approval.", "لا توجد رسائل بعد. أنشئ رسالة وأرسلها إلى ميتا للاعتماد.")}
                          </div>
                        )}
                    </div>
                    {slots.length > 0 && (
                      <div className="space-y-3 rounded-xl bg-muted/40 p-4">
                        <div>
                          <p className="text-sm font-medium">{t("Personalization", "التخصيص")}</p>
                          <p className="text-xs text-muted-foreground">
                            {t("Type {name} to use each contact’s name.", "اكتب {name} لاستخدام اسم كل جهة اتصال.")}
                          </p>
                        </div>
                        {slots.map((k) => (
                          <div key={k} className="grid items-center gap-2 sm:grid-cols-[6rem_minmax(0,1fr)_auto]">
                            <code className="text-xs text-brand-accent">{`{{${k}}}`}</code>
                            <Input
                              value={draft.variables[k - 1] ?? ""}
                              maxLength={120}
                              aria-label={t(`Value for {{${k}}}`, `قيمة {{${k}}}`)}
                              onChange={(e) => {
                                const values = [...draft.variables];
                                values[k - 1] = e.target.value;
                                setDraft({ ...draft, variables: values });
                              }}
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                const values = [...draft.variables];
                                values[k - 1] = "{name}";
                                setDraft({ ...draft, variables: values });
                              }}
                            >
                              {t("Use name", "استخدم الاسم")}
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {step === 2 && (
                  <>
                    <div>
                      <h2 className="text-lg font-semibold">{t("Recipients", "المستلمون")}</h2>
                      <p className="text-sm text-muted-foreground">
                        {t(
                          "Only contacts with recorded consent who haven’t opted out receive it.",
                          "تصل فقط لجهات الاتصال التي سُجلت موافقتها ولم تلغِ اشتراكها.",
                        )}
                      </p>
                    </div>
                    <Segmented
                      label={t("Audience", "الجمهور")}
                      value={exact ? "selected" : "all"}
                      onChange={(v) => setExact(v === "selected")}
                      options={[
                        { value: "all", label: t("All contacts", "كل جهات الاتصال"), icon: Users },
                        { value: "selected", label: t("Specific numbers", "أرقام محددة"), icon: FileSpreadsheet },
                      ]}
                    />
                    {exact
                      ? (
                        <Field
                          label={t("Numbers, one per line", "الأرقام، رقم في كل سطر")}
                          hint={t(
                            "Numbers must already be in your contacts with consent. 05… numbers are converted to +9665….",
                            "يجب أن تكون الأرقام ضمن جهات الاتصال مع موافقة مسجلة. تُحوَّل الأرقام 05… إلى ‎+9665….",
                          )}
                        >
                          <Textarea
                            dir="ltr"
                            rows={6}
                            value={audience}
                            maxLength={100000}
                            placeholder={"0551234567\n0559876543"}
                            onChange={(e) => setAudience(e.target.value)}
                          />
                          {audienceCount > 0 && (
                            <span className="text-xs font-normal text-muted-foreground">
                              {t(`${audienceCount} numbers entered`, `${audienceCount} رقم مدخل`)}
                            </span>
                          )}
                        </Field>
                      )
                      : (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
                          <div className="flex items-center gap-3">
                            <span className="grid size-9 place-items-center rounded-lg bg-muted"><Users className="size-4" /></span>
                            <div>
                              <p className="font-medium tabular-nums">
                                {t(`${contactCount} contacts`, `${contactCount} جهة اتصال`)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {t("Opted-out contacts are left out automatically.", "يتم استبعاد من ألغى اشتراكه تلقائيًا.")}
                              </p>
                            </div>
                          </div>
                          <Button variant="outline" size="sm" onClick={() => { resetImport(); setImportOpen(true); }}>
                            <Upload className="size-4" />
                            {t("Import more", "استيراد المزيد")}
                          </Button>
                        </div>
                      )}
                  </>
                )}

                {step === 3 && (
                  <>
                    <div>
                      <h2 className="text-lg font-semibold">{t("Send time", "وقت الإرسال")}</h2>
                      <p className="text-sm text-muted-foreground">
                        {t("Send right away, or pick a time that suits your customers.", "أرسل الآن، أو اختر وقتًا يناسب عملاءك.")}
                      </p>
                    </div>
                    <div role="radiogroup" aria-label={t("Send time", "وقت الإرسال")} className="grid gap-3 sm:grid-cols-2">
                      {([
                        ["now", Send, t("Send now", "إرسال الآن"), t("Starts right after your final confirmation.", "تبدأ فور تأكيدك النهائي.")],
                        ["later", CalendarClock, t("Schedule", "جدولة"), t("Pick the date and time in Riyadh time.", "اختر التاريخ والوقت بتوقيت الرياض.")],
                      ] as const).map(([value, Icon, title, text]) => (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={timing === value}
                          onClick={() => setTiming(value)}
                          className={cn(
                            "flex gap-3 rounded-xl border p-4 text-start transition-colors duration-200",
                            timing === value
                              ? "border-brand-accent bg-brand-accent-soft/40 ring-1 ring-brand-accent"
                              : "border-border hover:border-foreground/30",
                          )}
                        >
                          <Icon className={cn("mt-0.5 size-4 shrink-0", timing === value ? "text-brand-accent" : "text-muted-foreground")} />
                          <span>
                            <span className="block text-sm font-medium">{title}</span>
                            <span className="block text-xs leading-5 text-muted-foreground">{text}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                    {timing === "later" && (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label={t("Date", "التاريخ")}>
                            <Input type="date" min={riyadhToday()} value={sendDate} onChange={(e) => setSendDate(e.target.value)} />
                          </Field>
                          <Field label={t("Time", "الوقت")}>
                            <Input type="time" value={sendClock} onChange={(e) => setSendClock(e.target.value)} />
                          </Field>
                        </div>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Clock className="size-3.5" />
                          {t("Riyadh time (GMT+3)", "بتوقيت الرياض (GMT+3)")}
                        </p>
                        {time && (
                          <p className="flex items-start gap-2 rounded-xl bg-brand-accent-soft/60 p-3 text-sm text-brand-accent">
                            <CalendarClock className="mt-0.5 size-4 shrink-0" />
                            {t(
                              `Sends ${Riyadh(`${time}:00+03:00`, ar)} Riyadh time. You can pause or cancel it before then.`,
                              `تُرسل ${Riyadh(`${time}:00+03:00`, ar)} بتوقيت الرياض. يمكنك إيقافها أو إلغاؤها قبل ذلك.`,
                            )}
                          </p>
                        )}
                      </>
                    )}
                  </>
                )}

                {step === 4 && quote && (
                  <>
                    <div>
                      <h2 className="text-lg font-semibold">{t("Review & send", "المراجعة والإرسال")}</h2>
                      <p className="text-sm text-muted-foreground">
                        {t("Check the details. Nothing is sent until you confirm.", "راجع التفاصيل. لا يُرسل شيء حتى تؤكد.")}
                      </p>
                    </div>
                    <dl className="divide-y divide-border rounded-xl border border-border text-sm">
                      {([
                        [t("Campaign", "الحملة"), draft.name],
                        [t("Message", "الرسالة"), <span key="m" className="inline-flex items-center gap-2">{templateName(selected)} <Pill value={selected?.status} ar={ar} /></span>],
                        [t("Sender number", "رقم الإرسال"), data?.sender ? <bdi key="s">{data.sender.number}</bdi> : "—"],
                        [t("Send time", "وقت الإرسال"), timing === "now" ? t("Right after confirmation", "فور التأكيد") : `${Riyadh(`${time}:00+03:00`, ar)} · ${t("Riyadh", "الرياض")}`],
                      ] as const).map(([k, v]) => (
                        <div key={String(k)} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                          <dt className="text-muted-foreground">{k}</dt>
                          <dd className="font-medium">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Stat strong label={t("Eligible recipients", "المستلمون المؤهلون")} value={quote.count.toLocaleString("en-US")} />
                      <Stat label={t("Estimated cost", "التكلفة التقديرية")} value={price(quote.estimate, ar)} note={t("Meta bills the final amount", "ميتا تحدد المبلغ النهائي")} />
                      <Stat label={t("Marketing balance", "رصيد التسويق")} value={price(quote.available, ar)} />
                      <Stat
                        label={t("Sending capacity", "سعة الإرسال")}
                        value={quote.capacity === null ? "—" : quote.capacity.toLocaleString("en-US")}
                        note={t("per 24 hours", "خلال 24 ساعة")}
                      />
                    </dl>
                    {quote.capacity !== null && quote.count > quote.capacity && (
                      <p className="flex items-start gap-2 rounded-xl bg-review-muted p-3 text-sm text-review">
                        <Clock className="mt-0.5 size-4 shrink-0" />
                        {t(
                          "This list is bigger than today’s sending limit. The rest go out automatically as capacity frees up.",
                          "القائمة أكبر من حد الإرسال اليومي. يُرسل الباقي تلقائيًا عند توفر السعة.",
                        )}
                      </p>
                    )}
                    <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm">
                      <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-accent" />
                      <p className="leading-6">
                        <span className="font-medium">{t("Replies come to your Inbox.", "الردود تصل إلى صندوق المحادثات.")}</span>{" "}
                        <span className="text-muted-foreground">
                          {t(
                            "Each person who replies gets one short acknowledgement and your team is alerted. Replying “stop” opts them out.",
                            "كل من يرد يصله تأكيد قصير واحد ويُنبَّه فريقك. الرد بكلمة «إلغاء» يلغي اشتراكه.",
                          )}
                        </span>
                      </p>
                    </div>
                    {sendBlocker && (
                      <p className="flex items-start gap-2 text-sm text-muted-foreground">
                        <Info className="mt-0.5 size-4 shrink-0" />
                        {sendBlocker}
                      </p>
                    )}
                    <label className="flex items-start gap-2.5 rounded-xl border border-border p-3.5 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-foreground"
                        checked={confirmed}
                        onChange={(e) => setConfirmed(e.target.checked)}
                      />
                      {t(
                        "I’ve checked this campaign and its audience.",
                        "راجعت هذه الحملة وجمهورها.",
                      )}
                    </label>
                  </>
                )}

                <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-5">
                  {step > 1
                    ? (
                      <Button variant="outline" onClick={() => setStep(step - 1)} disabled={busy}>
                        <ArrowLeft className="size-4 rtl:rotate-180" />
                        {t("Back", "رجوع")}
                      </Button>
                    )
                    : (
                      <Button
                        variant="outline"
                        disabled={busy || !draft.name.trim()}
                        onClick={() =>
                          void run(async () => {
                            await save();
                            await load();
                            setNotice(t("Draft saved.", "تم حفظ المسودة."));
                          })}
                      >
                        {t("Save draft", "حفظ المسودة")}
                      </Button>
                    )}
                  {step < 4
                    ? (
                      <Button
                        disabled={!canContinue}
                        onClick={() => {
                          if (step === 3) void run(review);
                          else setStep(step + 1);
                        }}
                      >
                        {step === 3
                          ? t("Continue to review", "المتابعة للمراجعة")
                          : t("Continue", "متابعة")}
                        <ArrowRight className="size-4 rtl:rotate-180" />
                      </Button>
                    )
                    : (
                      <Button
                        disabled={!canSend}
                        onClick={() =>
                          void run(async () => {
                            if (!quote || !draft.id) return;
                            await call("schedule", {
                              id: draft.id,
                              confirmed: true,
                              now: timing === "now",
                              riyadhTime: time,
                              revision: quote.revision,
                              fingerprint: quote.fingerprint,
                              count: quote.count,
                              rate: quote.rate,
                            });
                            await load();
                            await result(draft.id);
                          })}
                      >
                        <Send className="size-4" />
                        {timing === "now"
                          ? t("Confirm & send", "تأكيد وإرسال")
                          : t("Schedule campaign", "جدولة الحملة")}
                      </Button>
                    )}
                </div>
              </div>

              {steps.slice(step).map((title, i) => (
                <div key={title} className="flex items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
                  <span className="grid size-6 place-items-center rounded-full border border-border text-[11px]">{step + i + 1}</span>
                  <span className="flex-1">{title}</span>
                  <Lock className="size-3.5" />
                </div>
              ))}
            </div>

            <aside className="space-y-2 lg:sticky lg:top-6 lg:self-start">
              <p className="text-sm font-medium">{t("Message preview", "معاينة الرسالة")}</p>
              <PhonePreview
                storeName={storeName}
                header={selected?.components.find((x) => x.type === "HEADER")?.text}
                body={editable}
                values={sample}
                buttons={buttonsOf(selected)}
                rtl={!!selected?.language.startsWith("ar")}
                empty={t("Choose a message to preview it here.", "اختر رسالة لمعاينتها هنا.")}
              />
              <p className="text-center text-[11px] leading-5 text-muted-foreground">
                {t("Shown with example values. Each customer sees their own details.", "تظهر بقيم توضيحية. كل عميل يرى بياناته.")}
              </p>
            </aside>
          </div>
        </section>
      )}

      {/* Messages (templates) */}
      {tab === "templates" && data && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-sm text-muted-foreground">
              {t(
                "Marketing messages need Meta’s approval before they can be sent. Review usually takes minutes but can take up to 24 hours.",
                "تحتاج الرسائل التسويقية إلى اعتماد ميتا قبل إرسالها. تستغرق المراجعة عادةً دقائق وقد تصل إلى 24 ساعة.",
              )}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={busy || !data.sender?.enabled}
                onClick={() =>
                  void run(async () => {
                    await call("sync");
                    await load();
                  })}
              >
                <RefreshCw className="size-4" />
                {t("Sync from Meta", "مزامنة من ميتا")}
              </Button>
              <Button onClick={() => setTemplateOpen(true)}>
                <Plus className="size-4" />
                {t("New message", "رسالة جديدة")}
              </Button>
            </div>
          </div>
          {data.templates.length === 0
            ? (
              <div className={card}>
                <EmptyState
                  icon={Megaphone}
                  title={t("No messages yet", "لا توجد رسائل بعد")}
                  text={t("Create a message and send it to Meta for approval.", "أنشئ رسالة وأرسلها إلى ميتا للاعتماد.")}
                />
              </div>
            )
            : (
              <ul className="grid gap-3 md:grid-cols-2">
                {data.templates.map((x) => {
                  const body = x.components.find((c) => c.type === "BODY")?.text ?? "";
                  return (
                    <li key={x.meta_id} className={cn(card, "flex flex-col gap-3 p-4")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{templateName(x)}</p>
                          <p className="truncate text-xs text-muted-foreground" dir="ltr">{x.name} · {x.language}</p>
                        </div>
                        <Pill value={x.status} ar={ar} />
                      </div>
                      {body && (
                        <p dir={x.language.startsWith("ar") ? "rtl" : "ltr"} className="line-clamp-3 rounded-lg bg-muted/50 p-3 text-xs leading-5">
                          {body}
                        </p>
                      )}
                      {buttonsOf(x).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {buttonsOf(x).map((b, i) => (
                            <span key={i} className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">{b}</span>
                          ))}
                        </div>
                      )}
                      {x.reason && (
                        <p className="flex items-start gap-1.5 text-xs text-destructive">
                          <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                          {x.reason}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
        </section>
      )}

      {/* Contacts */}
      {tab === "contacts" && data && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label={t("Search this page", "البحث في هذه الصفحة")}
                  placeholder={t("Search by name, number or tag", "ابحث بالاسم أو الرقم أو الوسم")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="ps-9"
                />
              </div>
              <div className="flex gap-1.5">
                <FilterChip active={contactFilter === "all"} onClick={() => setContactFilter("all")} count={data.contacts.length}>
                  {t("All", "الكل")}
                </FilterChip>
                <FilterChip active={contactFilter === "in"} onClick={() => setContactFilter("in")} count={data.contacts.length - optedOnPage}>
                  {t("Subscribed", "مشترك")}
                </FilterChip>
                <FilterChip active={contactFilter === "out"} onClick={() => setContactFilter("out")} count={optedOnPage}>
                  {t("Opted out", "ألغى الاشتراك")}
                </FilterChip>
              </div>
            </div>
            <Button onClick={() => { resetImport(); setImportOpen(true); }}>
              <Upload className="size-4" />
              {t("Import contacts", "استيراد جهات الاتصال")}
            </Button>
          </div>
          <div className={card}>
            {data.contacts.length === 0
              ? (
                <div className="pb-8">
                  <EmptyState
                    icon={Users}
                    title={t("No contacts yet", "لا توجد جهات اتصال بعد")}
                    text={t(
                      "Upload a CSV or Excel file with phone and name columns. You’ll confirm consent before anything is saved.",
                      "ارفع ملف CSV أو Excel يحتوي على عمودي الجوال والاسم. ستؤكد الموافقة قبل حفظ أي شيء.",
                    )}
                  />
                  <div className="flex justify-center">
                    <Button onClick={() => { resetImport(); setImportOpen(true); }}>
                      <Upload className="size-4" />
                      {t("Import contacts", "استيراد جهات الاتصال")}
                    </Button>
                  </div>
                </div>
              )
              : (
                <>
                  <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_8rem_minmax(0,1fr)_3rem] gap-4 border-b border-border px-5 py-2.5 text-xs font-medium text-muted-foreground md:grid">
                    <span>{t("Name", "الاسم")}</span>
                    <span>{t("Phone", "الجوال")}</span>
                    <span>{t("Marketing", "التسويق")}</span>
                    <span>{t("Tags", "الوسوم")}</span>
                    <span className="sr-only">{t("Actions", "الإجراءات")}</span>
                  </div>
                  {people.length === 0 && (
                    <EmptyState icon={Search} title={t("No contacts match", "لا توجد جهات اتصال مطابقة")} />
                  )}
                  <ul className="divide-y divide-border">
                    {people.map((p) => {
                      const out = data.opted.includes(p.phone);
                      return (
                        <li key={p.phone} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3 text-sm md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_8rem_minmax(0,1fr)_3rem]">
                          <div className="flex min-w-0 items-center gap-3">
                            <Initial name={p.name || p.phone} className="size-8 rounded-full text-xs" />
                            <div className="min-w-0">
                              <p className="truncate font-medium">{p.name || "—"}</p>
                              <bdi className="block text-xs text-muted-foreground md:hidden">{p.phone}</bdi>
                            </div>
                          </div>
                          <bdi className="hidden text-muted-foreground md:block">{p.phone}</bdi>
                          <span className="hidden md:block">
                            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium", out ? toneClass.bad : toneClass.good)}>
                              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                              {out ? t("Opted out", "ألغى الاشتراك") : t("Subscribed", "مشترك")}
                            </span>
                          </span>
                          <div className="hidden flex-wrap gap-1 md:flex">
                            {p.tags.length
                              ? p.tags.map((tag) => (
                                <span key={tag} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px]">{tag}</span>
                              ))
                              : <span className="text-muted-foreground">—</span>}
                          </div>
                          <div className="row-span-2 flex justify-end md:row-span-1">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" disabled={busy} aria-label={t("Contact actions", "إجراءات جهة الاتصال")}>
                                  <MoreHorizontal className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setTagText(p.tags.join(", "));
                                    setTagging(p);
                                  }}
                                >
                                  <Tags className="size-4" />
                                  {t("Edit tags", "تعديل الوسوم")}
                                </DropdownMenuItem>
                                {!out && (
                                  <DropdownMenuItem variant="destructive" onSelect={() => setOptingOut(p)}>
                                    <UserX className="size-4" />
                                    {t("Opt out", "إلغاء الاشتراك")}
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 md:hidden">
                            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium", out ? toneClass.bad : toneClass.good)}>
                              {out ? t("Opted out", "ألغى الاشتراك") : t("Subscribed", "مشترك")}
                            </span>
                            {p.tags.map((tag) => (
                              <span key={tag} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px]">{tag}</span>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3 text-xs text-muted-foreground">
                    <span>{t(`Page ${contactPage + 1}`, `صفحة ${contactPage + 1}`)}</span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={contactPage === 0} onClick={() => setContactPage((p) => p - 1)}>
                        {t("Previous", "السابق")}
                      </Button>
                      <Button variant="outline" size="sm" disabled={data.contacts.length < 100} onClick={() => setContactPage((p) => p + 1)}>
                        {t("Next", "التالي")}
                      </Button>
                    </div>
                  </div>
                </>
              )}
          </div>
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {t(
              "Opted-out contacts can’t be added back by import. Only the customer can opt back in.",
              "لا يمكن إعادة من ألغى اشتراكه عبر الاستيراد. العميل وحده يمكنه الاشتراك من جديد.",
            )}
          </p>
        </section>
      )}

      {/* Results */}
      {tab === "results" && results && (() => {
        const total = results.items.length;
        const c = results.counts;
        const items = results.items.filter((item) =>
          resultFilter === "all" ||
          (resultFilter === "replied" && item.reply) ||
          (resultFilter === "failed" && item.state === "FAILED")
        );
        const more = actions(results.campaign);
        return (
          <section className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("Back to campaigns", "العودة إلى الحملات")}
                  onClick={() => setTab("list")}
                >
                  <ArrowLeft className="size-4 rtl:rotate-180" />
                </Button>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl font-semibold tracking-tight">{results.campaign.name}</h1>
                    <Pill value={results.campaign.status} ar={ar} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {results.campaign.scheduled_at
                      ? `${Riyadh(results.campaign.scheduled_at, ar)} · ${t("Riyadh", "الرياض")}`
                      : t("Not scheduled", "غير مجدولة")}
                    {data?.sender && <> · <bdi>{data.sender.number}</bdi></>}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {more.map((a) => {
                  const Icon = actionIcon[a];
                  return (
                    <Button
                      key={a}
                      variant={a === "cancel" ? "ghost" : "outline"}
                      size="sm"
                      disabled={busy}
                      className={a === "cancel" ? "text-destructive hover:text-destructive" : undefined}
                      onClick={() => a === "cancel" ? setCancelling(results.campaign.id!) : act(a, results.campaign.id!)}
                    >
                      <Icon className="size-4" />
                      {actionLabel(a)}
                    </Button>
                  );
                })}
                <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(() => result(results.campaign.id!))}>
                  <RefreshCw className={cn("size-4", busy && "animate-spin")} />
                  {t("Refresh", "تحديث")}
                </Button>
                <Button asChild size="sm">
                  <Link href="/app/inbox">
                    {t(`View replies · ${c.replied ?? 0}`, `عرض الردود · ${c.replied ?? 0}`)}
                  </Link>
                </Button>
              </div>
            </div>

            {results.campaign.pause_reason && (
              <p className="flex items-start gap-2 rounded-xl bg-review-muted p-3 text-sm text-review">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                {results.campaign.pause_reason === "send_receipt_unknown"
                  ? t(
                    "A send is awaiting confirmation from Meta. It won’t be sent again automatically.",
                    "إحدى الرسائل بانتظار تأكيد ميتا ولن يُعاد إرسالها تلقائيًا.",
                  )
                  : t(
                    "Paused. Check the sending number, message or balance before resuming.",
                    "متوقفة. راجع رقم الإرسال أو الرسالة أو الرصيد قبل الاستئناف.",
                  )}
              </p>
            )}

            <div>
              <h2 className="mb-3 text-[15px] font-semibold">{t("Messaging performance", "أداء الرسائل")}</h2>
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {([
                  ["sent", t("Sent", "أُرسلت"), total, t("of recipients", "من المستلمين")],
                  ["delivered", t("Delivered", "تم التسليم"), c.sent, t("of sent", "من المرسلة")],
                  ["read", t("Read", "قُرئت"), c.delivered, t("of delivered", "من المسلّمة")],
                  ["replied", t("Replied", "ردّوا"), c.delivered, t("of delivered", "من المسلّمة")],
                ] as const).map(([key, title, base, of]) => (
                  <div key={key} className={cn(card, "p-4 sm:p-5")}>
                    <dt className="text-xs font-medium text-muted-foreground">{title}</dt>
                    <dd className="mt-2 font-display text-[28px] font-semibold leading-none tabular-nums tracking-tight">
                      {(c[key] ?? 0).toLocaleString("en-US")}
                    </dd>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {percent(c[key] ?? 0, base ?? 0)}% {of}
                    </p>
                  </div>
                ))}
              </dl>
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label={t("Total recipients", "إجمالي المستلمين")} value={total.toLocaleString("en-US")} />
                <Stat label={t("Failed", "فشلت")} value={(c.failed ?? 0).toLocaleString("en-US")} tone={c.failed ? "bad" : undefined} />
                <Stat label={t("Reply rate", "نسبة الرد")} value={`${percent(c.replied ?? 0, c.delivered ?? 0)}%`} />
                <Stat
                  label={t("Campaign cost", "تكلفة الحملة")}
                  value={price(results.actual, ar)}
                  note={results.actual === null ? t("Shown once Meta confirms", "تظهر بعد تأكيد ميتا") : t("Confirmed", "مؤكدة")}
                />
              </dl>
              {(c.read ?? 0) === 0 && (c.delivered ?? 0) > 0 && (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {t("Read counts only include people who have read receipts turned on.", "تشمل القراءة فقط من فعّل إشعارات القراءة.")}
                </p>
              )}
            </div>

            <div className={cn(card, "p-5 sm:p-6")}>
              <h2 className="mb-4 text-[15px] font-semibold">{t("Delivery funnel", "مراحل التسليم")}</h2>
              <div className="space-y-4">
                <BarRow label={t("Recipients", "المستلمون")} value={total} total={total} color="color-mix(in oklab, var(--muted-foreground) 40%, transparent)" />
                <BarRow label={t("Sent", "أُرسلت")} value={c.sent ?? 0} total={total} />
                <BarRow label={t("Delivered", "تم التسليم")} value={c.delivered ?? 0} total={total} color="var(--brand-accent)" />
                <BarRow label={t("Read", "قُرئت")} value={c.read ?? 0} total={total} color="color-mix(in oklab, var(--brand-accent) 55%, transparent)" />
                <BarRow label={t("Replied", "ردّوا")} value={c.replied ?? 0} total={total} color="var(--eligible)" />
              </div>
            </div>

            <div className={card}>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
                <h2 className="text-[15px] font-semibold">{t("Recipients", "المستلمون")}</h2>
                <div className="flex gap-1.5">
                  <FilterChip active={resultFilter === "all"} onClick={() => { setResultFilter("all"); setResultPage(0); }} count={total}>{t("All", "الكل")}</FilterChip>
                  <FilterChip active={resultFilter === "replied"} onClick={() => { setResultFilter("replied"); setResultPage(0); }} count={results.items.filter((i) => i.reply).length}>{t("Replied", "ردّوا")}</FilterChip>
                  <FilterChip active={resultFilter === "failed"} onClick={() => { setResultFilter("failed"); setResultPage(0); }} count={c.failed ?? 0}>{t("Failed", "فشلت")}</FilterChip>
                </div>
              </div>
              {items.length === 0
                ? <EmptyState icon={Users} title={t("Nobody here yet", "لا أحد هنا بعد")} />
                : (
                  <ul className="mt-3 divide-y divide-border border-t border-border">
                    {items.slice(resultPage * 50, resultPage * 50 + 50).map((item) => (
                      <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
                        <div className="flex min-w-0 items-center gap-3">
                          <Initial name={item.name || item.phone} className="size-8 rounded-full text-xs" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{item.name || "—"}</p>
                            <bdi className="text-xs text-muted-foreground">{item.phone}</bdi>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Pill value={item.state} ar={ar} />
                          {item.error_code && (
                            <span className="text-xs text-muted-foreground">
                              {item.error_code === "131049"
                                ? t("Meta’s marketing limit for this person", "حد ميتا التسويقي لهذا الشخص")
                                : item.error_code === "131050" || item.error_code === "opted_out"
                                ? t("Opted out", "ألغى الاشتراك")
                                : t(`Error ${item.error_code}`, `خطأ ${item.error_code}`)}
                            </span>
                          )}
                          {item.reply && (
                            <Button asChild variant="outline" size="sm">
                              <Link href={`/app/inbox?conversation=${encodeURIComponent(item.reply.conversation)}`}>
                                {t("View reply", "عرض الرد")}
                              </Link>
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              {items.length > 50 && (
                <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3 text-xs text-muted-foreground">
                  <span>
                    {t(
                      `Showing ${resultPage * 50 + 1}–${Math.min(items.length, resultPage * 50 + 50)} of ${items.length}`,
                      `عرض ${resultPage * 50 + 1}–${Math.min(items.length, resultPage * 50 + 50)} من ${items.length}`,
                    )}
                  </span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={!resultPage} onClick={() => setResultPage((p) => p - 1)}>{t("Previous", "السابق")}</Button>
                    <Button variant="outline" size="sm" disabled={(resultPage + 1) * 50 >= items.length} onClick={() => setResultPage((p) => p + 1)}>{t("Next", "التالي")}</Button>
                  </div>
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* Import contacts */}
      <Dialog open={importOpen} onOpenChange={(open) => { setImportOpen(open); if (!open) resetImport(); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("Import contacts", "استيراد جهات الاتصال")}</DialogTitle>
            <DialogDescription>
              {t(
                "CSV or Excel with phone and name columns. 05… numbers are converted to +9665… automatically.",
                "ملف CSV أو Excel يحتوي على عمودي الجوال والاسم. تُحوَّل الأرقام 05… إلى ‎+9665… تلقائيًا.",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border p-6 text-center transition-colors duration-200 hover:border-foreground/30",
              busy && "pointer-events-none opacity-60",
            )}>
              <FileSpreadsheet className="size-6 text-muted-foreground" />
              <span className="text-sm font-medium">
                {fileName || t("Choose a CSV or Excel file", "اختر ملف CSV أو Excel")}
              </span>
              <span className="text-xs text-muted-foreground">.csv · .xlsx</span>
              <input
                type="file"
                accept=".csv,.xlsx"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setSummary(null);
                  setRows([]);
                  setFileName(file?.name ?? "");
                  if (file) {
                    void run(async () => {
                      const people = await readCampaignContacts(file);
                      setSummary(await call<Summary>("import_preview", { rows: people }));
                      setRows(people);
                    });
                  }
                  e.target.value = "";
                }}
              />
            </label>
            <a
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              download="reload-contacts.csv"
              href="data:text/csv;charset=utf-8,phone%2Cname%0A"
            >
              <FileSpreadsheet className="size-3.5" />
              {t("Download sample file", "تنزيل ملف نموذجي")}
            </a>
            {summary && (
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Stat label={t("Rows in file", "صفوف الملف")} value={rows.length.toLocaleString("en-US")} />
                <Stat label={t("Invalid numbers", "أرقام غير صالحة")} value={summary.invalid} tone={summary.invalid ? "bad" : undefined} />
                <Stat label={t("Duplicates removed", "مكررات محذوفة")} value={summary.duplicates} />
                <Stat label={t("Opted out (excluded)", "ألغوا الاشتراك (مستبعدون)")} value={summary.optedOut} />
                <Stat strong label={t("Ready to import", "جاهزة للاستيراد")} value={summary.eligible.toLocaleString("en-US")} />
              </dl>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Where they agreed", "مكان الموافقة")} hint={t("e.g. checkout, sign-up form, in store", "مثل: صفحة الدفع، نموذج التسجيل، في المتجر")}>
                <Input value={source} maxLength={240} onChange={(e) => setSource(e.target.value)} />
              </Field>
              <Field label={t("Date of consent", "تاريخ الموافقة")}>
                <Input type="date" max={riyadhToday()} value={consentDate} onChange={(e) => setConsentDate(e.target.value)} />
              </Field>
            </div>
            <label className={cn(
              "flex items-start gap-2.5 rounded-xl border p-3.5 text-sm transition-colors duration-200",
              consent ? "border-brand-accent bg-brand-accent-soft/40" : "border-border",
            )}>
              <input
                className="mt-0.5 size-4 accent-foreground"
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                <span className="font-medium">
                  {t(
                    "I confirm these contacts agreed to receive marketing messages from this business.",
                    "أؤكد أن جهات الاتصال هذه وافقت على تلقي رسائل تسويقية من هذا النشاط.",
                  )}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {t(
                    "Anyone who opted out stays excluded, even if they’re in your file.",
                    "من ألغى اشتراكه يبقى مستبعدًا حتى لو كان في ملفك.",
                  )}
                </span>
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>{t("Cancel", "إلغاء")}</Button>
            <Button
              disabled={busy || !summary?.eligible || !consent || !source.trim() || !consentDate}
              onClick={() =>
                void run(async () => {
                  const imported = await call<Summary>("import", {
                    rows,
                    source,
                    consentedAt: `${consentDate}T00:00:00+03:00`,
                    confirmed: consent,
                  });
                  setNotice(t(`Imported ${imported.imported} contacts.`, `تم استيراد ${imported.imported} جهة اتصال.`));
                  resetImport();
                  setImportOpen(false);
                  await load();
                })}
            >
              {summary?.eligible
                ? t(`Import ${summary.eligible.toLocaleString("en-US")} contacts`, `استيراد ${summary.eligible} جهة اتصال`)
                : t("Import contacts", "استيراد جهات الاتصال")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create message (template) */}
      <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{t("Create new message", "إنشاء رسالة جديدة")}</DialogTitle>
            <DialogDescription>
              {t(
                "Meta reviews every marketing message before it can be sent. Usually minutes, sometimes up to 24 hours.",
                "تراجع ميتا كل رسالة تسويقية قبل إرسالها. عادةً دقائق، وقد تصل إلى 24 ساعة.",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
            <div className="space-y-4">
              <Field label={t("Message name", "اسم الرسالة")} hint={t("Just for you. Customers won’t see it.", "لك فقط. لن يراه العملاء.")}>
                <Input maxLength={120} value={tpl.displayName} onChange={(e) => setTpl({ ...tpl, displayName: e.target.value })} />
              </Field>
              <Field label={t("Meta template name", "اسم القالب في ميتا")} hint={t("Lowercase letters, numbers and underscores.", "أحرف إنجليزية صغيرة وأرقام وشرطة سفلية.")}>
                <Input dir="ltr" value={tpl.name} placeholder="weekend_offer" onChange={(e) => setTpl({ ...tpl, name: e.target.value })} />
              </Field>
              <div className="grid gap-1.5 text-sm font-medium">
                {t("Language", "اللغة")}
                <Segmented
                  label={t("Language", "اللغة")}
                  value={tpl.language}
                  onChange={(v) => setTpl({ ...tpl, language: v })}
                  options={[{ value: "ar", label: "العربية" }, { value: "en", label: "English" }]}
                />
              </div>
              <Field label={t("Title (optional)", "العنوان (اختياري)")}>
                <Input maxLength={60} value={tpl.header} onChange={(e) => setTpl({ ...tpl, header: e.target.value })} />
              </Field>
              <Field
                label={t("Message", "الرسالة")}
                hint={t("Use {{1}}, {{2}} for details that change per customer, like their name or a code.", "استخدم {{1}} و{{2}} للتفاصيل التي تختلف لكل عميل، مثل الاسم أو الكود.")}
              >
                <Textarea
                  rows={5}
                  maxLength={1024}
                  dir={tpl.language === "ar" ? "rtl" : "ltr"}
                  value={tpl.text}
                  onChange={(e) => setTpl({ ...tpl, text: e.target.value })}
                />
                <span className="text-end text-[11px] font-normal tabular-nums text-muted-foreground">{tpl.text.length} / 1024</span>
              </Field>
              {/{{\s*\d+\s*}}/.test(tpl.text) && (
                <Field
                  label={t("Examples for Meta’s review, one per line", "أمثلة لمراجعة ميتا، مثال في كل سطر")}
                  hint={t("Meta only uses these to review your message. Customers won’t see them.", "تستخدمها ميتا للمراجعة فقط. لن يراها العملاء.")}
                >
                  <Textarea rows={3} value={tpl.examples} onChange={(e) => setTpl({ ...tpl, examples: e.target.value })} />
                </Field>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("Link button text (optional)", "نص زر الرابط (اختياري)")}>
                  <Input maxLength={25} value={tpl.linkLabel} placeholder={t("Shop now", "تسوق الآن")} onChange={(e) => setTpl({ ...tpl, linkLabel: e.target.value })} />
                </Field>
                <Field label={t("Link (https)", "الرابط (https)")}>
                  <Input dir="ltr" value={tpl.link} placeholder="https://" onChange={(e) => setTpl({ ...tpl, link: e.target.value })} />
                </Field>
              </div>
              <label className={cn(
                "flex items-start justify-between gap-3 rounded-xl border p-4 text-sm transition-colors duration-200",
                tpl.optOut ? "border-brand-accent bg-brand-accent-soft/30" : "border-border",
              )}>
                <span>
                  <span className="block font-medium">{t("Let customers stop promotions", "السماح للعملاء بإيقاف العروض")}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                    {t(
                      "Adds a “Stop promotions” button. Anyone who taps it won’t get your future marketing messages. Recommended: it protects your number’s quality.",
                      "يضيف زر «إيقاف العروض». من يضغطه لن تصله رسائلك التسويقية القادمة. ننصح به لأنه يحمي جودة رقمك.",
                    )}
                  </span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  className="mt-1 size-4 shrink-0 accent-foreground"
                  checked={tpl.optOut}
                  onChange={(e) => setTpl({ ...tpl, optOut: e.target.checked })}
                />
              </label>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">{t("Live preview", "معاينة مباشرة")}</p>
              <PhonePreview
                storeName={storeName}
                header={tpl.header}
                body={tpl.text}
                values={(k) => tpl.examples.split("\n").map((v) => v.trim()).filter(Boolean)[k - 1] ?? null}
                buttons={[
                  ...(tpl.linkLabel ? [tpl.linkLabel] : []),
                  ...(tpl.optOut ? [tpl.language === "ar" ? "إيقاف العروض" : "Stop promotions"] : []),
                ]}
                rtl={tpl.language === "ar"}
                empty={t("Start typing to see your message.", "ابدأ الكتابة لمعاينة رسالتك.")}
              />
            </div>
          </div>
          {!data?.sender?.enabled && (
            <p className="flex items-start gap-2 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              {t(
                "Submitting to Meta is available once a sending number is connected and switched on.",
                "يتاح الإرسال إلى ميتا بعد ربط رقم إرسال وتفعيله.",
              )}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplateOpen(false)}>{t("Cancel", "إلغاء")}</Button>
            <Button
              disabled={busy || !data?.sender?.enabled || !tpl.text.trim() || !tpl.name.trim()}
              onClick={() =>
                void run(async () => {
                  await call("create_template", {
                    ...tpl,
                    examples: tpl.examples.split("\n").map((v) => v.trim()).filter(Boolean),
                  });
                  await load();
                  setTemplateOpen(false);
                  setNotice(t("Submitted to Meta for review.", "تم الإرسال إلى ميتا للمراجعة."));
                })}
            >
              {t("Submit for approval", "إرسال للاعتماد")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit tags */}
      <Dialog open={!!tagging} onOpenChange={(open) => !open && setTagging(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Edit tags", "تعديل الوسوم")}</DialogTitle>
            <DialogDescription>
              {tagging?.name || tagging?.phone} · {t("Separate tags with commas.", "افصل الوسوم بفاصلة.")}
            </DialogDescription>
          </DialogHeader>
          <Input value={tagText} placeholder="VIP, Ramadan" onChange={(e) => setTagText(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setTagging(null)}>{t("Cancel", "إلغاء")}</Button>
            <Button
              disabled={busy}
              onClick={() => {
                const person = tagging;
                if (!person) return;
                void run(async () => {
                  await call("tag", { phone: person.phone, tags: tagText.split(",") });
                  setTagging(null);
                  await load();
                });
              }}
            >
              {t("Save tags", "حفظ الوسوم")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Opt out a contact */}
      <AlertDialog open={!!optingOut} onOpenChange={(open) => !open && setOptingOut(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Opt out this contact?", "إلغاء اشتراك جهة الاتصال؟")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "They won’t receive future campaigns. Only the customer can opt back in.",
                "لن تصله الحملات القادمة. العميل وحده يمكنه الاشتراك من جديد.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Keep subscribed", "إبقاء الاشتراك")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const person = optingOut;
                setOptingOut(null);
                if (person) {
                  void run(async () => {
                    await call("opt_out", { phone: person.phone });
                    await load();
                  });
                }
              }}
            >
              {t("Opt out", "إلغاء الاشتراك")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cancel a campaign */}
      <AlertDialog open={!!cancelling} onOpenChange={(open) => !open && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Cancel this campaign?", "إلغاء هذه الحملة؟")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Messages that haven’t gone out yet won’t be sent. Messages already sent can’t be recalled.",
                "لن تُرسل الرسائل التي لم تخرج بعد. ولا يمكن استرجاع الرسائل المرسلة.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Keep campaign", "إبقاء الحملة")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const id = cancelling;
                setCancelling(null);
                if (id) act("cancel", id);
              }}
            >
              {t("Cancel campaign", "إلغاء الحملة")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
