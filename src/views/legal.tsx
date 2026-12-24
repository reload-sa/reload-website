import type { Metadata } from "next";
import { ArrowLeft, Languages, Scale } from "lucide-react";
import type { Locale } from "@/lib/locale-server";
import { LEGAL_DRAFT } from "@/lib/legal";
import { homePath, inLanguage, SITE_URL } from "@/lib/public-site";
import { LEGAL_TEXTS, LEGAL_UPDATED, type LegalPageName } from "@/views/legal-texts";

/** Privacy policy and terms: Arabic at /privacy and /terms, English under /en. */
export function LegalPage({ page, locale }: { page: LegalPageName; locale: Locale }) {
  const { title, intro, sections } = LEGAL_TEXTS[page][locale];
  const t = (english: string, arabic: string) => (locale === "ar" ? arabic : english);
  const other = locale === "ar" ? "en" : "ar";
  return (
    <div className="mx-auto max-w-[760px] px-5 py-16 md:py-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a href={homePath(locale)} className="nav-ghost -ms-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium">
          <ArrowLeft className="size-4 rtl:rotate-180" />
          {t("Back to home", "الصفحة الرئيسية")}
        </a>
        <a href={inLanguage(`/${page}`, other)} hrefLang={other} lang={other} className="nav-ghost inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium">
          <Languages className="size-4" />
          {other === "en" ? "English" : "العربية"}
        </a>
      </div>

      <h1 className="mt-10 font-display text-4xl font-semibold tracking-[-0.03em] text-foreground md:text-5xl">{title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground text-pretty">{intro}</p>
      <p className="mt-6 border-t border-border pt-6 text-xs text-muted-foreground">
        {t("Last updated", "آخر تحديث:")} {LEGAL_UPDATED[locale]}
      </p>

      {LEGAL_DRAFT && (
        <div role="note" className="mt-6 flex gap-3 rounded-2xl bg-review-muted p-5 text-sm leading-relaxed text-foreground">
          <Scale className="mt-0.5 size-4 shrink-0 text-review" />
          <p>
            <strong className="font-semibold">{t("Draft. It still needs legal review.", "مسودة تحتاج إلى مراجعة قانونية.")}</strong>{" "}
            {t(
              "It describes what Reload does today. It is not final, nobody is asked to agree to it, and it may change after the review.",
              "تصف ما تفعله ريلود اليوم. ليست نهائية، ولا نطلب من أحد الموافقة عليها، وقد تتغيّر بعد المراجعة.",
            )}
          </p>
        </div>
      )}

      <div className="mt-10 flex flex-col gap-9">
        {sections.map((section, index) => (
          <section key={section.heading}>
            <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
              {index + 1}. {section.heading}
            </h2>
            {section.body.map((part) =>
              typeof part === "string" ? (
                <p key={part} className="mt-3 text-[15px] leading-relaxed text-muted-foreground text-pretty">{part}</p>
              ) : (
                <ul key={part[0]} className="mt-3 list-disc space-y-2 ps-5 text-[15px] leading-relaxed text-muted-foreground marker:text-border">
                  {part.map((item) => <li key={item} className="text-pretty">{item}</li>)}
                </ul>
              ),
            )}
          </section>
        ))}
      </div>

      <div className="mt-14 rounded-2xl border border-border bg-muted/40 p-6">
        <h2 className="font-display text-base font-semibold text-foreground">{t("Questions about this page?", "لديك سؤال عن هذه الصفحة؟")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("Write to", "راسلنا على")}{" "}
          <a href="mailto:info@reload.sa" dir="ltr" className="font-medium text-primary underline-offset-4 hover:underline">info@reload.sa</a>
        </p>
      </div>
    </div>
  );
}

export function legalMetadata(page: LegalPageName, locale: Locale): Metadata {
  const { title, intro } = LEGAL_TEXTS[page][locale];
  const address = (language: Locale) => SITE_URL + inLanguage(`/${page}`, language);
  return {
    title: locale === "ar" ? `${title} | ريلود` : `${title} | Reload`,
    description: intro,
    alternates: { canonical: address(locale), languages: { ar: address("ar"), en: address("en") } },
    robots: { index: !LEGAL_DRAFT, follow: true },
  };
}
