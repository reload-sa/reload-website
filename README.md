# Reload · ريلود

Reload helps Saudi sales teams and online stores stop losing revenue. It has two parts:

- **Sales pipeline (homepage, from December 2026).** Reload connects to a company's CRM, finds where deals and leads leak, and shows the money being lost. Visitors book a demo from https://www.reload.sa.
- **E-commerce customer service on WhatsApp.** Merchant-approved answers, product help, verified order tracking, explainable returns and WhatsApp campaigns for Salla and Zid stores. This product now lives at `/ar/commerce` and `/en/commerce`.

Production: https://www.reload.sa · Repository: https://github.com/reload-sa/reload · Mirror: https://github.com/MiirzaBaig/re-load

> **Hosting decision — 15 December 2026 (RLD-INFRA-003):** Cranl is the approved hosting and deployment provider for Reload. Vercel is no longer approved for new Reload work; existing Vercel deployments and references are historical until an approved migration. DNS is unchanged.
>
> **Handover.** For what is live, what is pending and where every account and setting lives, read [docs/handover-2026-12.md](docs/handover-2026-12.md) first.

## Status at a glance (10 December 2026)

| Area | Status |
| --- | --- |
| New sales homepage (Arabic + English) | Built from the designer's handoff. Released with this push |
| "Book a demo" form | Saves every request as a lead in the team desk. Sends via Zoho SMTP to info@reload.sa when the CranL SMTP vars are set |
| Site-wide brand refresh (Inter + IBM Plex Sans Arabic, softer cards) | Released with this push |
| Merchant workspace, inbox, knowledge, policies, returns | Live |
| Production WhatsApp number (+966 55 236 2631) | Live. Meta account approved, Marketing Messages onboarded, 250 new contacts per 24h tier. Business verification pending |
| WhatsApp campaigns | Built and deployed in code. Live sending is switched off until the sender, template, budget and test send are approved |
| Zid | Connected through Zid's AI Connector (read-only tools) |
| Salla | Easy Mode pairing works for the allowlisted test workspace. Public app review pending |
| Zoho CRM (Saudi) OAuth | Code and database ready. The three Edge Functions and their secrets are not deployed yet |
| Stream Pay billing | Tested in sandbox. Live charging is off |
| OTO return shipping | Sandbox only. Automatic booking is off |

## Timeline

| Date | Milestone |
| --- | --- |
| 16–18 Sep 2026 | Repository started. First MVP ("Mujeeb") with policy-based returns |
| 19 Sep | Moved from a Vite SPA to the Next.js App Router. Arabic/RTL workspace. First Salla connection |
| 21–22 Sep | Live policy and Salla return flow. Product renamed to Relod, then Reload |
| 24–29 Sep | Returns calculator and financing interest funnel. WhatsApp-first onboarding. Rebrand to Reload |
| 2–7 Oct | Google Tag Manager, team admin desk, event kit, merchant interest flow, new footer |
| 9–11 Oct | Production WhatsApp returns. Zid AI Connector. Store-scoped WhatsApp support, short store codes, reviewed knowledge imports |
| 12–13 Oct | Email OTP order verification, branded emails, staff support workspaces. Docs aligned with the product |
| 17–18 Oct | Stream Pay monthly/annual subscriptions (sandbox). Arabic-first SEO, guides, free merchant tools, llms.txt, AI crawler rules, IndexNow |
| 20–24 Oct | Homepage refresh. Bilingual WhatsApp welcome. Zid test checkout. WhatsApp product selection |
| 31 Oct–2 Nov | OTO sandbox shipping, returns and wallet. Admin journey tracking |
| 5–8 Nov | Event QR in the footer. Blue brand palette. Animated success/error states |
| 9–10 Nov | Salla Easy Mode and workspace switching. Return flow fixes and tests deployed |
| 20 Nov | WhatsApp campaigns and offline support. Campaigns and workspace pages redesigned |
| 10 Dec | New sales pipeline homepage, "Book a demo" leads, site-wide brand refresh, sales schema and llms.txt. Commerce homepage moved to `/commerce`. Zoho CRM OAuth groundwork |

Full history: `git log`. Feature details: [CONTEXT.md](CONTEXT.md) and [docs/](docs/).

## Website map

| URL | Page |
| --- | --- |
| `/`, `/ar`, `/en` | Sales pipeline homepage (`/` is Arabic, canonical `/ar`) |
| `/ar/commerce`, `/en/commerce` | E-commerce WhatsApp homepage (the previous homepage). `/commerce` redirects (308) to `/ar/commerce` |
| `/{ar,en}/pricing`, `/faq`, `/how-it-works`, guides, tools | E-commerce public pages |
| `/llms.txt` | Sales summary for AI tools, then the e-commerce details |
| `/api/demo-request` | "Book a demo" form endpoint |
| `/app/*` | Merchant workspace (sign-in required) |
| `/admin/*` | Team desk (staff only) |

## Architecture

Next.js 16 App Router, React 19, TypeScript, Tailwind. GSAP + Lenis on the sales homepage, Framer Motion elsewhere. Hosted Supabase (Postgres with RLS, Auth, private credential storage, Edge Functions, queues, cron), Meta WhatsApp Cloud API, Ollama Cloud (DeepSeek text, Gemma images), Resend email, Stream Pay, OTO. **Approved hosting: Cranl** (founder decision 15 December 2026; see [CRANL_DEPLOYMENT.md](CRANL_DEPLOYMENT.md)); the historical Vercel deployment is not the approved target for new Reload work.

Where the main pieces are:

- `src/views/sales-home/`: the sales homepage (`sales-home.tsx`), its copy (`content.json`, Arabic and English) and styles (`sales-home.css` is the designer's CSS scoped under `.rl-home`; `sales-home-brand.css` holds our hero and stats-card adjustments).
- `src/app/api/demo-request/route.ts`: demo form (validation, honeypot, lead insert, optional email).
- `src/components/sales-schema.tsx`: Organization, founders, WebSite, WebPage and FAQPage JSON-LD.
- `src/lib/public-site.ts`: public routes, SEO copy and metadata helpers.
- `src/views/`, `src/components/desk/`: merchant workspace and team desk.
- `supabase/functions/`: Edge Functions (WhatsApp, returns, Salla, Zid, Zoho, billing, campaigns).
- `supabase/migrations/`: database schema.

## Local development

```sh
npm install
cp .env.example .env.local      # fill browser-safe Supabase values only
npm run dev -- --port 8080
```

```sh
npm run typecheck
npm run build -- --webpack
npx --yes deno test --no-lock --allow-env supabase/functions/tests/
```

The demo form needs `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) locally; without it, it returns 503. Read [environment configuration](docs/environment-configuration.md) before touching backend secrets. Never commit real keys.

## Releasing

Website, Edge Functions and database are released separately:

- **Website:** Cranl is the approved hosting and deployment provider; build with the repository `Dockerfile` and follow [CRANL_DEPLOYMENT.md](CRANL_DEPLOYMENT.md). The historical push-to-main Vercel deployment is preserved as history only and is not approved for new Reload work; do not change DNS without approval.
- **Edge Functions:** `supabase functions deploy <name>`.
- **Database:** dry-run, then `supabase db push`. See [supabase/README.md](supabase/README.md).

After public page changes, run `node scripts/indexnow.mjs` and update [SEO.md](SEO.md) and [GEO.md](GEO.md).

## Documentation

- [docs/handover-2026-12.md](docs/handover-2026-12.md): handover, accounts, done and pending.
- [CONTEXT.md](CONTEXT.md): product, architecture, routes and boundaries.
- [MEMORY.md](MEMORY.md): engineering decisions.
- [DESIGN.md](DESIGN.md): UI rules, fonts and card styles.
- [FUTURE.md](FUTURE.md): prioritized backlog.
- [SEO.md](SEO.md), [GEO.md](GEO.md): search and AI search trackers.
- Feature docs: [WhatsApp campaigns](docs/whatsapp-campaigns.md), [Zoho CRM](docs/zoho-crm-connection.md), [Salla Easy Mode](docs/salla-easy-mode.md), [billing](docs/billing.md), [customer service](docs/customer-service.md), [Zid tools](docs/zid-customer-service-tools.md), [WhatsApp number](docs/whatsapp-number-setup.md).
