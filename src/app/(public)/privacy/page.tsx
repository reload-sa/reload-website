import { LegalPage, legalMetadata } from "@/views/legal";

export const metadata = legalMetadata("privacy", "ar");

export default function Page() {
  return <LegalPage page="privacy" locale="ar" />;
}
