import { areaOf } from "@/lib/areas";
import { ownPath } from "@/lib/own-path";
import { createClient } from "@/lib/supabase/server";

/**
 * A relative address on purpose: behind the platform's proxy, request.url has
 * the address this server listens on (0.0.0.0:3000), not the public one.
 */
const go = (path: string) => new Response(null, { status: 307, headers: { Location: path } });

/** Where the sign-in link and Google come back to. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const next = ownPath(searchParams.get("next")) ?? "/app";
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return go(next);
  }
  // Used, expired, or opened in a browser that did not ask for it: the page says
  // so, and keeps where they were going. A refusal can also be in the part after
  // "#", which only the page sees. The team has a sign-in page of its own.
  const team = areaOf(next) === "team";
  const ask = new URLSearchParams();
  if (code || searchParams.has("error")) ask.set("error", "link");
  if (next !== "/app" && !team) ask.set("returnUrl", next);
  return go(`${team ? "/admin/login" : "/auth"}${ask.size ? `?${ask}` : ""}`);
}
