"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ReloadLogo } from "@/components/reload-logo";
import { IntroSplash } from "@/components/intro-splash";

import { SiteFooter } from "@/components/site-footer";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LanguageToggle } from "@/components/language-toggle";
import { useLanguage } from "@/components/language-provider";
import { ScrollToTop } from "@/components/scroll-to-top";
import { homePath } from "@/lib/public-site";

/**
 * Shell of the React pages around the homepage: privacy and terms, and the
 * platform's sign-in where that is open (src/lib/areas.ts). The homepage itself
 * brings its own header and footer. On the live site it is a static file
 * outside this router, so links to it are plain <a>: a full page load, which
 * also lands on the right #section.
 */
const SALES_HOME_PATHS = new Set(["/", "/ar", "/en"]);

export function PublicLayout({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const { t, locale } = useLanguage();
  const home = homePath(locale);
  const navLinks = [
    { label: t("How it works", "كيف تشتغل"), href: `${home}#how` },
    { label: t("FAQ", "الأسئلة"), href: `${home}#faq` },
  ];
  // "Request a demo" is the one main action: the form on the homepage. Nobody
  // signs in or makes an account from here; Reload's team sets companies up.
  const demo = { label: t("Request a demo", "اطلب ديمو"), href: `${home}#book` };

  // Lock body scroll and allow Escape to close while the overlay is open.
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    // Continuous progress rather than a boolean. A class toggle fires the whole
    // 520ms transition in one step the instant a threshold is crossed, which is
    // what read as static. Driving a 0→1 variable from scroll position means
    // the pill tracks the scroll itself — the YC/Linear approach.
    const RANGE = 120;
    let last = -1;

    const apply = () => {
      const progress = Math.min(1, Math.max(0, window.scrollY / RANGE));
      // Quantise so React re-renders at most ~50 times over the range instead
      // of on every pixel; the CSS variable still interpolates smoothly.
      const stepped = Math.round(progress * 50) / 50;
      if (stepped === last) return;
      last = stepped;
      // Set on the header, not <html>: a custom property changed on the root
      // re-resolves styles for every element on the page, dozens of times per
      // scroll. Only the header reads this value.
      headerRef.current?.style.setProperty(
        "--header-progress",
        String(stepped),
      );
      setScrolled(stepped > 0.5);
    };

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        apply();
      });
    };

    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    const scrollToHash = () => {
      const hash = window.location.hash;
      if (hash) {
        const el = document.getElementById(decodeURIComponent(hash.slice(1)));
        if (el) {
          el.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? "instant"
              : "smooth",
            block: "start",
          });
          return;
        }
      }
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    };
    scrollToHash();
    window.addEventListener("hashchange", scrollToHash);
    return () => window.removeEventListener("hashchange", scrollToHash);
  }, [pathname]);

  if (SALES_HOME_PATHS.has(pathname)) return <>{children}</>;

  return (
    // Public blue/white/blue-black palette with the existing print and motion system.
    <div className="public-site theme-v2 flex min-h-svh flex-col">
      <IntroSplash />
      <header
        ref={headerRef}
        className={cn("public-header", scrolled && "public-header-scrolled")}
      >
        <div className="public-header-surface">
          <div className="public-header-inner">
            <a
              href={home}
              className="rounded-lg p-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {/* Solid (raised) logo tried and reverted by the owner (2026-10-20);
                  add `solid` back to ReloadLogo to bring it back. */}
              <ReloadLogo
                className={cn(
                  "transition-transform duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
                  scrolled ? "scale-90" : "scale-100",
                )}
              />
            </a>

            <nav
              aria-label={t("Primary navigation", "التنقل الرئيسي")}
              className="public-nav hidden items-center gap-1 p-1 lg:flex"
            >
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="public-nav-link rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-1.5">
              <div className="hidden items-center gap-1 lg:flex">
                <Button
                  asChild
                  size="sm"
                  className="nav-cta btn-sweep rounded-full px-4"
                >
                  <a href={demo.href}>{demo.label}</a>
                </Button>
              </div>
              {/* Phones (owner, 2026-10-31): only the logo and one round menu
                  button in the bar; language and theme live in the menu. */}
              <LanguageToggle compact className="hidden size-8 sm:inline-flex" />
              <ModeToggle className="hidden size-8 sm:grid" />
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                className="nav-ghost menu-toggle menu-toggle-round grid size-8 place-items-center rounded-full lg:hidden"
                data-open={menuOpen}
              >
                {/* Both icons stay mounted and cross-fade, so the swap eases
                    instead of popping. */}
                <Menu className="menu-toggle-icon menu-toggle-open size-5" />
                <X className="menu-toggle-icon menu-toggle-close size-5" />
                <span className="sr-only">
                  {menuOpen
                    ? t("Close menu", "إغلاق القائمة")
                    : t("Open menu", "فتح القائمة")}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Full-screen overlay menu: the modern mobile pattern — the page fades
          out, large tap targets fill the screen, no cramped side drawer. */}
      <div
        id="mobile-menu"
        className="mobile-menu lg:hidden"
        data-open={menuOpen}
        aria-hidden={!menuOpen}
      >
        <nav className="flex flex-col px-6">
          {navLinks.map((link, i) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              style={{ ["--i" as string]: String(i) }}
              className="mobile-menu-item border-b border-border/70 py-4 text-start text-[17px] font-medium text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-2 px-6 pb-10 pt-8">
          {/* Phones only: the language and theme switches moved here from the bar. */}
          <div
            style={{ ["--i" as string]: String(navLinks.length) }}
            className="mobile-menu-item mb-4 flex items-center justify-between rounded-full border border-border/70 px-2 py-1.5 sm:hidden"
          >
            <LanguageToggle className="h-9 rounded-full px-4" />
            <ModeToggle className="size-9" />
          </div>
          <Button
            asChild
            style={{ ["--i" as string]: String(navLinks.length + 1) }}
            className="mobile-menu-item nav-cta h-11 w-full rounded-full"
          >
            <a href={demo.href} onClick={() => setMenuOpen(false)}>
              {demo.label}
            </a>
          </Button>
        </div>
      </div>

      <main className="relative isolate min-h-svh bg-background pt-16">
        {/* Keyed on the path: each page change remounts this wrapper and
            plays a short entrance. */}
        <div key={pathname} className="route-enter">
          {children}
        </div>
      </main>
      <SiteFooter />
      <ScrollToTop />
    </div>
  );
}
