import { env } from "./http.ts";
import { adminClient } from "./supabase.ts";
import { campaignRpc, isOptOut, uuid } from "./campaign-provider.ts";

type Admin = ReturnType<typeof adminClient>;
export const campaignEventsEnabled = () =>
  Deno.env.get("WHATSAPP_CAMPAIGNS_INBOUND") === "true";

export function campaignTime(value: unknown, fallback = Date.now()) {
  const raw = Number(value);
  const ms = raw > 0 && raw * 1000 < Date.now() + 300000
    ? raw * 1000
    : fallback;
  return new Date(ms).toISOString();
}

export async function campaignWebhook(
  admin: Admin,
  waba: string,
  field: string,
  value: Record<string, any>,
  at: unknown,
) {
  const phone = String(
    value.metadata?.phone_number_id ?? value.phone_number_id ?? "",
  );
  const statusAt = campaignTime(at);
  if (
    field === "message_template_status_update" && value.message_template_id &&
    /^[A-Z_]{2,40}$/.test(value.event ?? "")
  ) {
    await campaignRpc(admin, "campaign_account_event", {
      p_waba: waba,
      p_phone: null,
      p_template: String(value.message_template_id),
      p_status: value.event,
      p_reason: typeof value.reason === "string" ? value.reason : null,
      p_at: statusAt,
    });
  }
  if (
    ["phone_number_quality_update", "message_template_quality_update"].includes(
      field,
    )
  ) {
    const rating = String(
      value.new_quality_score ?? value.current_quality_update_event ??
        value.event ?? value.quality_rating ?? "",
    ).toUpperCase();
    await campaignRpc(admin, "campaign_account_event", {
      p_waba: waba,
      p_phone: phone || null,
      p_template:
        field === "message_template_quality_update" && value.message_template_id
          ? String(value.message_template_id)
          : null,
      p_status: rating,
      p_reason: null,
      p_at: statusAt,
    });
  }
  for (const status of value.statuses ?? []) {
    const state = String(status.status ?? "").toUpperCase();
    const matched = /^reload_campaign:([a-f0-9-]+)$/.exec(
      String(status.biz_opaque_callback_data ?? ""),
    );
    const candidate = matched?.[1];
    if (
      !phone || typeof status.id !== "string" ||
      !["SENT", "DELIVERED", "READ", "FAILED"].includes(state)
    ) continue;
    await campaignRpc(admin, "campaign_receipt", {
      p_phone: phone,
      p_id: uuid(candidate) ? candidate : null,
      p_external: status.id,
      p_state: state,
      p_error: status.errors?.[0]?.code ? String(status.errors[0].code) : null,
      p_at: campaignTime(status.timestamp),
    });
  }
}

export async function captureCampaignReply(
  admin: Admin,
  phoneId: string,
  waId: string,
  message: {
    id?: string;
    type?: string;
    timestamp?: string;
    context?: { id?: string };
    button?: { text?: string; payload?: string };
  },
  input: string,
  route: string | null,
) {
  return campaignRpc<
    {
      store_id: string;
      conversation_id: string;
      language: "en" | "ar";
      acknowledge: boolean;
    } | null
  >(admin, "campaign_capture_reply", {
    p_phone_id: phoneId,
    p_phone: waId,
    p_message: message.id,
    p_context: message.context?.id || null,
    p_routed_store: route,
    p_body: message.button?.text || input,
    p_kind: ["interactive", "button"].includes(message.type ?? "")
      ? "INTERACTIVE"
      : message.type === "text"
      ? "TEXT"
      : "UNSUPPORTED",
    p_at: campaignTime(message.timestamp),
    p_opt_out: isOptOut(input) || isOptOut(message.button?.text ?? ""),
  });
}

export function campaignSharedPhone(phone: string) {
  return phone === env("WHATSAPP_PHONE_NUMBER_ID");
}
