// Read-only release assertions against a local or deployed Reload website: a
// marketing website, where a visitor can request a demo and nothing else.
//   SEO_CHECK_ORIGIN=https://www.reload.sa node scripts/check-public-seo.mjs
import assert from "node:assert/strict";
const origin = process.env.SEO_CHECK_ORIGIN || "http://localhost:3000";
const canonical = "https://www.reload.sa";
const get = (path, headers = {}) => fetch(origin + path, { redirect: "manual", headers });
/** Past the host's edge, which keeps these files for an hour: after a deployment it still has the old ones. */
const fresh = (path) => get(`${path}?${Date.now()}`);
/** Words of the online-store product that ended on 2026-12-24. */
const STORE = /متجر|متاجر|(?<![\u0621-\u064a])سلة|شوبيفاي|مرتجع|\bSalla\b|\bZid\b|Shopify|online stores?\b/i;

/** A page for visitors: no link to sign-in, to an account or to a closed area, no address or key of the sign-in service, and nobody who measures or advertises. */
const visitorsOnly = (path, html) => {
  assert.doesNotMatch(html, /href="(?:https:\/\/www\.reload\.sa)?\/(?:auth|signup|app|admin|onboarding)\b/, path + " links to no closed area");
  assert.doesNotMatch(html, /\.supabase\.(?:co|in)\b|sb_publishable_|__reloadSettings/i, path + " does not know the sign-in service");
  assert.doesNotMatch(html, /googletagmanager|google-analytics|dataLayer|sc-static|snapchat\.com|tiktok\.com|facebook\.net/i, path + " has no tracker");
};

// Static sales homepage (public/site): "/" Arabic, "/en" English.
for (const [path, lang, dir] of [["/", "ar-SA", "rtl"], ["/en", "en", "ltr"]]) {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  const html = await response.text();
  assert.match(html, new RegExp(`<html[^>]+lang="${lang}"[^>]+dir="${dir}"`), path + " language");
  assert.ok(html.includes(`rel="canonical" href="${canonical + path}"`), path + " canonical");
  assert.match(html, /hreflang="x-default"/i, path + " default alternate");
  assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1, path + " exactly one H1");
  assert.doesNotMatch(html, STORE, path + " says nothing of stores");
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
  // One thing to do, the form it leads to, and no way in.
  assert.ok(html.split(`href="#book">${lang === "en" ? "Request a demo" : "اطلب ديمو"}</a>`).length > 4, path + " asks for a demo");
  assert.match(html, /<form id="f"/, path + " has the form");
  visitorsOnly(path, html);
  // The sections that old addresses lead to.
  for (const id of ["how", "faq", "book"]) assert.match(html, new RegExp(`id="${id}"`), `${path}#${id}`);
}

// Every address that left the site on 2026-12-24 leads to the homepage, or to the section that answers it.
const leads = async (path, status, to, headers) => {
  const response = await get(path, headers);
  assert.equal(response.status, status, path);
  const location = new URL(response.headers.get("location"), origin);
  assert.equal(location.origin, new URL(origin).origin, `${path} stays on this site`);
  assert.equal(location.pathname + location.search + location.hash, to, path);
};
await leads("/ar", 307, "/");
for (const page of ["privacy", "terms"]) await leads(`/ar/${page}`, 307, `/${page}`);
// The printed event codes, and the page they opened before: in the language chosen on the site, else the phone's.
for (const [headers, home] of [
  [{ "accept-language": "ar-SA,ar;q=0.9,en;q=0.8" }, "/"],
  [{ "accept-language": "en-US,en;q=0.9" }, "/en"],
  [{ "accept-language": "ar-SA,ar;q=0.9", cookie: "relod-language=en" }, "/en"],
  [{ "accept-language": "en-US,en;q=0.9", cookie: "relod-language=ar" }, "/"],
]) {
  await leads("/qr", 307, `${home}?from=event#book`, headers);
  // And what visitors may still have a link to: sign-in, an account, a workspace.
  for (const path of ["/interest", "/signup", "/auth", "/auth/callback?code=old&next=/app", "/onboarding", "/app", "/app/settings", "/app/campaigns", "/app/inbox?conversation=1"])
    await leads(path, 307, `${home}#book`, headers);
}
for (const [page, section] of [["pricing", "#book"], ["faq", "#faq"], ["how-it-works", "#how"]]) {
  await leads(`/${page}`, 307, `/${section}`);
  await leads(`/ar/${page}`, 307, `/${section}`);
  await leads(`/en/${page}`, 307, `/en${section}`);
}
for (const page of [
  "commerce",
  "solutions/customer-support", "solutions/returns", "solutions/sales", "solutions/shipping",
  "guides", "guides/return-policy", "guides/whatsapp-returns", "guides/reduce-returns",
  "return-policy-template", "return-policy-template/fashion", "return-policy-template/abayas", "return-policy-template/perfumes",
  "return-policy-template/cosmetics", "return-policy-template/electronics", "return-policy-template/kids",
  "tools", "tools/policy-checker", "tools/whatsapp-link", "tools/returns-cost-calculator",
]) {
  await leads(`/ar/${page}`, 308, "/");
  await leads(`/en/${page}`, 308, "/en");
}
await leads("/commerce", 308, "/");
// Pages of the product platform still name the share pictures that this site had.
for (const lang of ["ar", "en"]) await leads(`/brand/reload-share-${lang}.png`, 307, `/brand/og-${lang}.png`);
await leads("/return", 308, "/");
await leads("/return/details", 308, "/");
await leads("/return?store=RL-0123456789", 308, "/?store=RL-0123456789");
for (const page of ["billing", "cases", "cases/x", "knowledge", "policies", "policies/new", "policies/review/x", "reports", "shipping", "shipping/settings"])
  await leads(`/app/${page}`, 307, "/app");
console.log("PASS old addresses");

const robots = await fresh("/robots.txt");
assert.equal(robots.status, 200);
const rules = await robots.text();
assert.ok(rules.includes("Sitemap: https://www.reload.sa/sitemap.xml"));
assert.ok(rules.includes("Disallow: /api/"));
const sitemap = await fresh("/sitemap.xml");
assert.equal(sitemap.status, 200);
const listed = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
assert.deepEqual(listed, [`${canonical}/`, `${canonical}/en`]);
for (const url of listed) assert.equal((await get(url.slice(canonical.length))).status, 200, url);
const llms = await (await fresh("/llms.txt")).text();
assert.match(llms, /on top of the company's CRM/);
assert.doesNotMatch(llms.replace(/^- Not a tool for online stores.*$/m, ""), STORE, "llms.txt offers nothing to stores");
const manifest = await (await fresh("/manifest.webmanifest")).json();
assert.equal(manifest.start_url, "/");
assert.doesNotMatch(JSON.stringify(manifest), STORE);
console.log("PASS robots, sitemap, llms.txt, manifest");

// Drafts until a lawyer has reviewed them: they say so and stay out of search (src/lib/legal.ts).
for (const [path, lang, draft] of [["/privacy", "ar", "مسودة تحتاج إلى مراجعة قانونية"], ["/terms", "ar", "مسودة تحتاج إلى مراجعة قانونية"], ["/en/privacy", "en", "Draft. It still needs legal review"], ["/en/terms", "en", "Draft. It still needs legal review"]]) {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  const html = await response.text();
  assert.match(html, new RegExp(`<html[^>]+lang="${lang}"`), path + " language");
  assert.ok(html.includes(draft), path + " is marked as a draft");
  assert.match(html, /<meta name="robots" content="noindex, follow"/, path + " noindex");
  assert.doesNotMatch(html, STORE, path + " says nothing of stores");
  visitorsOnly(path, html);
}
console.log("PASS legal pages");

// The team's desk: like an address that does not exist, for whoever asks and however.
for (const path of ["/admin", "/admin/login", "/admin/setup", "/admin/shipping", "/admin/workspaces/x", "/admin/login.png"]) {
  const answer = await get(path);
  assert.equal(answer.status, 404, path);
  assert.doesNotMatch(await answer.text(), /team-email|sb_publishable_/, path + " shows nothing of the desk");
}
for (const path of ["leads/export", "leads/import", "leads/x", "team", "billing", "journeys", "workspaces/x", "shipping/sandbox"])
  assert.equal((await get(`/api/admin/${path}`)).status, 404, path);
for (const path of ["/fr", "/ar/not-a-page", "/api/billing", "/api/contact", "/api/shipping/wallet", "/api/integrations/zid/connect"])
  assert.equal((await get(path)).status, 404, path);
const image = await get("/brand/og-ar.png");
assert.equal(image.status, 200);
assert.match(image.headers.get("content-type"), /image\/png/);
const png = Buffer.from(await image.arrayBuffer());
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
console.log("PASS closed areas, pages that do not exist, share image");
console.log("PASS everything");
