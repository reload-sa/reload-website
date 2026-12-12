import { decrypt, encrypt } from "./crypto.ts";
import { adminClient } from "./supabase.ts";
import { env } from "./http.ts";

// Keep Zoho OAuth and API traffic in the organisation's regional data centre.
export const ZOHO_ACCOUNTS_SERVER = "https://accounts.zoho.sa";
const ZOHO_API_HOSTS = new Set([
  "www.zohoapis.sa",
  "sandbox.zohoapis.sa",
  "developer.zohoapis.sa",
]);

export function zohoApiDomain(value: unknown) {
  if (typeof value !== "string") throw new Error("zoho_api_domain_invalid");
  const url = new URL(value);
  if (url.protocol !== "https:" || !ZOHO_API_HOSTS.has(url.hostname) || url.pathname !== "/") {
    throw new Error("zoho_api_domain_invalid");
  }
  return url.origin;
}

export function zohoOAuthConfig() {
  const redirectUri = env("ZOHO_REDIRECT_URI");
  if (redirectUri !== "https://clwczcvxosudfevjznmk.supabase.co/functions/v1/zoho-oauth-callback") {
    throw new Error("zoho_redirect_uri_invalid");
  }
  return {
    clientId: env("ZOHO_CLIENT_ID"),
    clientSecret: env("ZOHO_CLIENT_SECRET"),
    redirectUri,
    accountsServer: ZOHO_ACCOUNTS_SERVER,
  };
}

type Credential = {
  connection_id: string;
  external_org_id: string;
  access_token_ciphertext: string;
  refresh_token_ciphertext: string;
  token_expires_at: string | null;
  accounts_server: string;
  api_domain: string;
};

async function credential(storeId: string): Promise<Credential> {
  const { data, error } = await adminClient().rpc("get_zoho_credential", { p_store_id: storeId });
  if (error || !data?.[0]) throw new Error("zoho_connection_not_found");
  return data[0] as Credential;
}

export async function zohoAccessToken(storeId: string) {
  const row = await credential(storeId);
  const config = zohoOAuthConfig();
  if (row.accounts_server !== config.accountsServer) throw new Error("zoho_region_mismatch");
  const apiDomain = zohoApiDomain(row.api_domain);
  if (row.token_expires_at && Date.parse(row.token_expires_at) > Date.now() + 120_000) {
    return { token: await decrypt(row.access_token_ciphertext), row, apiDomain };
  }
  const response = await fetch(`${config.accountsServer}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: await decrypt(row.refresh_token_ciphertext),
    }),
    signal: AbortSignal.timeout(10_000),
    redirect: "error",
  });
  if (!response.ok) throw new Error(`zoho_refresh_${response.status}`);
  const token = await response.json();
  if (typeof token.access_token !== "string" || token.api_domain !== undefined && zohoApiDomain(token.api_domain) !== apiDomain) {
    throw new Error("zoho_refresh_response_invalid");
  }
  const expiresAt = new Date(Date.now() + Number(token.expires_in ?? 3600) * 1000).toISOString();
  const { error } = await adminClient().rpc("rotate_zoho_access_token", {
    p_connection_id: row.connection_id,
    p_access_token_ciphertext: await encrypt(token.access_token),
    p_token_expires_at: expiresAt,
  });
  if (error) throw new Error("zoho_refresh_save_failed");
  return { token: token.access_token as string, row: { ...row, token_expires_at: expiresAt }, apiDomain };
}

export async function zohoOrganization(apiDomain: string, accessToken: string) {
  const safeDomain = zohoApiDomain(apiDomain);
  const response = await fetch(`${safeDomain}/crm/v8/org`, {
    headers: { Authorization: `Zoho-oauthtoken ${accessToken}`, Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
    redirect: "error",
  });
  if (!response.ok) throw new Error(`zoho_org_${response.status}`);
  const body = await response.json();
  const org = Array.isArray(body.org) ? body.org[0] : null;
  if (!org || typeof org.id !== "string") throw new Error("zoho_org_response_invalid");
  return org as { id: string; company_name?: string; name?: string };
}
