"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import { MotionConfig, motion } from "framer-motion";
import { ReloadMark } from "@/components/reload-logo";
import { PageTransition } from "@/components/page-transition";
import { ModeToggle } from "@/components/mode-toggle";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Plug,
  Settings,
  LogOut,
  ChevronRight,
  Globe,
  Ellipsis,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TWEEN } from "@/components/desk/primitives";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/components/auth-provider";
import { LanguageToggle } from "@/components/language-toggle";
import { CommandPalette } from "@/components/command-palette";
import { useLanguage } from "@/components/language-provider";
import { homePath } from "@/lib/public-site";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { MerchantRouteSkeleton, SidebarWorkspaceSkeleton } from "@/components/merchant-skeletons";
import { Button } from "@/components/ui/button";
import { CreateWorkspace } from "@/components/create-workspace";

/** The frame of a company's workspace (/app): navigation, workspace switch, sign-out. */
export function MerchantLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const { t, locale, isArabic } = useLanguage();
  const [moreOpen, setMoreOpen] = useState(false);

  const nav = [
    { label: t("Overview", "نظرة عامة"), href: "/app", icon: LayoutDashboard, end: true },
    { label: t("CRM connection", "ربط الـCRM"), href: "/app/integrations", icon: Plug },
    { label: t("Settings", "الإعدادات"), href: "/app/settings", icon: Settings },
  ];

  const handleSignOut = async () => {
    await auth.signOut();
    router.replace("/auth");
  };

  const isActive = (href: string, end?: boolean) =>
    end ? pathname === href : pathname.startsWith(href);

  const navEnterStyle = (index: number): CSSProperties => ({
    animationDelay: `${60 + index * 45}ms`,
  });

  return (
    <MotionConfig reducedMotion="user">
    <SidebarProvider>
      <Sidebar collapsible="icon" side={isArabic ? "right" : "left"}>
        <SidebarHeader className="gap-3 px-3 pt-3 pb-2 group-data-[collapsible=icon]:px-2">
          {/* Collapsed, the rail is 48px wide: centre the mark and size it to
              the nav icon column below, instead of keeping the expanded
              padding that pushed it off-centre and made it look oversized. */}
          <Link
            href="/app"
            className="sidebar-nav-enter flex items-center gap-2.5 rounded-lg px-1 py-1 transition-opacity duration-200 hover:opacity-80 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
            style={navEnterStyle(0)}
            aria-label={t("Reload workspace home", "الصفحة الرئيسية لمساحة ريلود")}
          >
            <ReloadMark className="size-7 shrink-0 text-primary transition-[width,height] duration-200 group-data-[collapsible=icon]:size-[22px]" />
            <span className="font-display text-[15px] font-semibold tracking-tight text-sidebar-foreground group-data-[collapsible=icon]:hidden">
              {t("Reload", "ريلود")}
            </span>
          </Link>
          <div
            className="sidebar-nav-enter group-data-[collapsible=icon]:hidden"
            style={navEnterStyle(1)}
          >
            {auth.loading && auth.configured ? (
              <SidebarWorkspaceSkeleton />
            ) : (
              <WorkspaceSwitcher fallbackName={t("Your company", "شركتك")} />
            )}
          </div>
        </SidebarHeader>

        <SidebarSeparator className="mx-0 w-full" />

        <SidebarContent className="px-2 py-2">
          <SidebarGroup className="px-0">
            <SidebarGroupLabel className="px-2">
              {t("Navigate", "التنقل")}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {nav.map((item, index) => (
                  <SidebarMenuItem
                    key={item.href}
                    className="sidebar-nav-enter"
                    style={navEnterStyle(2 + index)}
                  >
                    {isActive(item.href, item.end) && (
                      <motion.span layoutId="merchant-nav" transition={TWEEN} className="pointer-events-none absolute inset-0 rounded-lg bg-sidebar-accent" aria-hidden="true" />
                    )}
                    <SidebarMenuButton
                      isActive={isActive(item.href, item.end)}
                      onClick={() => router.push(item.href)}
                      tooltip={item.label}
                      className="relative h-9 data-[active=true]:bg-transparent"
                    >
                      <item.icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

        </SidebarContent>

        <SidebarFooter className="gap-1 px-2 pb-3">
          <SidebarSeparator className="mx-0 mb-1 w-full" />
          <SidebarMenu>
            <SidebarMenuItem
              className="sidebar-nav-enter"
              style={navEnterStyle(5)}
            >
              <SidebarMenuButton asChild tooltip={t("Public site", "الموقع العام")}>
                <a href={homePath(locale)}>
                  <Globe />
                  <span>{t("Public site", "الموقع العام")}</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem
              className="sidebar-nav-enter"
              style={navEnterStyle(6)}
            >
              <SidebarMenuButton
                onClick={() => void handleSignOut()}
                tooltip={t("Sign out", "تسجيل الخروج")}
                className="text-muted-foreground hover:text-foreground"
              >
                <LogOut />
                <span>{t("Sign out", "تسجيل الخروج")}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="merchant-workspace">
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <SidebarTrigger className="size-8 shrink-0 rounded-lg hover:bg-muted/60" />
            <WorkspaceBreadcrumb pathname={pathname} />
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <CommandPalette />
            <LanguageToggle />
            <ModeToggle className="size-8" />
          </div>
        </header>
        {/* The inbox manages its own width so its full view can use the whole screen. */}
        <div className={cn("mx-auto w-full px-4 pb-28 pt-6 sm:px-8 sm:pt-9 md:pb-9 lg:px-10", pathname.startsWith("/app/inbox") ? "max-w-[2480px]" : "max-w-[1280px]")}>
          {auth.configured && auth.loading ? (
            <div role="status" aria-label={t("Loading your workspace", "جارٍ تحميل مساحة العمل")}>
              <MerchantRouteSkeleton />
            </div>
          ) : auth.configured && auth.workspaceError ? (
            <div role="alert" className="mx-auto my-12 max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8">
              <h1 className="text-xl font-semibold">{t("We couldn’t load your workspace", "تعذّر تحميل مساحة العمل")}</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("Please check your connection and try again.", "تأكد من اتصالك بالإنترنت وحاول مرة أخرى.")}</p>
              <Button className="mt-5" onClick={() => void auth.refreshWorkspace()}>{t("Try again", "حاول مرة أخرى")}</Button>
            </div>
          ) : auth.configured && auth.user && !auth.workspace ? (
            <CreateWorkspace />
          ) : <PageTransition>{children}</PageTransition>}

        </div>

        {/* Bottom tabs on phones: the sidebar is one tap further away there. */}
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label={t("Workspace navigation", "التنقل في مساحة العمل")}>
          <ul className="mx-auto grid max-w-lg grid-cols-4">
            {nav.map((item) => {
              const active = isActive(item.href, item.end);
              return (
                <li key={item.href}>
                  <button type="button" onClick={() => router.push(item.href)} aria-current={active ? "page" : undefined} className={cn("relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors duration-200", active ? "text-foreground" : "text-muted-foreground")}>
                    {active && <motion.span layoutId="merchant-tab" transition={TWEEN} className="absolute top-0 h-0.5 w-8 rounded-full bg-foreground" />}
                    <span className="relative">
                      <item.icon className="size-5" />
                    </span>
                    <span className="max-w-full truncate px-1">{item.label}</span>
                  </button>
                </li>
              );
            })}
            <li>
              <button type="button" onClick={() => setMoreOpen(true)} className="relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[10px] font-medium text-muted-foreground transition-colors">
                <Ellipsis className="size-5" />{t("More", "المزيد")}
              </button>
            </li>
          </ul>
        </nav>
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetContent side="bottom" className="rounded-t-3xl px-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3 md:hidden">
            <SheetTitle className="px-3 pt-2 text-sm">{t("More", "المزيد")}</SheetTitle>
            <SheetDescription className="sr-only">{t("Public site and sign-out", "الموقع العام وتسجيل الخروج")}</SheetDescription>
            <ul className="grid gap-1">
              <li><a href={homePath(locale)} className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground hover:bg-muted"><Globe className="size-4" />{t("Public site", "الموقع العام")}</a></li>
              <li><button type="button" onClick={() => { setMoreOpen(false); void handleSignOut(); }} className="flex h-12 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground hover:bg-muted"><LogOut className="size-4 rtl:-scale-x-100" />{t("Sign out", "تسجيل الخروج")}</button></li>
            </ul>
          </SheetContent>
        </Sheet>
      </SidebarInset>
    </SidebarProvider>
    </MotionConfig>
  );
}

function WorkspaceBreadcrumb({ pathname }: { pathname: string }) {
  const { t } = useLanguage();
  const segments = pathname.split("/").filter(Boolean);

  const labels: Record<string, string> = {
    app: t("Overview", "نظرة عامة"),
    integrations: t("CRM connection", "ربط الـCRM"),
    settings: t("Settings", "الإعدادات"),
    campaigns: t("Campaigns", "الحملات"),
    inbox: t("Inbox", "المحادثات"),
  };

  const hrefForIndex = (index: number) => {
    const parts = segments.slice(0, index + 1);
    if (parts[0] === "app" && parts.length === 1) return "/app";
    return `/${parts.join("/")}`;
  };

  const crumbs = segments
    .map((seg, i) => ({ seg, i }))
    .filter(({ seg, i }) => {
      if (i === 0 && seg === "app") return true;
      if (/^[0-9a-f-]{8,}$/i.test(seg) || /^SA-/i.test(seg)) return false;
      if (seg.length > 24 && !labels[seg]) return false;
      return Boolean(labels[seg]) || i === segments.length - 1;
    });

  if (crumbs.length === 0) {
    return (
      <span className="font-medium text-foreground">
        {t("Overview", "نظرة عامة")}
      </span>
    );
  }

  return (
    <nav
      aria-label={t("Breadcrumb", "مسار التنقل")}
      className="flex min-w-0 items-center gap-1 text-sm"
    >
      {crumbs.map(({ seg, i }, crumbIndex) => {
        const isLast = crumbIndex === crumbs.length - 1;
        const label =
          labels[seg] ?? (seg.length > 18 ? `${seg.slice(0, 8)}…` : seg);
        const href = hrefForIndex(i);

        return (
          <span key={`${seg}-${i}`} className="flex min-w-0 items-center gap-1">
            {crumbIndex > 0 && (
              <ChevronRight
                aria-hidden
                className="size-3.5 shrink-0 text-border rtl:rotate-180"
              />
            )}
            {isLast ? (
              <span className="truncate font-medium text-foreground">
                {label}
              </span>
            ) : (
              <Link
                href={href}
                className="truncate text-muted-foreground transition-colors duration-150 hover:text-foreground"
              >
                {label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
