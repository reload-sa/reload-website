type Handler = (request: Request) => Response | Promise<Response>;
let handler: Handler | undefined;
const serve = Deno.serve;
Deno.serve = ((fn: Handler) => {
  handler = fn;
  return {};
}) as typeof Deno.serve;
try {
  await import("../whatsapp-campaign-worker/index.ts");
} finally {
  Deno.serve = serve;
}

Deno.test("worker uses marketing API, handles recipient cap once, and falls back to Resend", async () => {
  const settings = {
    SUPABASE_URL: "https://database.test",
    SUPABASE_SECRET_KEY: "fixture",
    WHATSAPP_CAMPAIGNS_LIVE: "true",
    WHATSAPP_PHONE_NUMBER_ID: "100",
    WHATSAPP_WABA_ID: "200",
    WHATSAPP_INTERNAL_CAMPAIGN_STORE_ID: "internal",
    WHATSAPP_ACCESS_TOKEN: "fixture",
    WHATSAPP_ALERT_RECIPIENT: "966500000099",
    WHATSAPP_CAMPAIGN_ALERT_TEMPLATE: "",
    RESEND_API_KEY: "fixture",
    CAMPAIGN_ALERT_EMAIL: "team@example.invalid",
  };
  const previous = Object.keys(settings).map((key) => Deno.env.get(key));
  for (const [key, value] of Object.entries(settings)) Deno.env.set(key, value);
  const originalFetch = fetch;
  const calls: { name: string; data: Record<string, unknown> }[] = [];
  let claims = 0;
  let alerts = 0;
  globalThis.fetch = async (request, init) => {
    const url = new URL(
      request instanceof Request ? request.url : String(request),
    );
    const raw = init?.body ??
      (request instanceof Request ? await request.clone().text() : null);
    const data = raw ? JSON.parse(String(raw)) : {};
    const name = url.pathname.split("/").pop() ?? "";
    calls.push({ name, data });
    const respond = (v: unknown, status = 200) => Response.json(v, { status });
    if (url.hostname === "graph.facebook.com") {
      if (name === "100") {
        return respond({
          quality_rating: "GREEN",
          whatsapp_business_manager_messaging_limit: "TIER_250",
        });
      }
      if (name === "marketing_messages") {
        return respond({ error: { code: 131049 } }, 400);
      }
      throw Error("unexpected Graph send");
    }
    if (url.hostname === "api.resend.com") {
      return respond({ id: "fixture-mail" });
    }
    if (url.hostname !== "database.test") {
      throw Error("unexpected external URL");
    }
    switch (name) {
      case "campaign_consume_ticket":
        return respond(true);
      case "campaign_advance":
      case "campaign_refresh_capacity":
      case "campaign_finish_alert":
        return respond(null);
      case "campaign_due_senders":
        return respond(["internal"]);
      case "campaign_sender":
        return respond({
          store_id: "internal",
          kind: "internal",
          phone_id: "100",
          waba_id: "200",
          enabled: true,
        });
      case "campaign_claim":
        return respond(
          ++claims === 1
            ? {
              id: "12345678-1111-4111-8111-123456789012",
              store_id: "internal",
              phone: "966500000001",
              name: "Test",
              variables: [],
              template: {
                name: "demo_offer",
                language: "ar",
                components: [{ type: "BODY", text: "Demo" }],
              },
            }
            : null,
        );
      case "campaign_claim_alert":
        return respond(
          ++alerts === 1
            ? {
              store_id: "internal",
              message_id: "fixture-reply",
              conversation_id: "fixture-conversation",
            }
            : null,
        );
      case "campaign_alert_window":
        return respond(false);
      case "campaign_receipt":
        return respond(true);
      default:
        throw Error("unexpected RPC");
    }
  };
  try {
    if (!handler) throw Error("missing handler");
    const response = await handler(
      new Request("http://fixture.invalid/worker", {
        method: "POST",
        body: JSON.stringify({
          ticket: "12345678-1111-4111-8111-123456789012",
        }),
      }),
    );
    const summary = await response.json();
    if (summary.processed !== 1 || summary.errors !== 0) {
      throw Error("unexpected worker result");
    }
    const outbound = calls.filter((x) => x.name === "marketing_messages");
    if (outbound.length !== 1 || outbound[0].data.product_policy !== "STRICT") {
      throw Error("marketing route or delivery policy");
    }
    const receipt = calls.find((x) => x.name === "campaign_receipt")?.data;
    if (receipt?.p_state !== "FAILED" || receipt?.p_error !== "131049") {
      throw Error("recipient cap retry policy");
    }
    if (calls.some((x) => x.name === "messages")) {
      throw Error("attempted closed-window WhatsApp alert");
    }
    if (
      calls.find((x) => x.name === "campaign_finish_alert")?.data.p_status !==
        "EMAIL"
    ) throw Error("email fallback not recorded");
  } finally {
    globalThis.fetch = originalFetch;
    Object.keys(settings).forEach((key, index) => {
      const value = previous[index];
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    });
  }
});
