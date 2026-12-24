import { LegalPage, legalMetadata } from "@/views/legal";

/** In English: /ar/privacy leads to /privacy (next.config.ts), and no other language has pages. */
export const metadata = legalMetadata("privacy", "en");

export default function Page() {
  return <LegalPage page="privacy" locale="en" />;
}
