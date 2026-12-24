import { notFound } from "next/navigation";
import { publicMetadata } from "@/lib/public-site";
import { SalesSchema } from "@/components/sales-schema";
import { SalesHome } from "@/views/sales-home/sales-home";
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
