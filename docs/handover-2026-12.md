# Reload handover — December 2026

> **Update — 15 December 2026 (RLD-INFRA-003):** Founder approved **Cranl** as Reload's hosting and deployment provider and removed Vercel as an approved provider for new Reload work. The Vercel references below are preserved as historical record of the existing deployment until an approved migration; do not treat them as the deployment plan for new work. The new application `reload-sa/reload-app` uses a separate Supabase project in the existing Reload organization; this legacy Supabase project stays as-is and DNS was not changed.

Written by Mirza on 10 December 2026 for whoever continues development. It lists what is built, what is live, what is pending, and where things are. Secret values are not in this repository; ask the owner (Yazeed) for access.

## 1. Latest work (10 December 2026)

### New sales pipeline homepage

The designer (Aziz) delivered a new homepage for the sales pipeline offer (`reload-handoff.zip`: CONTENT.md, STYLE.md, llms.txt, assets, screenshots; reference site https://website-ten-psi-95.vercel.app and `/en`). It is now the homepage at `/`, `/ar` and `/en`.

- Code: `src/views/sales-home/sales-home.tsx`, copy in `content.json` (Arabic and English). Where CONTENT.md and the reference site disagreed, CONTENT.md won.
- Sections: hero with stats card, founders, tools logos, money lost, revenue leaks, findings chart, revenue calculator, diagnosis, FAQ tabs, "Book a demo" form, footer, mobile call-to-action bar.
- Motion: GSAP (ScrollTrigger, SplitText) and Lenis smooth scroll, ported from the reference. Reduced-motion is respected.
- Styling: the designer's CSS is scoped under `.rl-home` (`sales-home.css`) so it cannot affect the rest of the site. `sales-home-brand.css` replaces the dark photo hero with the blue brand gradient and restyles the stats card (the owner asked for this).
- Images: `public/team/` (founders), `public/brand/Relod_*.svg` logos, `public/brand/hero-*.jpg` and `money-*.jpg`.
- Checked in Arabic and English, desktop and 390px phone: no console errors, no horizontal scroll.

### Book a demo form

`POST /api/demo-request` (`src/app/api/demo-request/route.ts`):

- Same-origin only, 8 KB limit, hidden honeypot field, name/company/phone validation.
- Saves each request to the `leads` table (`source_type = website`, label "Demo request · reps · leads · role"), so it appears in the team desk.
- Sends the request through Zoho Mail SMTP to `DEMO_TO_EMAIL` (default `info@reload.sa`). The lead is saved first; if SMTP is unavailable or delivery fails, the API returns an error while retaining the lead.
- **To do on CranL:** set `ZOHO_SMTP_HOST`, `ZOHO_SMTP_PORT`, `ZOHO_SMTP_SECURE`, `ZOHO_SMTP_USER`, `ZOHO_SMTP_PASS`, `DEMO_TO_EMAIL`, and `DEMO_FROM_EMAIL` in the encrypted environment store. `SUPABASE_SERVICE_ROLE_KEY` must already be set there. Then send one test request and confirm it shows in the desk and in the inbox.

### Commerce homepage moved

The previous e-commerce homepage is now `/ar/commerce` and `/en/commerce`, with `/commerce` redirecting there. The footer, breadcrumbs, guides and schema now point to the commerce home. Pricing, FAQ, how-it-works, guides and tools are unchanged.

### SEO and AI search

- New titles and descriptions for the homepage. The share image is the hero image.
- `src/components/sales-schema.tsx`: Organization (founders, info@reload.sa, Saudi Arabia), two founder Person entries, WebSite, WebPage and FAQPage, all from the visible copy.
- `/llms.txt`: the designer's text word for word, then an "Optional" section with the e-commerce details.
- Details in [SEO.md](../SEO.md) and [GEO.md](../GEO.md).

### Brand refresh across the site and workspace

Inter (English) and IBM Plex Sans Arabic (Arabic) replace the old fonts. Cards use a 22px radius, a soft gradient and no shadows. New tokens in `src/index.css`. The old setup is kept as comments. See [DESIGN.md](../DESIGN.md).

### Zoho CRM groundwork (separate work, same push)

Saudi Zoho OAuth: database migration (already applied to production), three Edge Functions (`zoho-oauth-start`, `zoho-oauth-callback`, `zoho-connection`) and a "Sales CRM" card under Integrations. **Not deployed:** the functions and their secrets (`ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REDIRECT_URI`). Until then, the connect button will fail. No CRM data is imported or analyzed yet. See [zoho-crm-connection.md](zoho-crm-connection.md).

## 2. What is live

- Website at https://www.reload.sa (historical Vercel deployment; founder decision 15 December 2026 approves Cranl for new Reload work and removes Vercel for new work).
- Merchant workspace `/app` and team desk `/admin`.
- Production WhatsApp number +966 55 236 2631 with returns, order tracking, email OTP, store knowledge, inbox and human takeover.
- Zid stores through Zid's AI Connector.
- Salla Easy Mode for the allowlisted Salla Test workspace only.

## 3. Pending, in order

1. **Website follow-ups:** set the Zoho SMTP env vars on CranL and test the demo form; refresh share previews (Meta Sharing Debugger, LinkedIn, X); run `node scripts/indexnow.mjs`.
2. **WhatsApp campaigns go-live:** create the Reload workspace for Reload's own leads; get the approved template from Aziz; confirm the Saudi marketing rate (recorded as SAR 0.22) and the first budget (SAR 100); add the `private.campaign_senders` row (disabled), secrets and the cron for `private.dispatch_campaign_worker`; test on a team number; then send. Steps in [whatsapp-campaigns.md](whatsapp-campaigns.md).
3. **Meta:** business verification is pending. The business portfolio is named "Recit", which must match the commercial registration. Current limit: 250 new contacts per rolling 24 hours.
4. **Zoho CRM:** set the secrets, deploy the three functions, connect a real Zoho organisation, then build the import and leak analysis.
5. **Salla:** public app review (check the "Relaod" spelling in the submission), real installation and order acceptance.
6. **Zid:** written commercial-use permission, live variants and large catalogues.
7. **Stream Pay:** live rollout and renewal acceptance. Live charging is off.
8. **Shipping:** choose OTO or Torod. Automatic booking is off.
9. **Accounts to renew or pay:** Ollama Cloud (AI replies), Google Workspace (admin@reload.sa), 360dialog if it is used.

## 4. Accounts and where things live

| Service | Use | Notes |
| --- | --- | --- |
| GitHub `reload-sa/reload` | Source code | Mirror: `MiirzaBaig/re-load` |
| Vercel | Historical website hosting | No longer approved for new Reload work (founder decision 15 December 2026); Cranl is the approved provider |
| Supabase `clwczcvxosudfevjznmk` | Database, auth, Edge Functions, cron, secrets | Secrets are in Supabase, not in the repo |
| Meta Business "Recit" (portfolio 3456078387895255) | WhatsApp | WABA 2165590787358223, phone number ID 1418354908018050, app ID 4582556568654842 |
| Resend | Email | Domain notify.reload.sa |
| Ollama Cloud | AI text and image replies | Needs renewal |
| Zid, Salla, Zoho developer consoles | Store and CRM apps | Salla app 1155852112 |
| Stream Pay | Subscriptions | Sandbox |
| OTO | Return shipping | Staging token |
| Google Tag Manager | Analytics | Container GTM-KTFN869F |
| Google Workspace | admin@reload.sa, info@reload.sa | Billing pending |

The local environment variable list is in [environment-configuration.md](environment-configuration.md). Hosted secret values cannot be read back from Supabase; they have to be re-entered if lost. Do not generate a new `INTEGRATION_ENCRYPTION_KEY`, as that would break every stored connection.

## 5. Rules worth keeping

- Merchants approve knowledge and policies. Staff do not impersonate merchants.
- Keep keys out of the repository and the browser bundle.
- Website, Edge Functions and database deploy separately. A push does not deploy functions or migrations.
- Dry-run database changes before applying them to production.
- Update SEO.md and GEO.md with every public page change.
