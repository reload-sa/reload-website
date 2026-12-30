"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, CheckCircle2, Copy, KeyRound, ShieldCheck } from "lucide-react";
import { ReloadLogo } from "@/components/reload-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useLanguage } from "@/components/language-provider";

type VerifiedFactor = {
  id: string;
  friendlyName: string | null;
  status: string;
};

type AdminMfaSetupProps = {
  email: string;
  initialAal: "aal1" | "aal2" | null;
  initialFactors: VerifiedFactor[];
  mfaRequired: boolean;
  backHref?: string;
  companiesHref?: string;
};

function formatSecret(secret: string) {
  return secret.replace(/\s+/g, "").replace(/(.{4})(?=.)/g, "$1 ");
}

export function AdminMfaSetup({
  email,
  initialAal,
  initialFactors,
  mfaRequired,
  backHref = "/admin",
  companiesHref,
}: AdminMfaSetupProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [aal, setAal] = useState<"aal1" | "aal2" | null>(initialAal);
  const [verifiedFactors, setVerifiedFactors] = useState<VerifiedFactor[]>(
    initialFactors.filter((factor) => factor.status === "verified"),
  );
  const [pendingFactorId, setPendingFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [justVerified, setJustVerified] = useState(false);

  const activeFactorId = pendingFactorId || verifiedFactors[0]?.id || "";
  const isEnrolled = verifiedFactors.length > 0;
  const isAal2 = isEnrolled && aal === "aal2";

  const enroll = async () => {
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError(t("Authentication service is not configured.", "خدمة المصادقة غير مهيّأة."));
      return;
    }
    setBusy(true);
    setError("");
    setCopied(false);
    const { data: listed, error: listError } = await client.auth.mfa.listFactors();
    if (listError) {
      setError(listError.message);
      setBusy(false);
      return;
    }
    // Remove stale unverified TOTP factors so retrying after a page refresh
    // does not collide with the friendly name.
    const unverified = (listed?.totp ?? []).filter((factor: { id: string; status: string }) => factor.status !== "verified");
    for (const stale of unverified) {
      await client.auth.mfa.unenroll({ factorId: stale.id });
    }
    const { data, error: enrollError } = await client.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Reload admin",
    });
    if (enrollError) {
      setError(enrollError.message);
    } else if (data) {
      setPendingFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
    }
    setBusy(false);
  };

  const copySecret = async () => {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t("Could not copy the setup key. Select and copy it manually.", "تعذّر نسخ المفتاح. حدده وانسخه يدوياً."));
    }
  };

  const verify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const client = getSupabaseBrowserClient();
    if (!client || !activeFactorId) return;
    setBusy(true);
    setError("");
    const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({
      factorId: activeFactorId,
    });
    if (challengeError || !challenge) {
      setError(challengeError?.message ?? t("Could not start verification.", "تعذّر بدء التحقق."));
      setBusy(false);
      return;
    }
    const { error: verifyError } = await client.auth.mfa.verify({
      factorId: activeFactorId,
      challengeId: challenge.id,
      code,
    });
    if (verifyError) {
      setError(verifyError.message);
      setBusy(false);
      return;
    }
    const [{ data: assurance }, { data: factors }] = await Promise.all([
      client.auth.mfa.getAuthenticatorAssuranceLevel(),
      client.auth.mfa.listFactors(),
    ]);
    setAal((assurance?.currentLevel as "aal1" | "aal2" | null) ?? "aal2");
    setVerifiedFactors(
      (factors?.totp ?? [])
        .filter((factor: { status: string }) => factor.status === "verified")
        .map((factor: { id: string; friendly_name?: string | null; status: string }) => ({
          id: factor.id,
          friendlyName: factor.friendly_name ?? null,
          status: factor.status,
        })),
    );
    setPendingFactorId("");
    setQrCode("");
    setSecret("");
    setCode("");
    setJustVerified(true);
    setBusy(false);
    router.refresh();
  };

  return (
    <main className="grid min-h-svh place-items-center bg-background px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-[0_24px_70px_-45px_rgba(15,15,18,.35)] sm:p-9">
        <ReloadLogo className="mb-8" />
        <span className="inline-flex size-11 items-center justify-center rounded-xl bg-accent/10 text-accent">
          {isAal2 ? <CheckCircle2 className="size-5" /> : <ShieldCheck className="size-5" />}
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">
          {t("Staff two-step verification", "المصادقة الثنائية للفريق")}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {email
            ? t(
                `Signed in as ${email}. Set up an authenticator app so your account is ready before two-step verification is required.`,
                `مسجّل الدخول بحساب ${email}. أضف تطبيق المصادقة ليكون حسابك جاهزاً قبل تفعيل الإلزام.`,
              )
            : t(
                "Set up an authenticator app to protect merchant and customer information.",
                "أضف تطبيق المصادقة لحماية بيانات التجار والعملاء.",
              )}
        </p>

        {isAal2 && (
          <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
            <p className="font-medium text-emerald-700 dark:text-emerald-300">
              {justVerified
                ? t("Authenticator verified. Your session is now AAL2.", "تم التحقق من تطبيق المصادقة بنجاح (AAL2).")
                : t("Two-step verification is active (AAL2).", "المصادقة الثنائية مفعّلة لهذه الجلسة (AAL2).")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {mfaRequired
                ? t("Two-step verification is currently enforced on the team desk.", "المصادقة الثنائية مطلوبة حالياً للدخول لمساحة الفريق.")
                : t("Your factor is saved and verified. Enforcement is still off until all staff enroll.", "تم حفظ العامل والتحقق منه. الإلزام لا يزال متوقفاً حتى يكمل باقي الفريق الإعداد.")}
            </p>
            <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
              {verifiedFactors.map((factor) => (
                <li key={factor.id}>
                  • {factor.friendlyName ?? t("Authenticator app", "تطبيق المصادقة")} ({t("verified", "موثّق")})
                </li>
              ))}
            </ul>
          </div>
        )}

        {isEnrolled && !isAal2 && (
          <div className="mt-6 rounded-2xl border border-border bg-muted/40 p-4 text-sm">
            <p className="font-medium">
              {t("Authenticator enrolled — enter a code to verify this session", "تطبيق المصادقة مسجّل — أدخل الرمز لتأكيد هذه الجلسة")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("Open your authenticator app and enter the current 6-digit code to confirm AAL2 works.", "افتح تطبيق المصادقة وأدخل الرمز المكوّن من 6 أرقام للتأكد من عمل المصادقة الثنائية.")}
            </p>
          </div>
        )}

        {!isEnrolled && !pendingFactorId && (
          <Button className="mt-7 w-full" onClick={() => void enroll()} disabled={busy}>
            <KeyRound className="size-4" />
            {t("Set up authenticator", "إعداد تطبيق المصادقة")}
          </Button>
        )}

        {qrCode && (
          <div className="mt-6 rounded-2xl border border-border p-5 text-center">
            <p className="mb-4 text-sm text-muted-foreground">
              {t("Scan this code in your authenticator app (Google Authenticator, Apple Passwords, or 1Password)", "امسح هذا الرمز بتطبيق المصادقة (Google Authenticator أو كلمات سر Apple أو 1Password)")}
            </p>
            <img
              className="mx-auto size-44 rounded-lg bg-white p-2"
              src={qrCode}
              alt={t("Authenticator QR code", "رمز إعداد المصادقة")}
            />
            {secret && (
              <div className="mt-4 rounded-xl bg-muted/60 p-3 text-start">
                <p className="text-xs text-muted-foreground">
                  {t("On the same phone? Enter this setup key manually:", "على نفس الجوال؟ أدخل مفتاح الإعداد يدوياً:")}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <code className="break-all font-mono text-xs font-medium" dir="ltr">
                    {formatSecret(secret)}
                  </code>
                  <Button type="button" variant="outline" size="sm" onClick={() => void copySecret()}>
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? t("Copied", "تم النسخ") : t("Copy", "نسخ")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {!isAal2 && activeFactorId && (
          <form onSubmit={(event) => void verify(event)} className="mt-6 space-y-3">
            <label htmlFor="admin-mfa-setup-code" className="text-sm font-medium">
              {t("Six-digit code", "رمز من ستة أرقام")}
            </label>
            <Input
              id="admin-mfa-setup-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              required
            />
            <Button className="w-full" disabled={busy || code.length !== 6}>
              {t("Verify authenticator", "تأكيد تطبيق المصادقة")}
            </Button>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          <Button asChild variant="outline" size="sm">
            <Link href={backHref}>
              <ArrowLeft className="size-3.5" />
              {t("Back to team desk", "العودة لمساحة الفريق")}
            </Link>
          </Button>
          {companiesHref && (
            <Button asChild variant="ghost" size="sm">
              <Link href={companiesHref}>{t("Companies", "الشركات")}</Link>
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
