import { encrypt } from "./crypto.ts";
import { env } from "./http.ts";
import { adminClient } from "./supabase.ts";
import {
  CampaignError,
  campaignRpc,
  graph,
  uuid,
} from "./campaign-provider.ts";

type Admin = ReturnType<typeof adminClient>;
const digits = (value: unknown): value is string =>
  typeof value === "string" && /^\d{5,30}$/.test(value);
export function campaignSignupAvailable() {
  return Deno.env.get("WHATSAPP_EMBEDDED_SIGNUP_ENABLED") === "true" &&
    digits(Deno.env.get("WHATSAPP_META_APP_ID")) &&
    digits(Deno.env.get("WHATSAPP_META_SIGNUP_CONFIG_ID"));
}
export async function startCampaignSignup(
  admin: Admin,
  store: string,
  actor: string,
) {
  if (!campaignSignupAvailable()) throw new CampaignError("signup_unavailable");
  const attempt = await campaignRpc<string>(admin, "campaign_signup_start", {
    p_store: store,
    p_actor: actor,
  });
  return {
    attempt,
    appId: env("WHATSAPP_META_APP_ID"),
    configId: env("WHATSAPP_META_SIGNUP_CONFIG_ID"),
    version: Deno.env.get("WHATSAPP_GRAPH_VERSION") || "v25.0",
  };
}
export async function finishCampaignSignup(
  admin: Admin,
  store: string,
  actor: string,
  body: Record<string, unknown>,
) {
  if (!campaignSignupAvailable()) throw new CampaignError("signup_unavailable");
  const { attempt, code, phoneId, wabaId, businessId, coexistence } = body;
  if (
    !uuid(attempt) || typeof code !== "string" || !code || code.length > 4096 ||
    !digits(phoneId) || !digits(wabaId)
  ) {
    throw new CampaignError("signup_incomplete");
  }
  if (
    phoneId === env("WHATSAPP_PHONE_NUMBER_ID") ||
    wabaId === env("WHATSAPP_WABA_ID")
  ) throw new CampaignError("sender_unavailable");
  if (
    !await campaignRpc<boolean>(admin, "campaign_signup_consume", {
      p_store: store,
      p_actor: actor,
      p_id: attempt,
    })
  ) throw new CampaignError("signup_incomplete");
  const version = Deno.env.get("WHATSAPP_GRAPH_VERSION") || "v25.0";
  const clientId = env("WHATSAPP_META_APP_ID");
  const secret = env("WHATSAPP_APP_SECRET");
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: secret,
    code,
  });
  const response = await fetch(
    `https://graph.facebook.com/${version}/oauth/access_token?${params}`,
    {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { Accept: "application/json" },
    },
  ).catch(() => null);
  const payload = await response?.json().catch(() => null);
  const token = payload?.access_token;
  if (!response?.ok || typeof token !== "string" || !token) {
    throw new CampaignError("signup_exchange_failed");
  }
  const info = await graph(
    `${clientId}|${secret}`,
    `debug_token?${new URLSearchParams({ input_token: token })}`,
  );
  const scopes = Array.isArray(info.data?.scopes) ? info.data.scopes : [];
  if (
    info.data?.is_valid !== true || String(info.data?.app_id) !== clientId ||
    !["whatsapp_business_management", "whatsapp_business_messaging"].every(
      (scope) => scopes.includes(scope),
    )
  ) {
    throw new CampaignError("signup_permissions_missing");
  }
  let cursor = "";
  let display = "";
  for (let i = 0; i < 10; i++) {
    const query = new URLSearchParams({
      fields: "id,display_phone_number",
      limit: "100",
    });
    if (cursor) query.set("after", cursor);
    const page = await graph(token, `${wabaId}/phone_numbers?${query}`);
    const match = Array.isArray(page.data) &&
      page.data.find((number: { id?: string }) =>
        String(number.id) === phoneId
      );
    if (typeof match?.display_phone_number === "string") {
      display = match.display_phone_number;
      break;
    }
    if (
      !page.paging?.next || typeof page.paging?.cursors?.after !== "string" ||
      cursor === page.paging.cursors.after
    ) break;
    cursor = page.paging.cursors.after;
  }
  if (!display) throw new CampaignError("signup_phone_not_verified");
  await campaignRpc(admin, "campaign_signup_save", {
    p_store: store,
    p_actor: actor,
    p_phone: phoneId,
    p_display: display.slice(0, 60),
    p_waba: wabaId,
    p_portfolio: digits(businessId) ? businessId : null,
    p_mode: coexistence === true,
    p_token: await encrypt(token),
  });
  return { pending: true };
}
