import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import Script from "next/script";
import { Providers } from "./providers";
import { WELCOME_BOOTSTRAP } from "@/components/admin/welcome-script";
import { isOpen } from "@/lib/areas";
import { fontClassNames, inter } from "@/lib/fonts";
import { LOCALE_COOKIE, parseLocale, resolveRequestLocale } from "@/lib/locale-server";
import { publicSettingsScript } from "@/lib/supabase/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.reload.sa"),
  title: "Reload | ريلود",
  description:
    "تطبيق جوال لموظف المبيعات، يشتغل فوق الـCRM حق شركتك. A mobile app for sales reps, on top of your company's CRM.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Reload | ريلود",
    description: "تطبيق جوال لموظف المبيعات، يشتغل فوق الـCRM حق شركتك.",
    siteName: "Reload | ريلود",
    type: "website",
    images: [
      {
        url: "/brand/og-ar.png",
        width: 1200,
        height: 630,
        alt: "ريلود: كم ريال متوقف في البايبلاين اليوم؟",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/brand/og-ar.png"],
  },
  icons: {
    icon: [
      { url: "/brand/reload-favicon.svg", type: "image/svg+xml" },
      { url: "/brand/reload-icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/brand/reload-icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/brand/reload-icon-180.png", sizes: "180x180" }],
  },
  manifest: "/manifest.webmanifest",
  applicationName: "Reload | ريلود",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f12" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const headersList = await headers();
  const pathLocale = parseLocale(headersList.get("x-reload-public-locale"));
  const initialLocale =
    pathLocale ??
    resolveRequestLocale(
      cookieStore.get(LOCALE_COOKIE)?.value,
      headersList.get("accept-language") ?? undefined,
    );

  // Set by the proxy, but also asked here: it does not run for every address.
  const signIn = (isOpen("platform") || isOpen("team")) && headersList.has("x-reload-area");

  return (
    <html
      lang={initialLocale}
      dir={initialLocale === "ar" ? "rtl" : "ltr"}
      // The font variables stand here, not on <body>: src/index.css makes its
      // stacks from them on :root, and there they would be empty.
      className={fontClassNames}
      suppressHydrationWarning
    >
      <head>
        {/* The address of the sign-in service, only where somebody can sign in:
            the public pages have no use for it. */}
        {signIn && <script dangerouslySetInnerHTML={{ __html: publicSettingsScript() }} />}
        {/* Decides whether the brand intro plays, before anything is drawn:
            only on a fresh open of the home page (not on refresh, not on a link with a query or hash,
            deep link, not with Reduce motion). It must be a plain inline
            script here: as a next/script it ran after the JS bundle on slow
            networks, so the page painted first and the intro popped in late.
            The overlay stays hidden unless this marks it "play". */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=document.documentElement;var play=["/","/ar","/en"].includes(location.pathname)&&!location.hash&&!location.search&&!sessionStorage.getItem("reload-intro-seen")&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches;d.setAttribute("data-intro",play?"play":"skip");}catch(e){}})();`,
          }}
        />
        {/* Same idea for the team desk's post-sign-in welcome (only on /admin). */}
        <script dangerouslySetInnerHTML={{ __html: WELCOME_BOOTSTRAP }} />
      </head>
      {/* Brand refresh, 2026-12-10: was ${manrope.className}. */}
      <body className={`${inter.className} antialiased`}>
        <Script id="locale-bootstrap" strategy="beforeInteractive">
          {`(function(){try{var k="${LOCALE_COOKIE}";var m=document.cookie.match(new RegExp("(?:^|; )"+k+"=([^;]*)"));var fromCookie=m&&(m[1]==="ar"||m[1]==="en")?m[1]:null;var s=localStorage.getItem(k);var p=location.pathname;var first=p.split("/")[1];var fixed=p==="/"||p==="/privacy"||p==="/terms"||first==="ar"?"ar":first==="en"?"en":null;var l=fixed||fromCookie||(s==="ar"||s==="en"?s:(navigator.language.toLowerCase().startsWith("ar")?"ar":"en"));document.documentElement.lang=l;document.documentElement.dir=l==="ar"?"rtl":"ltr";document.documentElement.dataset.locale=l;localStorage.setItem(k,l);document.cookie=k+"="+l+";path=/;max-age=31536000;SameSite=Lax";}catch(e){}})();`}
        </Script>
        <Script id="theme-bootstrap" strategy="beforeInteractive">
          {`(function(){try{var stored=localStorage.getItem("theme");var dark=stored==="dark"||((!stored||stored==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",dark);document.documentElement.classList.toggle("light",!dark);}catch(e){}})();`}
        </Script>
        <Providers initialLocale={initialLocale}>{children}</Providers>
      </body>
    </html>
  );
}
