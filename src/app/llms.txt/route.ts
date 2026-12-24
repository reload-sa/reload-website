// A plain-text summary for AI assistants (llmstxt.org), from the 2026-12-22
// website package. It says only what the product does today; planned features
// are marked "coming soon". Google ignores this file for search; it is a
// convenience for tools that read it.
export const dynamic = "force-static";

const LLMS = `# Reload (ريلود)

> Reload is a mobile app for sales reps that works on top of the company's CRM, starting with Zoho CRM. After a meeting the rep says or types one sentence, Reload fills in the deal fields, and the rep confirms before anything is saved. Built for sales teams in Saudi Arabia.

ريلود تطبيق جوال لموظف المبيعات يشتغل فوق الـCRM حق الشركة، ونبدأ بـZoho CRM. جملة بعد الاجتماع تحدّث الديل بعد تأكيده بضغطة.

## Key facts
- What it is: a mobile app for sales reps on top of the company's CRM. Core benefit: time. Updating the CRM takes one sentence instead of filling in fields.
- The CRM stays the source of truth. Reload is not a second CRM.
- For the sales rep: one-sentence deal updates by voice or text (Arabic and English, including Saudi dialect); review and confirm before saving; follow-up tasks; "My Day" with overdue and due-today tasks and open deals.
- Coming soon (not available yet): alerts for cooling deals or quotes with no reply; ready follow-up messages the rep reviews and sends; a leadership view inside Reload.
- Data sources: the company's CRM and the sentences the rep sends to Reload.
- Safeguards: nothing is saved to the CRM without the rep's confirmation; the rep's app sends no messages to clients; Reload asks for no permission to delete in the CRM. ElevenLabs and OpenAI turn speech into text and work out the request: see the privacy policy.
- How to start: the "Request a demo" (اطلب ديمو) form on the site. Reload's team contacts the company to arrange it. When a company decides to use Reload, the team sets up its access and its sales reps' app. Nobody makes an account on the site. Pricing on request.
- Audience: CEOs, founders, heads of sales, CROs and CCOs at Saudi companies; daily users are sales reps.
- Team: Yazid Alsumairi (sales and revenue) and Abdulaziz Alhamdan (growth and CRM).

## What Reload is not
- Not a new CRM and not a replacement for your existing CRM.
- Not a monitoring tool: no rep ranking.
- Does not record calls or meetings, and does not read reps' WhatsApp conversations with clients.
- Does not send messages to clients.
- Not a WhatsApp sales bot.
- Not a tool for online stores.

## Pages
- [Home (Arabic)](https://www.reload.sa/)
- [Home (English)](https://www.reload.sa/en)
- Privacy policy (draft, still needs legal review): [Arabic](https://www.reload.sa/privacy), [English](https://www.reload.sa/en/privacy)
- Terms of use (draft, still needs legal review): [Arabic](https://www.reload.sa/terms), [English](https://www.reload.sa/en/terms)

## Contact
- info@reload.sa
`;

export function GET() {
  return new Response(LLMS, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
