import { LegalPage, legalMetadata } from "@/views/legal";

export const metadata = legalMetadata("terms", "ar");

export default function Page() {
  return <LegalPage page="terms" locale="ar" />;
}
