import { encrypt, sha256 } from "../_shared/crypto.ts";
import { env } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";
import { ZOHO_ACCOUNTS_SERVER, zohoApiDomain, zohoOrganization, zohoOAuthConfig } from "../_shared/zoho.ts";

function redirect(path: string, status: string) {
  const target = new URL(path, env("APP_URL"));
  target.searchParams.set("zoho", status);
  return Response.redirect(target.toString(), 302);
}

Deno.serve(async (request) => {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const state = requestUrl.searchParams.get("state");
  if (requestUrl.searchParams.has("error") || !code || !state) return redirect("/app/integrations", "cancelled");

  try {
    const admin = adminClient();
    const { data: states, error: stateError } = await admin.rpc("consume_zoho_oauth_state", { p_state_hash: await sha256(state) });
    const savedState = states?.[0];
    if (stateError || !savedState) return redirect("/app/integrations", "invalid_state");

    const config = zohoOAuthConfig();
    const response = await fetch(`${ZOHO_ACCOUNTS_SERVER}/oauth/v2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        code,
      }),
      signal: AbortSignal.timeout(12_000),
      redirect: "error",
    });
    if (!response.ok) throw new Error(`zoho_token_exchange_${response.status}`);
    const token = await response.json();
    if (typeof token.access_token !== "string" || typeof token.refresh_token !== "string") throw new Error("zoho_refresh_token_missing");
    const apiDomain = zohoApiDomain(token.api_domain);
    const org = await zohoOrganization(apiDomain, token.access_token);
    const scopes = typeof token.scope === "string" ? token.scope.split(/[ ,]+/).filter(Boolean) : [];
    const expiresAt = new Date(Date.now() + Number(token.expires_in ?? 3600) * 1000).toISOString();
    const { error: saveError } = await admin.rpc("finalize_zoho_connection", {
      p_store_id: savedState.store_id,
      p_external_org_id: org.id,
      p_external_org_name: org.company_name ?? org.name ?? "Zoho CRM",
      p_scopes: scopes,
      p_token_expires_at: expiresAt,
      p_access_token_ciphertext: await encrypt(token.access_token),
      p_refresh_token_ciphertext: await encrypt(token.refresh_token),
      p_accounts_server: ZOHO_ACCOUNTS_SERVER,
      p_api_domain: apiDomain,
    });
    if (saveError) {
      const status = saveError.message.includes("zoho_org_already_connected") ? "already_connected" : "save_failed";
      return redirect(savedState.redirect_path, status);
    }
    return redirect(savedState.redirect_path, "connected");
  } catch (error) {
    console.error("zoho_oauth_callback_failed", error instanceof Error ? error.message : "unknown");
    return redirect("/app/integrations", "error");
  }
});
