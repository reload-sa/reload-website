import type { NextConfig } from "next";

// Reload is a CRM product for companies since 2026-12-24. The pages for online
// stores are gone for good (308), so search engines drop them. Prices, questions
// and "how it works" are sections of the homepage now; 307, because browsers
// keep a 308 for ever and such a page may come back.
const HOME_SECTIONS = { pricing: "#book", faq: "#faq", "how-it-works": "#how" };
// The address printed on every event QR code, and the sign-up page it opened
// before. The form hands "from" on, so the team desk can tell an event's
// requests from the others. In the language chosen on the site, else the phone's.
const FORMS = { "/qr": "?from=event#book", "/interest": "#book", "/signup": "#book" };
const LANGUAGE = "relod-language"; // LOCALE_COOKIE in src/lib/locale-server.ts
const REMOVED = ["commerce", "guides", "solutions", "tools", "return-policy-template"];

// Report-Only CSP listing the real sources used by the static marketing pages
// (public/site/*.html: Google Fonts, cdnjs for GSAP/Three.js, unpkg for Lenis)
// and the closed app/admin routes (Supabase, Meta SDK if reopened).
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://unpkg.com https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "manifest-src 'self'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
    ];
  },
  // The sales app homepage is static HTML in public/site (2026-12-22). These
  // rewrites run before the app routes, so they replace only "/" and "/en".
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/site/ar.html" },
        { source: "/en", destination: "/site/en.html" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      // "/ar" served the previous homepage. Not permanent, so a rollback applies at once.
      { source: "/ar", destination: "/", permanent: false },
      // Arabic pages have no language in their address, like the homepage.
      { source: "/ar/:page(privacy|terms)", destination: "/:page", permanent: false },
      // Not permanent (307), so browsers don't cache it: point it somewhere new
      // and the printed codes follow.
      ...Object.entries(FORMS).flatMap(([source, form]) => [
        { source, has: [{ type: "cookie" as const, key: LANGUAGE, value: "en" }], destination: `/en${form}`, permanent: false },
        {
          source,
          missing: [
            { type: "cookie" as const, key: LANGUAGE, value: "ar" },
            { type: "header" as const, key: "accept-language", value: ".*ar.*" },
          ],
          destination: `/en${form}`,
          permanent: false,
        },
        { source, destination: `/${form}`, permanent: false },
      ]),
      ...Object.entries(HOME_SECTIONS).flatMap(([page, section]) => [
        { source: `/${page}`, destination: `/${section}`, permanent: false },
        { source: `/ar/${page}`, destination: `/${section}`, permanent: false },
        { source: `/en/${page}`, destination: `/en${section}`, permanent: false },
      ]),
      ...REMOVED.flatMap((page) => [
        { source: `/ar/${page}/:rest*`, destination: "/", permanent: true },
        { source: `/en/${page}/:rest*`, destination: "/en", permanent: true },
      ]),
      { source: "/commerce", destination: "/", permanent: true },
      { source: "/return/:rest*", destination: "/", permanent: true },
      // The share pictures of the store product, still named by pages of the product platform.
      { source: "/brand/reload-share-:locale(ar|en).png", destination: "/brand/og-:locale.png", permanent: false },
      // Store screens of the workspace, still linked from old messages. WhatsApp
      // campaigns, and the inbox that shows their replies, are still there: off
      // the menu until it is decided what becomes of them.
      {
        source: "/app/:page(billing|cases|knowledge|policies|reports|shipping)/:rest*",
        destination: "/app",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
