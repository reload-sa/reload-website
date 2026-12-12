import { env, json } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";
import {
  CampaignError,
  campaignLive,
  campaignRpc,
  campaignToken,
  graph,
  type Job,
  refreshSender,
  type Sender,
  senderFor,
  templatePayload,
  uuid,
} from "../_shared/campaign-provider.ts";

type Admin = ReturnType<typeof adminClient>;
async function send(admin: Admin, sender: Sender, token: string, job: Job) {
  let external: string | null = null,
    state = "SENT",
    reason: string | null = null;
  try {
    const response = await graph(
      token,
      `${sender.phone_id}/marketing_messages`,
      {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: job.phone,
        type: "template",
        template: templatePayload(job),
        biz_opaque_callback_data: `reload_campaign:${job.id}`,
        product_policy: "STRICT",
      },
    );
    external = typeof response.messages?.[0]?.id === "string"
      ? response.messages[0].id
      : null;
    if (!external) throw new CampaignError("send_receipt_unknown", true);
  } catch (error) {
    state = error instanceof CampaignError && !error.ambiguous
      ? "FAILED"
      : "HELD";
    reason = error instanceof CampaignError
      ? error.code
      : "send_receipt_unknown";
  }
  await campaignRpc(admin, "campaign_receipt", {
    p_phone: sender.phone_id,
    p_id: job.id,
    p_external: external,
    p_state: state,
    p_error: reason,
  });
  return state;
}

async function alert(admin: Admin) {
  const job = await campaignRpc<
    { message_id: string; conversation_id: string; store_id: string } | null
  >(admin, "campaign_claim_alert");
  if (!job) return;
  let status = "FAILED";
  const inbox = `https://www.reload.sa/app/inbox?conversation=${
    encodeURIComponent(job.conversation_id)
  }`;
  const text =
    `New reply to a Reload campaign. Open the private team Inbox: ${inbox}`;
  try {
    const phone = (Deno.env.get("WHATSAPP_ALERT_RECIPIENT") ?? "").replace(
      /\D/g,
      "",
    );
    if (
      phone &&
      job.store_id === Deno.env.get("WHATSAPP_INTERNAL_CAMPAIGN_STORE_ID")
    ) {
      const open = await campaignRpc<boolean>(admin, "campaign_alert_window", {
        p_store: job.store_id,
        p_phone: phone,
      });
      const template = Deno.env.get("WHATSAPP_CAMPAIGN_ALERT_TEMPLATE");
      if (open || template) {
        const result = await graph(
          env("WHATSAPP_ACCESS_TOKEN"),
          `${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`,
          {
            messaging_product: "whatsapp",
            to: phone,
            ...(open
              ? { type: "text", text: { body: text, preview_url: false } }
              : {
                type: "template",
                template: {
                  name: template,
                  language: {
                    code: Deno.env.get("WHATSAPP_CAMPAIGN_ALERT_LANGUAGE") ||
                      "en_US",
                  },
                },
              }),
          },
        );
        if (result.messages?.[0]?.id) status = "WHATSAPP";
      }
    }
  } catch {
    /* Inbox remains authoritative. Try email on a missing WhatsApp receipt. */
  }
  if (status !== "WHATSAPP") {
    try {
      const email = env("CAMPAIGN_ALERT_EMAIL");
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env("RESEND_API_KEY")}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `campaign-alert/${job.message_id}`,
        },
        body: JSON.stringify({
          from: Deno.env.get("OTP_EMAIL_FROM") ||
            "Reload <no-reply@notify.reload.sa>",
          to: [email],
          subject: "New Reload campaign reply",
          text,
        }),
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      });
      const receipt = await response.json().catch(() => null);
      if (response.ok && receipt?.id) status = "EMAIL";
      else if (response.status >= 500 || response.ok) status = "UNCERTAIN";
    } catch {
      status = "UNCERTAIN";
    }
  }
  await campaignRpc(admin, "campaign_finish_alert", {
    p_message: job.message_id,
    p_status: status,
  });
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }
  try {
    const { ticket } = await request.json();
    const admin = adminClient();
    if (
      !uuid(ticket) ||
      !await campaignRpc(admin, "campaign_consume_ticket", { p_ticket: ticket })
    ) return json({ error: "invalid_ticket" }, 403);
    if (!campaignLive()) return json({ processed: 0, enabled: false });
    await campaignRpc(admin, "campaign_advance");
    const stores = await campaignRpc<string[]>(admin, "campaign_due_senders");
    const deadline = Date.now() + 38000;
    const results = await Promise.allSettled(
      stores.map(async (store) => {
        const sender = await senderFor(admin, store);
        if (!sender) return 0;
        const token = await campaignToken(sender);
        await refreshSender(admin, sender, token);
        let processed = 0;
        for (let i = 0; i < 20 && Date.now() < deadline; i++) {
          const job = await campaignRpc<Job | null>(admin, "campaign_claim", {
            p_store: store,
            p_phone_id: sender.phone_id,
          });
          if (!job) break;
          const state = await send(admin, sender, token, job);
          processed++;
          if (state === "HELD") break;
        }
        return processed;
      }).concat([(async () => {
        for (let i = 0; i < 8 && Date.now() < deadline; i++) await alert(admin);
        return 0;
      })()]),
    );
    await campaignRpc(admin, "campaign_advance");
    return json({
      processed: results.reduce(
        (n, r) => n + (r.status === "fulfilled" ? r.value : 0),
        0,
      ),
      errors: results.filter((r) => r.status === "rejected").length,
    });
  } catch {
    return json({ error: "campaign_worker_failed" }, 500);
  }
});
