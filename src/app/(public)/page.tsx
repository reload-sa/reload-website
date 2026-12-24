import { publicMetadata } from "@/lib/public-site";
import { SalesSchema } from "@/components/sales-schema";
import { SalesHome } from "@/views/sales-home/sales-home";
// Existing QR/hash/query links keep working; canonical points to the Arabic URL.
export const metadata = publicMetadata("ar");
export default function HomePage() {
  return (
    <>
      <SalesSchema locale="ar" />
      <SalesHome lang="ar" />
    </>
  );
}
