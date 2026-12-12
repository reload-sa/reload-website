import { SITE_URL, PUBLIC_COPY, publicPath } from "@/lib/public-site";
import type { Locale } from "@/lib/locale-server";
import content from "@/views/sales-home/content.json";

/**
 * Structured data for the sales pipeline homepage (2026-12-10): Organization
 * with both founders, WebSite, WebPage and FAQPage built from the FAQ that is
 * visible on the page (both tabs). hreflang lives in publicMetadata().
 */
export function SalesSchema({ locale }: { locale: Locale }) {
  const d = content[locale];
  const url = SITE_URL + publicPath(locale);
  const founders = d.founders.map((f, i) => ({
    "@type": "Person",
    "@id": `${SITE_URL}/#founder-${i + 1}`,
    name: f[1],
    jobTitle: f[2],
    description: f[4],
    image: SITE_URL + f[0],
    worksFor: { "@id": `${SITE_URL}/#organization` },
  }));
  const graph = [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Reload",
      alternateName: "ريلود",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/brand/reload-icon-512.png`, width: 512, height: 512 },
      description: PUBLIC_COPY[""][locale].description,
      email: "info@reload.sa",
      address: { "@type": "PostalAddress", addressCountry: "SA" },
      areaServed: "SA",
      knowsLanguage: ["ar", "en"],
      founder: founders.map((f) => ({ "@id": f["@id"] })),
      sameAs: ["https://wa.me/966552362631"],
    },
    ...founders,
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Reload | ريلود",
      url: SITE_URL,
      inLanguage: ["ar", "en"],
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "WebPage",
      "@id": `${url}#page`,
      url,
      name: PUBLIC_COPY[""][locale].title,
      description: PUBLIC_COPY[""][locale].description,
      inLanguage: locale,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      inLanguage: locale,
      mainEntity: [...d.faqs, ...d.faqs2].map((q) => ({
        "@type": "Question",
        name: q[0],
        acceptedAnswer: { "@type": "Answer", text: q[1] },
      })),
    },
  ];
  return (
    <script
      type="application/ld+json"
      // JSON from our own content file; "<" is escaped so it can't close the tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }}
    />
  );
}
