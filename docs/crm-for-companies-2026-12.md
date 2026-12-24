# Reload is a CRM product for companies

Founder's decisions, 24 December 2026:

1. **No stores.** Reload is for companies that keep their sales in a CRM; Zid, Salla and Shopify leave the website and the app. The store product's front end is deleted, not hidden; git has all of it.
2. **www.reload.sa is a marketing website.** A visitor can request a demo, and nothing else: nobody makes an account or signs in there. Reload's team contacts the company, and sets up its access and its employees' to the product platform.

Branch: `site/crm-for-companies`. The site is published from `site/sales-app-homepage`: a push there builds it. The first decision is carried out in the main repository too.

## Four places, kept apart

| Place | For whom | Where |
| --- | --- | --- |
| Marketing website | Visitors | www.reload.sa, from this repository |
| Product platform (`/app`: overview, CRM connection, settings) | A company whose access Reload's team has set up | `reload-sa/reload`, at an address of its own. A trial version runs today; the final address is not decided |
| Employee app (`/rep`) | The sales reps of such a company, on their phones | With the product platform |
| Team desk (`/admin`) | Reload's own team | In this repository, closed on the website |

This repository also has an earlier copy of the platform's workspace (`/app`, `/onboarding`, `/auth`). It is closed on the website as well. Nothing on the platform or in the employee app needs an address of www.reload.sa.

## A demo request

- The homepage has one action, "Request a demo" / «اطلب ديمو», in the header, on the first screen and at the form (`public/site`, `public/assets/form.js`).
- `POST /api/demo-request` sends it to `DEMO_TO_EMAIL` (info@reload.sa), with the subject `Reload demo request: <company>`, or `Reload demo request (event): <company>` when it came by an event's code. The first line says where it came from. Answering that e-mail writes to the person who asked.
- It is also kept in the list of leads. The list gets four seconds: when it is slow or down, the e-mail goes without it (`saved: false` in the answer).
- The page says "We got your request. The Reload team will contact you to arrange the demo" only when the mail server took the e-mail. Otherwise it says that the request was not sent, keeps what was written, and gives the address to write to.
- **The visitor gets a confirmation by email** (`src/lib/demo-confirmation.ts`), in the language of the page: the request arrived, the team will be in touch, and a reply reaches the team. It has no link to a demo or an account, because the team arranges both.
  - It goes out through Resend from `demo@mail.reload.sa`, not through the team's mailbox, so that mail to visitors can never hold up the requests.
  - It needs `mail.reload.sa` verified at Resend (the DNS records that Resend shows for it) and, on the website's host, `RESEND_API_KEY`: a key of the same account that may only send. Without the key nothing is sent to visitors, and everything else works; the privacy policy speaks of the confirmation, so publish the two together.
  - Anybody can type anybody's address. So the words are fixed and advertise nothing, an address gets one confirmation in 24 hours (a try that failed counts too; capitals, "+something" and Gmail's dots make no new address), and there are at most 20 a day, counted from the app's last start (`DEMO_CONFIRMATIONS_PER_DAY`; 0 switches them off). Requests themselves are never refused for this.
- At most 40 requests a minute and 200 an hour go to the mailbox, from all visitors together (`DEMO_REQUESTS_PER_MINUTE`; an hour has five times that), so that a program cannot fill it. Beyond that a request is kept in the list, and the page says that it was not sent.
- A request makes no account and opens nothing.
- **Event codes** have `https://www.reload.sa/qr`, which leads to the form with `?from=event`. Codes made before this change have `https://reload.sa/qr`: they need the address without www to lead to this site.

What only the live site can show: that a request really arrives in the mailbox (it did on 24 December 2026), and that a confirmation arrives at the visitor's.

## The two closed areas

`src/lib/areas.ts` names them: `platform` (`/app`, `/onboarding`, `/auth`) and `team` (`/admin`, `/api/admin`).

- Both are closed unless `RELOAD_OPEN_AREAS` opens them. The app reads it when it starts, so changing it needs a restart and no build. Missing or empty: closed.
- Closed, `/admin` and `/api/admin` answer 404: the proxy hands the pages to an address that no route has. The platform's addresses lead to the demo form, 307, because the area may open one day.
- `src/proxy.ts` answers first; the desk's pages and routes ask again themselves (`src/lib/admin-access.ts`).
- Accounts, data and the sign-in service are untouched. The team reads new requests in the mailbox.
- Opening an area on a public host is a security decision of its own: look first at who has access and how they sign in. With the team's area alone, the desk's two links to a merchant workspace lead to the form.

## How a company gets its access

By Reload's team, by hand, on the product platform: an account for the company's owner, accounts for its employees, and the connection to Zoho together with the company. There is no screen for it yet, and no sign-up.

## Where the old addresses lead

| Old address | Now |
| --- | --- |
| `/signup`, `/auth` and what is under it, `/onboarding`, `/app` and what is under it | the homepage's form in the language chosen on the site, else the browser's, 307 |
| `/pricing`, `/ar/pricing`, `/en/pricing` | the homepage's form (`#book`), 307: such a page may come back. There is no public price |
| `/faq`, `/how-it-works` and their `/ar`, `/en` pages | `#faq`, `#how` on the homepage, 307 |
| `/commerce`, and `commerce`, `solutions/*`, `guides/*`, `tools/*`, `return-policy-template/*` under `/ar` and `/en` | the homepage in that language, 308 |
| `/return` and what is under it | the homepage, 308 |
| `/qr` (printed on event codes), `/interest` | the homepage's form in the language chosen on the site, else the phone's; 307 so that it can move again. `/qr` adds `?from=event`, and the request is marked as one from an event, also after a change of language |
| `/brand/reload-share-ar.png`, `-en.png` | the site's share pictures of today, 307: pages of the product platform still name the old ones |
| `/ar/privacy`, `/ar/terms` | `/privacy`, `/terms`: Arabic has the plain address, English is under `/en`, like the homepage |
| `/app/billing`, `cases`, `knowledge`, `policies`, `reports`, `shipping` | `/app`, 307, and from there to the form while that area is closed |

`next.config.ts` and `src/proxy.ts` hold them; `scripts/check-public-seo.mjs` checks every one.

## The workspace in this repository

For when its area is open:

- Overview (what is left to set up), CRM connection (Zoho), Settings. The connection page says that Reload connects Zoho together with the company: the Zoho functions are not on this site's Supabase project (`docs/zoho-crm-connection.md`).
- **Words:** "company" (شركة), never "store" (متجر). In the code, the address (`?store=`), the cookies and the database a company is still called a store.
- **A new workspace** is still named "My Store" by the database (`handle_new_user`). The app treats that as "no name yet", says "your company", and makes naming it the first step. An employee who was added to a company also has such an empty one of their own; the company with the name opens (`src/lib/workspace-selection.ts`).
- **`/auth` signs in** with a link by e-mail and makes no account. An address without one gets the same answer, so the page does not say who has an account. The link comes back to `/auth/callback`; the team's links do too, and that address therefore also answers when only the team's area is open.
- A link that has expired, was used, or was opened in another browser says so and asks for a new one. Asking again within a minute is refused by the service with the same code as the hourly limit; the page tells the two apart (`src/lib/sign-in-wait.ts`).
- After sign-in people go to a page of this site only (`src/lib/own-path.ts`), however the address was written.
- **The browser gets the address of the sign-in service with the page, when the app runs** (`src/lib/supabase/env.ts`), and only on a page of an open area. Next writes `NEXT_PUBLIC_*` into the browser code during the build, and the host has them only at run time.

## Measurement and advertising

The website loads no tag manager, analytics or advertising tags. Google Tag Manager was removed with all that it loaded (Google Analytics, Snapchat, TikTok). The host counts requests, visitors, countries and pages by itself. Bringing a tool back is a decision of its own, and changes the privacy policy, the line under the form and the tests with it.

## Privacy policy and terms

`src/views/legal-texts.ts` has both, in Arabic and English, written from what the product does. They are **drafts**: `src/lib/legal.ts` marks them on the page and keeps them out of search and the sitemap. After the legal review: put in the reviewed text and set `LEGAL_DRAFT` to false. `reload-sa/reload` has an earlier version of the same texts; bring it in line before that repository's next release.

## WhatsApp

- The homepage no longer sends people to the WhatsApp number when the form fails. The number and its answers are unchanged. The privacy policy says what is kept of messages to it.
- The campaign screens (`/app/campaigns`) and the inbox that shows the replies (`/app/inbox`) are kept, off the menu, in the closed area. Live sending is off.

## Not part of this change

Each is a decision of its own: the address of the product platform, a screen for setting up companies, the Supabase functions, cron jobs and tables of the store product, the answers of the WhatsApp number, and the campaigns. `docs/` about Zid, Salla, OTO, WhatsApp returns and billing describe that backend.

## Going back

The site before this change is commit `452c2af`: return to its deployment on the host, or revert this change, which is one commit. No data moves in either direction. Browsers keep a 308 for a while: somebody who opened an old store address in between is still led to the homepage.

## Tests

- `tests/e2e/marketing-site.e2e.mjs`: the website as its host starts it, with nothing open. The form, its messages, the e-mail that is sent (to a stand-in mail server), the event code, the old addresses, the closed areas, and that no page asks a tracker for anything; WebKit and Chromium, phone and desktop, both languages. It runs `scripts/check-public-seo.mjs` too, which also works against the published site (`SEO_CHECK_ORIGIN=https://www.reload.sa`).
- `tests/e2e/platform.e2e.mjs`: the workspace, sign-in and the team's desk with both areas open and a stand-in for Supabase.
