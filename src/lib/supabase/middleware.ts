import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { areaOf } from "@/lib/areas";
import { publicLocale } from "@/lib/public-site";
import {
  getSupabaseAnonKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from "@/lib/supabase/env";

/** The request's headers without the two that only this file may set: a caller could send them too. */
export function ownHeaders(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.delete("x-reload-public-locale");
  headers.delete("x-reload-area");
  return headers;
}

export async function updateSession(request: NextRequest) {
  const requestHeaders = ownHeaders(request);
  const locale = publicLocale(request.nextUrl.pathname);
  if (locale) requestHeaders.set("x-reload-public-locale", locale);
  // Only the platform and the team's desk know who somebody is (src/lib/areas.ts).
  const area = areaOf(request.nextUrl.pathname);
  if (area) requestHeaders.set("x-reload-area", area);
  const next = () =>
    NextResponse.next({ request: { headers: requestHeaders } });
  let supabaseResponse = next();

  if (!area || !isSupabaseConfigured) {
    return supabaseResponse;
  }

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        requestHeaders.set("cookie", request.headers.get("cookie") || "");
        supabaseResponse = next();
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtected =
    pathname.startsWith("/app") || pathname.startsWith("/onboarding");

  if (isProtected && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    url.search = "";
    url.searchParams.set("returnUrl", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
