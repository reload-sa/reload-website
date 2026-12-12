import {
  CampaignError,
  campaignToken,
  isOptOut,
  parameterCount,
  type Sender,
  supportedTemplate,
  templatePayload,
} from "../_shared/campaign-provider.ts";
import { textOf } from "../_shared/whatsapp-journey.ts";
import { whatsappRouteInput } from "../_shared/whatsapp-route-input.ts";

function check(value: unknown, message = "assertion failed") {
  if (!value) throw Error(message);
}

Deno.test("Aziz's internal campaign accepts text and existing template quick replies", () => {
  check(
    textOf({ type: "text", text: { body: "Interested" } }) === "Interested",
  );
  check(
    textOf({
      type: "button",
      button: { payload: "stop", text: "Stop promotions" },
    }) === "stop",
  );
  check(textOf({ type: "button", button: { text: "إلغاء" } }) === "إلغاء");
  for (
    const keyword of [
      "STOP!",
      "إلغاء",
      "ايقاف العروض",
      "reload_marketing_opt_out",
    ]
  ) check(isOptOut(keyword));
  check(!isOptOut("Can I stop by today?"));
});
Deno.test("marketing payload uses approved names, fallback contact name and explicit stop payload", () => {
  const template = {
    name: "weekend_offer",
    language: "ar",
    components: [
      { type: "HEADER", format: "TEXT", text: "عرض نهاية الأسبوع" },
      { type: "BODY", text: "مرحبًا {{1}}، استخدم رمز {{2}} اليوم." },
      {
        type: "BUTTONS",
        buttons: [{ type: "QUICK_REPLY", text: "إيقاف العروض" }],
      },
    ],
  };
  check(supportedTemplate(template));
  check(parameterCount(template.components[1].text!) === 2);
  const payload = JSON.stringify(
    templatePayload({
      id: "fixture",
      store_id: "pilot",
      phone: "966500000001",
      template,
      name: "",
      variables: ["{name}", "WEEKEND"],
    }),
  );
  check(
    payload.includes("عميلنا") &&
      payload.includes("reload_marketing_opt_out") &&
      payload.includes("WEEKEND"),
  );
  check(
    !supportedTemplate({
      ...template,
      components: [{ type: "BODY", text: "Named {{first_name}}" }],
    }),
  );
  check(
    !supportedTemplate({
      ...template,
      components: [{ type: "BODY", text: "Gap {{2}}" }],
    }),
  );
});
Deno.test("merchant cannot send from Reload's shared phone, even if locally enabled", async () => {
  const vars = {
    WHATSAPP_PHONE_NUMBER_ID: "100",
    WHATSAPP_WABA_ID: "200",
    WHATSAPP_MERCHANT_CAMPAIGNS_ENABLED: "true",
    WHATSAPP_INTERNAL_CAMPAIGN_STORE_ID: "internal",
  };
  const previous = Object.keys(vars).map((name) => Deno.env.get(name));
  for (const [name, value] of Object.entries(vars)) Deno.env.set(name, value);
  try {
    const sender: Sender = {
      store_id: "merchant-a",
      kind: "merchant",
      phone_id: "100",
      waba_id: "200",
      portfolio_id: "300",
      display_number: "Fixture",
      enabled: true,
      quality_hold: false,
      capacity: 250,
      used: 0,
      rate_minor: 20,
      balance_minor: 100,
      reserved_minor: 0,
      token_ciphertext: "fixture",
    };
    for (
      const candidate of [sender, { ...sender, kind: "internal" as const }]
    ) {
      let denied = false;
      try {
        await campaignToken(candidate);
      } catch (e) {
        denied = e instanceof CampaignError && e.code === "sender_unavailable";
      }
      check(denied);
    }
  } finally {
    Object.keys(vars).forEach((name, i) =>
      previous[i] === undefined
        ? Deno.env.delete(name)
        : Deno.env.set(name, previous[i]!)
    );
  }
});
Deno.test("offline support QR resolves its own route code and rejects malformed codes", () => {
  check(whatsappRouteInput("support RL-0123456789") === "RL-0123456789");
  check(whatsappRouteInput("support RL-incorrect") === "INVALID");
  check(whatsappRouteInput("return RL-0123456789") === "RL-0123456789");
});
