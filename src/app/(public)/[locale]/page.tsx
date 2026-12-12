import { notFound } from "next/navigation";
import { publicMetadata } from "@/lib/public-site";
import { SalesSchema } from "@/components/sales-schema";
import { SalesHome } from "@/views/sales-home/sales-home";
// The e-commerce homepage that lived here moved to /[locale]/commerce on 2026-12-10.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== "ar" && locale !== "en") notFound();
  return publicMetadata(locale);
}
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== "ar" && locale !== "en") notFound();
  return (
    <>
      <SalesSchema locale={locale} />
      <SalesHome lang={locale} />
    </>
  );
}
