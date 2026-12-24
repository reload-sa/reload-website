"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Copy, Mail, QrCode } from "lucide-react";
import { ReloadMark } from "@/components/reload-logo";
import { useLanguage } from "@/components/language-provider";
import { homePath, inLanguage } from "@/lib/public-site";
import { cn } from "@/lib/utils";
import { DitherEdge } from "@/components/dither-edge";
import { AdminEventLink } from "@/components/admin-event-link";

/*
 * The site footer: brand + link columns, a quiet bottom bar, and the name set
 * very large and faint along the bottom edge, fading into the page.
 *
 * It scrolls with the page like any other section. It replaced a
 * "curtain" footer, which pinned a full-screen panel behind the page and
 * animated it on every scroll frame; that lagged on slower devices. Nothing here runs on scroll: each entrance
 * plays once when it comes into view.
 */
export function SiteFooter() {
  const { t, locale } = useLanguage();
  const home = homePath(locale);
  const other = locale === "ar" ? "en" : "ar";
  const wordmark = t("Reload", "ريلود");
  const footerColumns = [
    {
      title: t("Product", "المنتج"),
      links: [
        { label: t("What Reload does", "وش تسوي ريلود"), href: `${home}#what` },
        { label: t("How it works", "كيف تشتغل"), href: `${home}#how` },
        { label: t("FAQ", "الأسئلة"), href: `${home}#faq` },
      ],
    },
    {
      title: t("Contact", "تواصل معنا"),
      links: [{ label: t("Request a demo", "اطلب ديمو"), href: `${home}#book` }],
    },
    {
      title: t("Legal", "السياسات"),
      links: [
        { label: t("Privacy", "الخصوصية"), href: inLanguage("/privacy", locale) },
        { label: t("Terms", "الشروط"), href: inLanguage("/terms", locale) },
      ],
    },
  ];

  const [gridRef, gridIn] = useSeen<HTMLDivElement>(0.2);
  const [giantRef, giantIn] = useSeen<HTMLDivElement>(0.35);

  return (
    <footer className="site-footer">
      {/* Inner pages: the page breaks into the blue footer. Hidden on
          the homepage, where the blue call to action already has the edge. */}
      <DitherEdge color="--footer-bg" direction="up" className="footer-edge" />
      <div className="mx-auto w-full max-w-[1200px] px-5 pt-16 sm:px-8 sm:pt-24">
        <div ref={gridRef} className={cn("footer-grid", gridIn && "is-in")}>
          <div className="footer-brand">
            <a
              href={home}
              className="footer-logo inline-flex items-center gap-2.5 text-footer-fg"
              aria-label={wordmark}
            >
              <span className="footer-logo-mark">
                <ReloadMark className="size-7" />
              </span>
              <span className="font-display text-xl font-semibold tracking-[-0.02em]">
                {wordmark}
              </span>
            </a>
            <p className="mt-4 max-w-[280px] text-sm leading-6 text-footer-muted">
              {t(
                "A mobile app for sales reps, on top of your company's CRM.",
                "تطبيق جوال لموظف المبيعات، يشتغل فوق الـCRM حق شركتك.",
              )}
            </p>
            <EmailChip t={t} />
            {/* The event QR kit, without signing in to /admin first. */}
            <div className="footer-quick">
              <AdminEventLink
                trigger={(open) => (
                  <button type="button" onClick={open} className="footer-quick-item">
                    <QrCode className="size-4" />
                    {t("Event QR", "رمز الفعاليات")}
                  </button>
                )}
              />
            </div>
          </div>
          {footerColumns.map((column, index) => (
            <nav
              key={column.title}
              aria-label={column.title}
              className="footer-column"
              style={{ ["--c" as string]: index + 1 }}
            >
              <h3 className="footer-heading">{column.title}</h3>
              <ul className="mt-4 space-y-1">
                {column.links.map((link, linkIndex) => (
                  <li
                    key={link.label}
                    className="footer-item"
                    style={{ ["--n" as string]: linkIndex }}
                  >
                    <FooterLink {...link} start />
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className={cn("footer-bottom", gridIn && "is-in")}>
          {/* Arabic leads with the words and closes with the year so bidi
              never has to reorder a trailing "©". */}
          <span>
            {t(
              `© ${new Date().getFullYear()} Reload. All rights reserved.`,
              `جميع الحقوق محفوظة لريلود © ${new Date().getFullYear()}`,
            )}
          </span>
          <span className="footer-bottom-end">
            <a
              href={homePath(other)}
              hrefLang={other}
              lang={other}
              className="footer-lang"
            >
              {other === "en" ? "English" : "العربية"}
            </a>
            <span className="footer-made">
              <HeartMark />
              {t("Proudly built in Saudi Arabia", "صُنع بفخر في السعودية")}
            </span>
          </span>
        </div>
      </div>

      {/* Decorative: the name, huge and faint, cut off by the page's edge. */}
      <div
        ref={giantRef}
        className={cn("footer-giant", giantIn && "is-in")}
        aria-hidden="true"
      >
        <span>{wordmark}</span>
      </div>
    </footer>
  );
}

/** True once the element has been scrolled into view (never back to false). */
function useSeen<T extends Element>(threshold: number) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);
  return [ref, seen] as const;
}

function FooterLink({
  label,
  href,
  start,
}: {
  label: string;
  href: string;
  start?: boolean;
}) {
  const className = cn("footer-link", start && "footer-link-start");

  return (
    // Plain, with a full page load: see public-layout.tsx.
    <a href={href} className={className}>
      <span className="footer-link-text">{label}</span>
      {start && (
        <ArrowUpRight
          aria-hidden="true"
          className="footer-link-arrow size-3.5"
        />
      )}
    </a>
  );
}

const CONTACT_EMAIL = "info@reload.sa";

/** The contact address, with a copy button that confirms in place. */
function EmailChip({ t }: { t: (en: string, ar: string) => string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = `mailto:${CONTACT_EMAIL}`;
    }
  };
  return (
    <div className="footer-email">
      {/* dir="ltr" keeps the address intact inside RTL text. */}
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        dir="ltr"
        className="footer-email-link"
      >
        <Mail className="size-4" />
        {CONTACT_EMAIL}
      </a>
      <button
        type="button"
        onClick={() => void copy()}
        className="footer-email-copy"
        aria-label={t("Copy email address", "نسخ البريد الإلكتروني")}
      >
        <span className={cn("footer-email-icon", copied && "is-hidden")}>
          <Copy className="size-3.5" />
        </span>
        <span className={cn("footer-email-icon", !copied && "is-hidden")}>
          <Check className="size-3.5" />
        </span>
      </button>
      <span
        role="status"
        aria-live="polite"
        className={cn("footer-email-toast", copied && "is-shown")}
      >
        {t("Copied", "تم النسخ")}
      </span>
    </div>
  );
}

/** A green heart, in place of a flag: Saudi green. It draws itself once as
 *  the footer comes into view, then beats once on hover. */
function HeartMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="footer-heart">
      <path
        pathLength={1}
        d="M12 20.5s-7.3-4.5-9.3-9C1.3 8.3 3.2 4.6 6.8 4.6c2.1 0 3.5 1.1 5.2 3.1 1.7-2 3.1-3.1 5.2-3.1 3.6 0 5.5 3.7 4.1 6.9-2 4.5-9.3 9-9.3 9z"
      />
    </svg>
  );
}
