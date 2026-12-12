import { corsHeaders, json } from "../_shared/http.ts";
import { adminClient, userClient } from "../_shared/supabase.ts";
import { zohoAccessToken, zohoOrganization } from "../_shared/zoho.ts";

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
    const action = body?.action;
    if (typeof storeId !== "string" || !["test", "disconnect"].includes(action)) return json({ error: "invalid_request" }, 400);
    const { data: membership } = await client.from("memberships").select("role")
      .eq("store_id", storeId).eq("user_id", user.id).in("role", ["owner", "admin"]).maybeSingle();
    if (!membership) return json({ error: "insufficient_permission" }, 403);

    const admin = adminClient();
    if (action === "disconnect") {
      const { error } = await admin.rpc("disconnect_zoho_connection", { p_store_id: storeId });
      if (error) throw new Error("zoho_disconnect_failed");
      return json({ disconnected: true });
    }
    const { token, row, apiDomain } = await zohoAccessToken(storeId);
    const org = await zohoOrganization(apiDomain, token);
    if (org.id !== row.external_org_id) return json({ error: "zoho_org_changed" }, 409);
    const now = new Date().toISOString();
    const { data: updated, error } = await admin.from("crm_connections").update({
      status: "CONNECTED", external_org_name: org.company_name ?? org.name ?? "Zoho CRM",
      last_synced_at: now, last_error_code: null, updated_at: now,
    }).eq("id", row.connection_id).eq("store_id", storeId).eq("status", "CONNECTED").select("id").maybeSingle();
    if (error || !updated) return json({ error: "zoho_connection_changed" }, 409);
    return json({ connected: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("zoho_connection_failed", message);
    if (message === "zoho_connection_not_found") return json({ error: message }, 404);
    if (message.startsWith("zoho_refresh_") || message === "zoho_region_mismatch") {
      return json({ error: "zoho_reauthorization_required" }, 409);
    }
    return json({ error: "zoho_connection_failed" }, 502);
  }
});
