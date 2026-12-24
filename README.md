# Reload · ريلود

Reload is a mobile app for sales reps that works on top of the company's CRM, Zoho first. After a meeting the rep says or types one sentence; Reload fills in the deal's fields, and the rep confirms before anything is saved.

Until 24 December 2026 Reload also had a product for online stores (returns, support on WhatsApp, Zid and Salla). It has ended: see [docs/crm-for-companies-2026-12.md](docs/crm-for-companies-2026-12.md). Its backend still exists, and the tables below still list it.

www.reload.sa is a marketing website: a visitor requests a demo, and Reload's team sets the company up on the product platform, which has a sign-in and an address of its own.

Production: https://www.reload.sa · Main repository: `reload-sa/reload` (private)

> **Handover.** For what is live, what is pending and where every account and setting lives, read [docs/handover-2026-12.md](docs/handover-2026-12.md) first.

## Status at a glance (10 December 2026)

| Area | Status |
| --- | --- |
| New sales homepage (Arabic + English) | Built from the designer's handoff. Released with this push |
| "Request a demo" form | Sends every request via Zoho SMTP to info@reload.sa and saves it as a lead. Needs the SMTP settings on CranL |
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
| 24 Dec | CRM for companies: the store product leaves the site and the workspace. The website asks for demo requests only: no accounts, no sign-in, no ad tags. Drafts of the legal pages |

Full history: `git log`. Feature details: [CONTEXT.md](CONTEXT.md) and [docs/](docs/).

## Website map

| URL | Page |
| --- | --- |
| `/`, `/en` | Homepage: Arabic, English (`/ar` leads to `/`) |
| `/privacy`, `/terms`, `/en/privacy`, `/en/terms` | Privacy policy and terms (drafts, they still need legal review) |
| `/auth`, `/signup`, `/app/*` | Lead to the demo form: accounts and sign-in belong to the product platform |
| Old store addresses | Redirect to the homepage, see [the table](docs/crm-for-companies-2026-12.md) |
| `/llms.txt` | Summary for AI tools |
| `/api/demo-request` | "Request a demo" form endpoint |
| `/admin/*` | Team desk: closed on the website, see [the closed areas](docs/crm-for-companies-2026-12.md#the-two-closed-areas) |

## Architecture

Next.js 16 App Router, React 19, TypeScript, Tailwind. GSAP + Lenis on the sales homepage, Framer Motion elsewhere. Hosted Supabase (Postgres with RLS, Auth, private credential storage, Edge Functions, queues, cron), Meta WhatsApp Cloud API, Ollama Cloud (DeepSeek text, Gemma images), Resend email, Stream Pay, OTO, CranL hosting.

Where the main pieces are:

- `src/views/sales-home/`: the sales homepage (`sales-home.tsx`), its copy (`content.json`, Arabic and English) and styles (`sales-home.css` is the designer's CSS scoped under `.rl-home`; `sales-home-brand.css` holds our hero and stats-card adjustments).
- `src/app/api/demo-request/route.ts`: demo form (validation, honeypot, lead insert, email to the team). `src/lib/demo-confirmation.ts`: the visitor's confirmation.
- `src/lib/areas.ts`, `src/proxy.ts`: the areas that the website keeps closed (`/app`, `/auth`, `/admin`).
- `src/components/sales-schema.tsx`: Organization, founders, WebSite, WebPage and FAQPage JSON-LD.
- `src/lib/public-site.ts`: homepage address, SEO copy and metadata.
- `src/views/`, `src/components/desk/`: company workspace and team desk.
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

The demo form needs the `ZOHO_SMTP_*` settings; without them it returns 503. Without `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) the request is sent but not saved as a lead. Read [environment configuration](docs/environment-configuration.md) before touching backend secrets. Never commit real keys.

## Releasing

Website, Edge Functions and database are released separately:

- **Website:** a push to `site/sales-app-homepage` builds and publishes www.reload.sa on CranL.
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
