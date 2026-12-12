import { decrypt } from "./crypto.ts";
import { env } from "./http.ts";
import { adminClient } from "./supabase.ts";

export type Sender = {
  store_id: string;
  kind: "internal" | "merchant";
  phone_id: string;
  waba_id: string;
  portfolio_id: string;
  display_number: string;
  enabled: boolean;
  quality_hold: boolean;
  capacity: number | null;
  used: number;
  rate_minor: number | null;
  balance_minor: number;
  reserved_minor: number;
  token_ciphertext?: string | null;
};
export type Template = {
  name: string;
  language: string;
  components: Array<
    {
      type: string;
      text?: string;
      format?: string;
      buttons?: Array<{ type: string; text: string; url?: string }>;
    }
  >;
};
export type Job = {
  id: string;
  store_id: string;
  phone: string;
  name: string;
  template: Template;
  variables: string[];
};

export class CampaignError extends Error {
  constructor(readonly code: string, readonly ambiguous = false) {
    super(code);
  }
}

export const campaignLive = () =>
  Deno.env.get("WHATSAPP_CAMPAIGNS_LIVE") === "true";
export async function campaignRpc<T>(
  admin: ReturnType<typeof adminClient>,
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await admin.rpc(name, args);
  if (error) {
    throw new CampaignError(
      /^[a-z_]+$/.test(error.message)
        ? error.message
        : "campaign_database_error",
    );
  }
  return data as T;
}
export async function senderFor(
  admin: ReturnType<typeof adminClient>,
  store: string,
) {
  return campaignRpc<Sender | null>(admin, "campaign_sender", {
    p_store: store,
  });
}
export async function campaignToken(s: Sender) {
  const shared = env("WHATSAPP_PHONE_NUMBER_ID");
  if (!s.enabled) throw new CampaignError("sender_unavailable");
  if (
    s.kind === "internal" && s.phone_id === shared &&
    s.waba_id === env("WHATSAPP_WABA_ID") &&
    s.store_id === Deno.env.get("WHATSAPP_INTERNAL_CAMPAIGN_STORE_ID")
  ) return env("WHATSAPP_ACCESS_TOKEN");
  if (
    s.kind === "merchant" && s.phone_id !== shared &&
    s.waba_id !== env("WHATSAPP_WABA_ID") && s.token_ciphertext &&
    Deno.env.get("WHATSAPP_MERCHANT_CAMPAIGNS_ENABLED") === "true"
  ) return decrypt(s.token_ciphertext);
  throw new CampaignError("sender_unavailable");
}

export async function graph(token: string, edge: string, payload?: unknown) {
  const version = Deno.env.get("WHATSAPP_GRAPH_VERSION") || "v25.0";
  let response: Response;
  try {
    response = await fetch(`https://graph.facebook.com/${version}/${edge}`, {
      method: payload === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new CampaignError("provider_unavailable", payload !== undefined);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const code = data?.error?.code;
    throw new CampaignError(
      Number.isInteger(code) ? String(code) : `provider_${response.status}`,
      payload !== undefined && response.status >= 500,
    );
  }
  if (!data || data.error) {
    throw new CampaignError("provider_receipt_unknown", payload !== undefined);
  }
  return data;
}
export async function refreshSender(
  admin: ReturnType<typeof adminClient>,
  s: Sender,
  token: string,
) {
  const phone = await graph(
    token,
    `${s.phone_id}?fields=quality_rating,whatsapp_business_manager_messaging_limit`,
  );
  const raw = phone.whatsapp_business_manager_messaging_limit;
  const tiers: Record<string, number> = {
    TIER_50: 50,
    TIER_250: 250,
    TIER_2K: 2000,
    TIER_10K: 10000,
    TIER_100K: 100000,
    TIER_UNLIMITED: 2147483647,
  };
  const cap = raw === "UNLIMITED"
    ? 2147483647
    : tiers[String(raw)] ?? Number(raw);
  await campaignRpc(admin, "campaign_refresh_capacity", {
    p_store: s.store_id,
    p_limit: Number.isInteger(cap) && cap > 0 && cap <= 2147483647 ? cap : null,
    p_quality: String(phone.quality_rating ?? "").toUpperCase(),
  });
}
export function parameterCount(text: string) {
  const found = [...text.matchAll(/{{\s*(\d+)\s*}}/g)].map((match) =>
    Number(match[1])
  );
  const n = Math.max(0, ...found);
  if (
    n > 10 || [...new Set(found)].length !== n ||
    text.replace(/{{\s*[1-9]\d*\s*}}/g, "").match(/{{|}}/)
  ) throw new CampaignError("template_variables_invalid");
  return n;
}

export function templatePayload(job: Job) {
  const parts = job.template.components;
  const body = parts.find((c) => c.type === "BODY")?.text ?? "";
  const n = parameterCount(body);
  if (n !== job.variables.length) {
    throw new CampaignError("template_variables_invalid");
  }
  const components: unknown[] = [];
  if (n) {
    components.push({
      type: "body",
      parameters: job.variables.map((v) => ({
        type: "text",
        text: v === "{name}"
          ? job.name.trim() ||
            (job.template.language.startsWith("ar") ? "عميلنا" : "Customer")
          : v,
      })),
    });
  }
  for (
    const [index, b] of (parts.find((c) => c.type === "BUTTONS")?.buttons ?? [])
      .entries()
  ) {
    if (b.type === "QUICK_REPLY") {
      components.push({
        type: "button",
        sub_type: "quick_reply",
        index: String(index),
        parameters: [{
          type: "payload",
          payload: isOptOut(b.text)
            ? "reload_marketing_opt_out"
            : b.text.slice(0, 120),
        }],
      });
    }
  }
  return {
    name: job.template.name,
    language: { code: job.template.language },
    ...(components.length ? { components } : {}),
  };
}
// Pilot supports body substitutions, text headers/footers, quick replies and static links.
export function supportedTemplate(t: Template) {
  if (
    !Array.isArray(t.components) || !t.components.some((c) => c.type === "BODY")
  ) return false;
  try {
    return t.components.every((c) => {
      switch (c.type) {
        case "BODY":
          parameterCount(c.text ?? "");
          return !!c.text;
        case "HEADER":
          return c.format === "TEXT" && !!c.text && !c.text.includes("{{");
        case "FOOTER":
          return !c.text?.includes("{{");
        case "BUTTONS":
          return (c.buttons ?? []).every((b) =>
            b.type === "QUICK_REPLY" || b.type === "PHONE_NUMBER" ||
            (b.type === "URL" && b.url?.startsWith("https://") &&
              !b.url.includes("{{"))
          );
        default:
          return false;
      }
    });
  } catch {
    return false;
  }
}
export function isOptOut(value: string) {
  const text = value.trim().toLowerCase().replace(/[أإآ]/g, "ا").replace(
    /[.!؟،]+$/g,
    "",
  ).trim();
  return [
    "stop",
    "unsubscribe",
    "stop promotions",
    "reload_marketing_opt_out",
    "الغاء",
    "ايقاف",
    "ايقاف العروض",
    "ايقاف الرسائل الترويجية",
  ].includes(text);
}
export const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
