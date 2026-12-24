import type { Metadata } from "next";
import type { Locale } from "@/lib/locale-server";
export const SITE_URL = "https://www.reload.sa";
/** Public pages in both languages. Arabic has the plain address, English is under /en. */
const PUBLIC = ["/", "/privacy", "/terms"];
/** The language that a public page's address fixes; null for every other page (sign-in, the workspace, the team desk). */
export function publicLocale(path: string): Locale | null {
  const first = path.split("/")[1];
  return first === "ar" || first === "en" ? first : PUBLIC.includes(path) ? "ar" : null;
}
/** The address of a public page in a language: "/privacy" and "en" make "/en/privacy". */
export function inLanguage(path: string, locale: Locale) {
  const page = path.replace(/^\/(?:ar|en)(?=\/|$)/, "") || "/";
  return locale === "en" ? `/en${page === "/" ? "" : page}` : page;
}
export function publicPath(locale: Locale) {
  return `/${locale}`;
}
/** The homepage as visitors open it: Arabic at the root, English at /en. */
export function homePath(locale: Locale) {
  return inLanguage("/", locale);
}
// React homepage: sales pipeline positioning (Aziz's handoff, 2026-12-10).
export const HOME_COPY = {
  ar: {
    title: "اعرف وين تتسرب الإيرادات في البايبلاين | ريلود",
    description:
      "نموك يتسرب من البايبلاين؟ ريلود يجمع خبرة مبيعات من داخل الستارت أبات السعودية مع الذكاء الاصطناعي، يلقى وين تتسرب الإيرادات ويساعد فريقك يقفل الديلز.",
  },
  en: {
    title: "Find Where Revenue Leaks in Your Pipeline | Reload",
    description:
      "Is your growth leaking from the pipeline? Reload combines sales expertise from inside Saudi startups with AI to find where revenue leaks and help your team close more deals.",
  },
} as const;
/** Search and share tags of the homepage, which exists in both languages. */
export function publicMetadata(locale: Locale): Metadata {
  const { title, description } = HOME_COPY[locale];
  const url = SITE_URL + publicPath(locale);
  const image = `${SITE_URL}/brand/hero-${locale}.jpg`;
  return {
    title,
    description,
    metadataBase: new URL(SITE_URL),
    alternates: {
      canonical: url,
      languages: {
        ar: SITE_URL + publicPath("ar"),
        en: SITE_URL + publicPath("en"),
        "x-default": SITE_URL + publicPath("ar"),
      },
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large" },
    },
    openGraph: {
      title,
      description,
      type: "website",
      url,
      siteName: "Reload | ريلود",
      locale: locale === "ar" ? "ar_SA" : "en_US",
      alternateLocale: locale === "ar" ? ["en_US"] : ["ar_SA"],
      images: [
        {
          url: image,
          width: 1600,
          height: 900,
          alt: locale === "ar" ? "ريلود: مبيعات أكثر، بنفس الفريق ونفس الليدات" : "Reload: more sales, with the same team and the same leads",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
