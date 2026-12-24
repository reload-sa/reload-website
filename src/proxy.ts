import { NextResponse, type NextRequest } from "next/server";
import { answers, areaOf } from "@/lib/areas";
import { LOCALE_COOKIE, resolveRequestLocale } from "@/lib/locale-server";
import { homePath } from "@/lib/public-site";
import { ownHeaders, updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  // The name the visitor typed: behind the platform's proxy nextUrl has the
  // address this server listens on.
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(":")[0];
  if (host === "reload.sa") {
    const { pathname, search } = request.nextUrl;
    return NextResponse.redirect(`https://www.reload.sa${pathname}${search}`, 308);
  }
  return answers(request.nextUrl.pathname) ? updateSession(request) : closed(request);
}

/**
 * An area that this host keeps closed (src/lib/areas.ts). The team's desk
 * answers 404. An old link to sign-in or to a workspace leads to the demo form:
 * 307, because the area may open one day.
 */
function closed(request: NextRequest) {
  const url = request.nextUrl.clone();
  if (areaOf(url.pathname) === "team") {
    if (/^\/api\//i.test(url.pathname)) return NextResponse.json({ error: "not_found" }, { status: 404 });
    // No route has an address like this one, so Next answers with its own 404
    // page. One part only would be taken for a language, and the router's
    // requests would get 200.
    url.pathname = "/_closed/no/page";
    url.search = "";
    return NextResponse.rewrite(url, { request: { headers: ownHeaders(request) } });
  }
  url.pathname = homePath(resolveRequestLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language") ?? undefined));
  url.search = "";
  url.hash = "#book";
  return NextResponse.redirect(url, { status: 307, headers: { "Cache-Control": "no-store" } });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    // Always, also when an address below them ends like a picture.
    "/(admin|api|app|auth|onboarding)/:path*",
  ],
};
