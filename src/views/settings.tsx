"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollReveal } from "@/components/scroll-reveal";
import { toast } from "sonner";
import { Users, Globe, Settings, Shield, User } from "lucide-react";
import { Key, PageHeader } from "@/components/desk/page-header";
import { Initial } from "@/components/desk/primitives";
import { useAuth } from "@/components/auth-provider";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "@/components/language-provider";
import { Spinner } from "@/components/ui/spinner";
import { StoreMark } from "@/components/store-identity";
import { useDelayedLoad } from "@/hooks/use-delayed-load";
import { SettingsPageSkeleton } from "@/components/merchant-skeletons";

export function SettingsPage() {
  const auth = useAuth();
  const { t, locale, setLocale } = useLanguage();
  const loaded = useDelayedLoad(260);
  const [storeName, setStoreName] = useState(auth.workspace?.storeName ?? "");
  const [saving, setSaving] = useState(false);
  const canEditStore = auth.workspace?.role === "owner" || auth.workspace?.role === "admin";
  const name = storeName.trim();
  const nameValid = name.length > 0 && name.length <= 120;
  const nameChanged = name !== auth.workspace?.storeName;

  useEffect(() => {
    setStoreName(auth.workspace?.storeName ?? "");
  }, [auth.workspace?.storeId, auth.workspace?.storeName]);

  const handleSaveStore = async () => {
    if (!supabase || !auth.workspace || !canEditStore || !nameValid || saving) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.from("stores")
        .update({ name }).eq("id", auth.workspace.storeId).select("id").single();
      if (error || !data) throw new Error("save_failed");
      await auth.refreshWorkspace();
      toast.success(t("Store settings saved", "تم حفظ إعدادات المتجر"));
    } catch {
      toast.error(t("Could not save your store name. Please try again.", "تعذّر حفظ اسم المتجر. يرجى المحاولة مرة أخرى."));
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return <SettingsPageSkeleton />;
  }

  /* Replaced legacy Card + rounded-lg banner layout with campaigns-style admin-card rounded-2xl panels, PageHeader <Key>+help, info banner, and tone pill
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-7 animate-fade-in">
      ...
    </div>
  );
  */
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-4">
      <PageHeader
        icon={Settings}
        title={t("Settings", "الإعدادات")}
        helpId="settings"
        help={t(
          "Update your store display name, switch workspace language between Arabic and English, and see your current workspace role.",
          "عدّل اسم متجرك الظاهر، بدّل لغة مساحة العمل بين العربية والإنجليزية، واطّلع على صلاحيتك الحالية.",
        )}
      >
        <Key>{t("Your store name, language", "اسم متجرك واللغة")}</Key>{" "}
        {t("and who can open this workspace.", "ومن يستطيع فتح مساحة العمل.")}
      </PageHeader>

      <ScrollReveal delay={100}>
        <p className="mb-5 flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <Shield className="mt-0.5 size-4 shrink-0" />
          <span>{t(`Signed in as ${auth.user?.email}. Store access is scoped by membership.`, `تم تسجيل الدخول باسم ${auth.user?.email}. الوصول مقيد بعضوية المتجر.`)}</span>
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Store profile */}
          <section className="admin-card flex h-full flex-col rounded-2xl border border-border bg-card p-5 sm:p-6">
            <header className="mb-4">
              <div className="flex items-center gap-2.5">
                <StoreMark size="md" />
                <h2 className="text-[15px] font-semibold tracking-tight">{t("Store profile", "ملف المتجر")}</h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("The name shown across your workspace.", "الاسم الذي يظهر في مساحة عملك.")}</p>
            </header>
            <form className="flex flex-1 flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void handleSaveStore(); }}>
              <div className="flex flex-col gap-2">
                <Label htmlFor="store-name">{t("Store name", "اسم المتجر")}</Label>
                <Input id="store-name" required maxLength={120} disabled={!canEditStore || saving} aria-describedby="store-name-help" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="store-email">{t("Account email", "بريد الحساب")}</Label>
                <Input id="store-email" type="email" dir="ltr" value={auth.user?.email ?? ""} readOnly className="bg-muted/40 text-muted-foreground" />
              </div>
              <p id="store-name-help" className="text-xs leading-5 text-muted-foreground">{canEditStore
                ? t("Use 1–120 characters. Your account email is read-only.", "استخدم من 1 إلى 120 حرفًا. لا يمكن تعديل بريد الحساب هنا.")
                : t("Only store owners and admins can change the store name.", "يمكن لمالك المتجر والمسؤولين فقط تعديل اسم المتجر.")}</p>
              <Button type="submit" size="sm" disabled={!canEditStore || !nameValid || !nameChanged || saving} className="mt-auto self-start">
                {saving && <Spinner />}
                {saving ? t("Saving…", "جارٍ الحفظ…") : t("Save changes", "حفظ التغييرات")}
              </Button>
            </form>
          </section>

          {/* Team access */}
          <section className="admin-card flex h-full flex-col rounded-2xl border border-border bg-card p-5 sm:p-6">
            <header className="mb-4">
              <div className="flex items-center gap-2">
                <Users className="size-4 text-muted-foreground" />
                <h2 className="text-[15px] font-semibold tracking-tight">{t("Team access", "صلاحيات الفريق")}</h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Your current access to this store.", "صلاحياتك الحالية في هذا المتجر.")}</p>
            </header>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <Initial name={auth.user?.email ?? "?"} className="size-8 rounded-full text-xs" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-foreground" dir="ltr">{auth.user?.email}</div>
                    <div className="text-xs text-muted-foreground">{auth.workspace?.role === "owner" ? t("Owner", "المالك") : auth.workspace?.role === "admin" ? t("Admin", "مسؤول") : t("Member", "عضو")}</div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent bg-eligible-muted px-2.5 py-0.5 text-[11px] font-medium text-eligible">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                  {t("Active", "نشط")}
                </span>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">{t("Team invitations will be available in a future release.", "ستتوفر دعوات الفريق في إصدار لاحق.")}</p>
            </div>
          </section>

          {/* Language */}
          <section className="admin-card flex h-full flex-col rounded-2xl border border-border bg-card p-5 sm:p-6">
            <header className="mb-4">
              <div className="flex items-center gap-2">
                <Globe className="size-4 text-muted-foreground" />
                <h2 className="text-[15px] font-semibold tracking-tight">{t("Language", "اللغة")}</h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Display language for your workspace.", "لغة عرض مساحة العمل.")}</p>
            </header>
            <div className="flex flex-col gap-3">
              <Select dir={locale === "ar" ? "rtl" : "ltr"} value={locale} onValueChange={(value) => setLocale(value as "en" | "ar")}>
                <SelectTrigger className="w-full" aria-label={t("Workspace language", "لغة مساحة العمل")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="ar">العربية</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs leading-5 text-muted-foreground">{t("Language preference is saved on this device.", "يُحفظ اختيار اللغة على هذا الجهاز.")}</p>
            </div>
          </section>

          {/* Account */}
          <section className="admin-card flex h-full flex-col rounded-2xl border border-border bg-card p-5 sm:p-6">
            <header className="mb-4">
              <div className="flex items-center gap-2">
                <User className="size-4 text-muted-foreground" />
                <h2 className="text-[15px] font-semibold tracking-tight">{t("Account", "الحساب")}</h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Your authenticated workspace account.", "حساب مساحة العمل المسجل.")}</p>
            </header>
            <div className="flex flex-col gap-3">
              <div className="text-sm leading-6 text-muted-foreground">
                {t(`Signed in as ${auth.user?.email}.`, `تم تسجيل الدخول باسم ${auth.user?.email}.`)}
              </div>
            </div>
          </section>
        </div>
      </ScrollReveal>
    </div>
  );
}
