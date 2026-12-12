import { sha256 } from "../_shared/crypto.ts";
import { corsHeaders, env, json } from "../_shared/http.ts";
import { adminClient, userClient } from "../_shared/supabase.ts";
import { zohoOAuthConfig } from "../_shared/zoho.ts";

const SCOPES = [
  "ZohoCRM.org.READ",
  "ZohoCRM.users.READ",
  "ZohoCRM.modules.deals.READ",
  "ZohoCRM.modules.leads.READ",
  "ZohoCRM.modules.contacts.READ",
  "ZohoCRM.modules.notes.READ",
  "ZohoCRM.modules.notes.CREATE",
  "ZohoCRM.modules.tasks.READ",
  "ZohoCRM.modules.tasks.CREATE",
  "ZohoCRM.modules.calls.READ",
  "ZohoCRM.modules.events.READ",
  "ZohoCRM.settings.fields.READ",
  "ZohoCRM.settings.related_lists.READ",
].join(",");

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const authorization = request.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return json({ error: "authentication_required" }, 401);
    const client = userClient(authorization);
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError || !user) return json({ error: "authentication_required" }, 401);
    const body = await request.json();
    const storeId = body?.storeId;
    if (typeof storeId !== "string") return json({ error: "store_required" }, 400);
    const { data: membership } = await client.from("memberships").select("role")
      .eq("store_id", storeId).eq("user_id", user.id).in("role", ["owner", "admin"]).maybeSingle();
    if (!membership) return json({ error: "insufficient_permission" }, 403);

    const config = zohoOAuthConfig();
    const state = `${crypto.randomUUID()}${crypto.randomUUID()}`;
    const { error } = await adminClient().rpc("create_zoho_oauth_state", {
      p_state_hash: await sha256(state),
      p_store_id: storeId,
      p_redirect_path: "/app/integrations",
      p_expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    });
    if (error) throw new Error("zoho_state_create_failed");

    const url = new URL(`${config.accountsServer}/oauth/v2/auth`);
    url.search = new URLSearchParams({
      client_id: config.clientId,
      response_type: "code",
      redirect_uri: config.redirectUri,
      scope: SCOPES,
      access_type: "offline",
      prompt: "consent",
      state,
    }).toString();
    return json({ authorizationUrl: url.toString() }, 200, { "Cache-Control": "no-store" });
  } catch (error) {
    console.error("zoho_oauth_start_failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "zoho_oauth_start_failed" }, 500);
  }
});
