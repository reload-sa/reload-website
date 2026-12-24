import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/views/auth";

export const metadata: Metadata = { title: "تسجيل الدخول | Sign in | ريلود" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AuthPage />
    </Suspense>
  );
}
