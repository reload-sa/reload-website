import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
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
      // The address printed on every event QR code. Not permanent (307), so
      // browsers don't cache it: point it somewhere new and the printed codes
      // follow.
      { source: "/qr", destination: "/interest", permanent: false },
      // Short public links resolve to the Arabic default, like "/".
      { source: "/pricing", destination: "/ar/pricing", permanent: true },
      { source: "/faq", destination: "/ar/faq", permanent: true },
      { source: "/how-it-works", destination: "/ar/how-it-works", permanent: true },
    ];
  },
};

export default nextConfig;
