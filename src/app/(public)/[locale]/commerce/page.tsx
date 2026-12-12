import { notFound } from "next/navigation";
import { publicMetadata } from "@/lib/public-site";
import { PublicSchema } from "@/components/public-schema";
import { LandingPage } from "@/views/landing";
// The e-commerce product homepage (WhatsApp support, products and returns).
// It was the site root until 2026-12-10, when the sales pipeline homepage took over.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== "ar" && locale !== "en") notFound();
  return publicMetadata(locale, "commerce");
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
      <PublicSchema locale={locale} page="commerce" />
      <LandingPage />
    </>
  );
}
