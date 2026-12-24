import type { MetadataRoute } from "next";
import { LEGAL_DRAFT } from "@/lib/legal";
import { SITE_URL, homePath, inLanguage } from "@/lib/public-site";

export default function sitemap(): MetadataRoute.Sitemap {
  const home = (locale: "ar" | "en") => SITE_URL + homePath(locale);
  // Do not fabricate a fresh lastModified timestamp on every request/build.
  return [
    ...(["ar", "en"] as const).map((locale) => ({
      url: home(locale),
      alternates: {
        languages: { ar: home("ar"), en: home("en"), "x-default": home("ar") },
      },
    })),
    // Not while they are drafts: those are kept out of search.
    ...(LEGAL_DRAFT ? [] : ["/privacy", "/terms"].flatMap((page) => (["ar", "en"] as const).map((locale) => ({ url: SITE_URL + inLanguage(page, locale) })))),
  ];
}
