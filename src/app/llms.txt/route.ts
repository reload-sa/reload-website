import { SOLUTIONS } from "@/lib/public-solutions";
import { PUBLIC_FAQS, PUBLIC_STEPS } from "@/lib/public-content";
import { PUBLIC_COPY, SITE_URL, publicPath } from "@/lib/public-site";
import { GUIDES, TOOL_COPY } from "@/lib/public-guides";
import { POLICY_CATEGORIES } from "@/lib/policy-presets";
import { TOOLS } from "@/lib/public-tools";
import { BILLING_PLANS } from "../../../supabase/functions/_shared/billing-contract";

// A plain-text summary for AI assistants (llmstxt.org). Built from the same
// facts as the public pages and schema, so prices and answers never drift.
// Google ignores this file for search; it is a convenience for tools that read it.
export const dynamic = "force-static";

const sar = (halalas: number) =>
  (halalas / 100).toLocaleString("en-US", { minimumFractionDigits: halalas % 100 ? 2 : 0 });

function section(locale: "ar" | "en") {
  const i = locale === "en" ? 0 : 1;
  const page = (p: "commerce" | "pricing" | "faq" | "how-it-works") => SITE_URL + publicPath(locale, p);
  const { standard, premium } = BILLING_PLANS;
  const lines =
    locale === "ar"
      ? [
          "#### بالعربية",
          "",
          `- [المتاجر الإلكترونية](${page("commerce")}): ${PUBLIC_COPY.commerce.ar.description}`,
          `- [الأسعار](${page("pricing")}): ${PUBLIC_COPY.pricing.ar.description}`,
          `- [الأسئلة الشائعة](${page("faq")}): ${PUBLIC_COPY.faq.ar.description}`,
          `- [كيف يعمل](${page("how-it-works")}): ${PUBLIC_COPY["how-it-works"].ar.description}`,
          "",
          "### الاشتراكات (بالريال السعودي، شاملة الضريبة)",
          "",
          `- ستاندرد: ${sar(standard.price)} ريال شهريًا أو ${sar(standard.annualPrice)} ريال سنويًا. ${standard.messages.toLocaleString("en-US")} رسالة صادرة مسلّمة شهريًا.`,
          `- بريميوم: ${sar(premium.price)} ريال شهريًا أو ${sar(premium.annualPrice)} ريال سنويًا. ${premium.messages.toLocaleString("en-US")} رسالة صادرة مسلّمة شهريًا.`,
          "- الدفع السنوي يوفر 20٪، والرصيد يتجدد كل شهر.",
        ]
      : [
          "#### In English",
          "",
          `- [Online stores](${page("commerce")}): ${PUBLIC_COPY.commerce.en.description}`,
          `- [Pricing](${page("pricing")}): ${PUBLIC_COPY.pricing.en.description}`,
          `- [FAQ](${page("faq")}): ${PUBLIC_COPY.faq.en.description}`,
          `- [How it works](${page("how-it-works")}): ${PUBLIC_COPY["how-it-works"].en.description}`,
          "",
          "### Plans (SAR, VAT included)",
          "",
          `- Standard: SAR ${sar(standard.price)}/month or SAR ${sar(standard.annualPrice)}/year. ${standard.messages.toLocaleString("en-US")} delivered outgoing messages a month.`,
          `- Premium: SAR ${sar(premium.price)}/month or SAR ${sar(premium.annualPrice)}/year. ${premium.messages.toLocaleString("en-US")} delivered outgoing messages a month.`,
          "- Paying yearly saves 20%. The message allowance refreshes every month.",
        ];
  const guides = [
    "",
    locale === "ar" ? "### أدلة وأدوات مجانية" : "### Guides and free tools",
    "",
    ...GUIDES.map((g) => `- [${g.title[i]}](${SITE_URL}/${locale}/guides/${g.slug}): ${g.description[i]}`),
    `- [${TOOL_COPY[locale].heading}](${SITE_URL}/${locale}/return-policy-template): ${TOOL_COPY[locale].description}`,
    ...POLICY_CATEGORIES.map((c) => `- [${c.title[i]}](${SITE_URL}/${locale}/return-policy-template/${c.slug}): ${c.description[i]}`),
    ...TOOLS.map((tool) => `- [${tool.heading[i]}](${SITE_URL}/${locale}/tools/${tool.slug}): ${tool.description[i]}`),
  ];
  return [
    ...lines,
    ...guides,
    locale === "ar" ? "### الحلول وحالة التوفّر" : "### Solutions and availability",
    ...SOLUTIONS.map(s => `- [${s.title[i]}](${SITE_URL}/${locale}/solutions/${s.slug}): ${s.description[i]} ${s.boundary[i]}`),
    "",
    locale === "ar" ? "### كيف يعمل" : "### How it works",
    "",
    ...PUBLIC_STEPS.map((s, n) => `${n + 1}. ${s.title[i]}: ${s.body[i]}`),
    "",
    locale === "ar" ? "### أسئلة شائعة" : "### Frequently asked questions",
    "",
    ...PUBLIC_FAQS.flatMap((f) => [`**${f.q[i]}**`, f.a[i], ""]),
  ];
}

// Sales app summary from the 2026-12-22 website package, limited to what the
// product does today; planned features are marked "coming soon". The e-commerce
// product follows under "Optional".
const SALES_LLMS = `# Reload (ريلود)

> Reload is a mobile app for sales reps that works on top of the company's CRM, starting with Zoho CRM. After a meeting the rep says or types one sentence, Reload fills in the deal fields, and the rep confirms before anything is saved. Built for sales teams in Saudi Arabia.

ريلود تطبيق جوال لموظف المبيعات يشتغل فوق الـCRM حق الشركة، ونبدأ بـZoho CRM. جملة بعد الاجتماع تحدّث الديل بعد تأكيده بضغطة.

## Key facts
- What it is: a mobile app for sales reps on top of the company's CRM. Core benefit: time. Updating the CRM takes one sentence instead of filling in fields.
- The CRM stays the source of truth. Reload is not a second CRM.
- For the sales rep: one-sentence deal updates by voice or text (Arabic and English, including Saudi dialect); review and confirm before saving; follow-up tasks; "My Day" with overdue and due-today tasks and open deals.
- Coming soon (not available yet): alerts for cooling deals or quotes with no reply; ready follow-up messages the rep reviews and sends; a leadership view inside Reload.
- Data sources: the company's CRM and the sentences the rep sends to Reload.
- Safeguards: nothing is saved to the CRM without the rep's confirmation; Reload does not send messages to clients; minimal CRM permissions; no training of AI models on customer data.
- How to start: the "Try Reload" (جرّب ريلود) form on the site. Pricing on request.
- Audience: CEOs, founders, heads of sales, CROs and CCOs at Saudi companies; daily users are sales reps.
- Team: Yazid Alsumairi (sales and revenue) and Abdulaziz Alhamdan (growth and CRM).

## What Reload is not
- Not a new CRM and not a replacement for your existing CRM.
- Not a monitoring tool: no rep ranking.
- Does not record calls or meetings, and does not read reps' WhatsApp conversations with clients.
- Does not send messages to clients.
- Not a WhatsApp sales bot.

## Pages
- [Home (Arabic)](https://www.reload.sa/)
- [Home (English)](https://www.reload.sa/en)

## Contact
- info@reload.sa`;

export function GET() {
  const body = [
    SALES_LLMS,
    "",
    "## Optional",
    "",
    "### Reload for online stores (e-commerce support and returns)",
    "",
    "> Reload (ريلود) also helps Saudi and GCC online stores handle return requests and customer support on WhatsApp, using store information and policies the merchant approves. Arabic first, English available.",
    "",
    `Product home: ${SITE_URL}/ar/commerce (Arabic) and ${SITE_URL}/en/commerce (English).`,
    "",
    ...section("ar"),
    ...section("en"),
    `- [Privacy policy](${SITE_URL}/privacy)`,
    `- [Terms](${SITE_URL}/terms)`,
    "",
  ].join("\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
