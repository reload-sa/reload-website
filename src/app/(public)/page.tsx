import { publicMetadata } from "@/lib/public-site";
import { SalesSchema } from "@/components/sales-schema";
import { SalesHome } from "@/views/sales-home/sales-home";
// Existing QR/hash/query links keep working; canonical points to the Arabic URL.
// Previous homepage (e-commerce support and returns) moved to /ar/commerce on 2026-12-10:
// import { LandingPage } from "@/views/landing";
// import { PublicSchema } from "@/components/public-schema";
export const metadata = publicMetadata("ar");
export default function HomePage() {
  return (
    <>
      <SalesSchema locale="ar" />
      <SalesHome lang="ar" />
    </>
  );
}
