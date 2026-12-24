import { LegalPage, legalMetadata } from "@/views/legal";

/** In English: /ar/terms leads to /terms (next.config.ts), and no other language has pages. */
export const metadata = legalMetadata("terms", "en");

export default function Page() {
  return <LegalPage page="terms" locale="en" />;
}
