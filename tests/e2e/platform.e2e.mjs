// A company's workspace and the team's desk, end to end: the two areas that the
// marketing website keeps closed (src/lib/areas.ts), here opened by the host's
// settings. The built app, started as in its image, with an in-process stand-in
// for Supabase, driven in WebKit and Chromium. No account, no key, and nothing
// outside this machine is asked.
//
//   npx next build --webpack && PLAYWRIGHT=<folder that has playwright installed> node --test tests/e2e/platform.e2e.mjs
//
// The app is built without the address of Supabase, as on its host, and gets it
// when it starts. The website itself is in marketing-site.e2e.mjs.
// SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import test, { after, before, beforeEach } from "node:test";

const SETTINGS = { NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54390", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", RELOAD_OPEN_AREAS: "platform,team" };
const SUPABASE = Number(new URL(SETTINGS.NEXT_PUBLIC_SUPABASE_URL).port);
const WEB = SUPABASE + 12;
const ORIGIN = `http://localhost:${WEB}`;
const ROOT = join(import.meta.dirname, "../..");
const STORE_WORDS = /متجر|متاجر|تاجر|(?<![\u0621-\u064a])(?:سلة|زد)(?![\u0621-\u064a])|شوبيفاي|إرجاع|مرتجع|\bstores?\b|\bsalla\b|\bzid\b|shopify|\breturns?\b|merchant/i;

/* ----------------------------------------------- the stand-in for Supabase */

const USER = { id: randomUUID(), aud: "authenticated", role: "authenticated", email: "sara@example.com", user_metadata: { full_name: "سارة العتيبي" }, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const COMPANY = "11111111-1111-4111-8111-111111111111";
const OWN = "22222222-2222-4222-8222-222222222222";
const NAME = "شركة الواحة للتقنية";
const base64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const hour = Math.floor(Date.now() / 1000) + 3600;
const TOKEN = `${base64({ alg: "HS256", typ: "JWT" })}.${base64({ sub: USER.id, exp: hour, role: "authenticated" })}.${base64("not checked here")}`;
const SESSION = { access_token: TOKEN, token_type: "bearer", expires_in: 3600, expires_at: hour, refresh_token: randomUUID(), user: USER };
const fresh = () => ({ companies: [{ store_id: COMPANY, role: "owner", stores: { name: "My Store" } }], crm: null, down: false, ended: false, gone: false, limited: false, paused: 0, unknown: false, team: null });
let db = fresh();
let asked = [];

const LEADS = [{ id: "33333333-3333-4333-8333-333333333333", store_name: NAME, contact_name: "سارة العتيبي", store_platform: "Zoho", interest: null, status: "new", source_type: "qr", source_label: "Event signup · مدير المبيعات", created_at: "2026-12-24T09:00:00Z", next_follow_up_at: null, owner_user_id: null, store_id: null }];
const zoho = (status = "CONNECTED") => ({ status, external_org_name: NAME, connected_at: "2026-12-20T09:00:00Z", last_synced_at: "2026-12-23T21:15:00Z" });
const company = (role = "owner") => [{ store_id: COMPANY, role, stores: { name: NAME } }];
const bodyOf = async (request) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
};
const supabase = createServer(async (request, response) => {
  const url = new URL(request.url, "http://supabase");
  const send = (status, payload) => response.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-expose-headers": "*" }).end(payload === undefined ? "" : JSON.stringify(payload));
  if (request.method === "OPTIONS") {
    // The wildcard does not cover Authorization.
    return response.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": request.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "GET, POST, PATCH" }).end();
  }
  const body = request.method === "GET" ? null : await bodyOf(request);
  asked.push({ method: request.method, path: url.pathname, query: url.search, body });
  if (url.pathname === "/auth/v1/otp") {
    if (db.paused) return send(429, { code: 429, error_code: "over_email_send_rate_limit", msg: `For security purposes, you can only request this after ${db.paused} seconds.` });
    if (db.limited) return send(429, { code: 429, error_code: "over_email_send_rate_limit", msg: "email rate limit exceeded" });
    if (db.unknown && !body.create_user) return send(422, { code: 422, error_code: "otp_disabled", msg: "Signups not allowed for otp" });
    return send(200, {});
  }
  if (url.pathname === "/auth/v1/logout") return send(204);
  if (url.pathname === "/auth/v1/token") return body.auth_code === "good" && body.code_verifier ? send(200, SESSION) : send(400, { code: 400, error_code: "flow_state_expired", msg: "expired" });
  if (db.gone && url.pathname === "/auth/v1/user") return send(403, { code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" });
  const signedIn = !db.ended && request.headers.authorization === `Bearer ${TOKEN}`;
  if (url.pathname === "/auth/v1/user") return signedIn ? send(200, USER) : send(403, { code: 403, error_code: "session_not_found", msg: "Session from session_id claim in JWT does not exist" });
  if (!signedIn) return send(401, { message: "no session" });
  if (url.pathname === "/rest/v1/memberships") return send(200, db.companies);
  if (url.pathname === "/rest/v1/crm_connections") return db.down ? send(500, { message: "down" }) : send(200, db.crm ? [db.crm] : []);
  if (url.pathname === "/rest/v1/stores" && request.method === "PATCH") {
    db.companies[0].stores.name = body.name;
    return send(200, { id: COMPANY });
  }
  if (url.pathname === "/rest/v1/rpc/create_my_store_workspace") {
    db.companies = [{ store_id: COMPANY, role: "owner", stores: { name: body.p_store_name } }];
    return send(200, COMPANY);
  }
  if (url.pathname === "/rest/v1/platform_admins") return send(200, db.team ? [{ role: db.team }] : []);
  if (url.pathname === "/rest/v1/rpc/claim_platform_invite") return send(200, null);
  if (url.pathname === "/rest/v1/rpc/list_platform_team") return send(200, [{ user_id: USER.id, email: USER.email, full_name: USER.user_metadata.full_name, role: db.team, joined_at: USER.created_at, last_sign_in_at: null }]);
  if (url.pathname === "/rest/v1/leads") return send(200, LEADS);
  if (url.pathname === "/rest/v1/platform_admin_events" && request.method === "POST") return send(201);
  if (/^\/rest\/v1\/(?:stores|platform_admin_events|audit_events|eligibility_decisions|integration_events|product_reports)$/.test(url.pathname) && request.method === "GET") return send(200, []);
  if (url.pathname === "/functions/v1/whatsapp-campaigns") return send(200, { live: false, signup: null, sender: null, templates: [], campaigns: [], contacts: [], opted: [] });
  if (/^\/rest\/v1\/(?:whatsapp_|support_tickets|store_knowledge|return_cases|policy_|commerce_connections)/.test(url.pathname)) return send(200, []);
  return send(404, {});
});

/* ------------------------------------------------------------------- the app */

let app;
before(async () => {
  await new Promise((resolve) => supabase.listen(SUPABASE, "127.0.0.1", resolve));
  // On every address, as in the image: request.url then has 0.0.0.0, not the address the visitor used.
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", String(WEB)], { cwd: ROOT, env: { ...process.env, ...SETTINGS, NODE_ENV: "production" }, stdio: ["ignore", "ignore", "inherit"] });
  for (let tries = 0; ; tries += 1) {
    if (await fetch(`${ORIGIN}/robots.txt`).then((answer) => answer.ok, () => false)) break;
    assert.ok(tries < 240, "the app did not start");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
});
after(() => {
  app?.kill("SIGKILL");
  supabase.closeAllConnections?.();
  supabase.close();
});
beforeEach(() => {
  db = fresh();
  asked = [];
});

test("sign-in does not depend on the build: the browser code has no address of Supabase, the page has it", async () => {
  const code = readdirSync(join(ROOT, ".next/static"), { recursive: true }).filter((file) => file.endsWith(".js"));
  assert.ok(code.length > 10);
  for (const file of code) assert.ok(!readFileSync(join(ROOT, ".next/static", file), "utf8").includes(`127.0.0.1:${SUPABASE}`), file);
  const page = await (await fetch(`${ORIGIN}/auth`)).text();
  assert.ok(page.includes(`"url":"http://127.0.0.1:${SUPABASE}","key":"sb_publishable_test"`));
});

/* --------------------------------------------------------- in real browsers */

const playwright = process.env.PLAYWRIGHT ? createRequire(join(process.env.PLAYWRIGHT, "package.json"))("playwright") : null;
const PHONE = { width: 390, height: 780 };
const DESK = { width: 1280, height: 860 };

for (const engine of ["webkit", "chromium"]) {
  const options = { skip: playwright ? false : "PLAYWRIGHT is not set", timeout: 180_000 };
  let last;
  const drive = (name, run) => test(`${engine}: ${name}`, options, async () => {
    const browser = await playwright[engine].launch();
    try {
      await run(browser);
    } catch (error) {
      const screen = (await last?.locator("body").innerText().catch(() => "")) ?? "";
      throw new Error(`${error.message}\n--- on the screen (${last?.url()}) ---\n${screen.slice(0, 1200)}`, { cause: error.stack?.split("\n").find((line) => line.includes(".e2e.mjs")) });
    } finally {
      await browser.close();
    }
  });
  const open = async (browser, path, { size = DESK, signedIn = false, locale = "ar", theme = "light" } = {}) => {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, isMobile: size === PHONE, hasTouch: size === PHONE, locale: locale === "ar" ? "ar-SA" : "en-US", timezoneId: "Asia/Riyadh", colorScheme: theme, reducedMotion: "reduce" });
    await context.addCookies([
      { name: "relod-language", value: locale, url: ORIGIN },
      ...(signedIn ? [{ name: "sb-127-auth-token", value: `base64-${Buffer.from(JSON.stringify(SESSION)).toString("base64url")}`, url: ORIGIN }] : []),
    ]);
    await context.route((url) => !["localhost", "127.0.0.1", "fonts.googleapis.com", "fonts.gstatic.com"].includes(url.hostname), (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(12_000);
    last = page;
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto(ORIGIN + path);
    return { context, page, errors };
  };
  /** What is on the screen now, once nothing moves: all of it to be seen, no word of a store, nothing wider than the screen, no script error. */
  const look = async ({ page, errors }, name, { words = true, known = /^$/ } = {}) => {
    await page.waitForFunction(() => {
      const seen = (node) => { for (let at = node; at; at = at.parentElement) if (Number(getComputedStyle(at).opacity) < 0.99) return false; return true; };
      const moving = document.getAnimations().some((one) => one.playState === "running" && one.effect?.getComputedTiming().iterations !== Infinity);
      return !moving && [...document.querySelectorAll("h1, .admin-card, [role=dialog]")].every(seen);
    });
    await page.waitForTimeout(300);
    if (words) assert.doesNotMatch(await page.locator("body").innerText(), STORE_WORDS, name);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(wide <= 1, `${name}: ${wide}px wider than the screen`);
    assert.deepEqual(errors.filter((error) => !known.test(error)), [], name);
    if (!process.env.SHOTS) return;
    mkdirSync(process.env.SHOTS, { recursive: true });
    await page.screenshot({ path: join(process.env.SHOTS, `${engine}-${name}.png`) });
  };

  drive("signing in by e-mail, from a closed page to that page", async (browser) => {
    const visit = await open(browser, "/app/integrations", { size: PHONE });
    const { page } = visit;
    await page.waitForURL(/\/auth\?returnUrl=%2Fapp%2Fintegrations$/);
    const dialog = page.getByRole("dialog");
    await dialog.getByText("تسجيل الدخول إلى ريلود").waitFor();
    await look(visit, "auth-phone-ar");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await page.getByRole("heading", { name: "مساحة عملك في ريلود" }).waitFor();
    await look(visit, "auth-closed-phone-ar");
    await page.getByRole("main").getByRole("button", { name: "تسجيل الدخول" }).click();
    const ask = async () => {
      await dialog.locator("#auth-email").fill("Sara@Example.com ");
      await dialog.getByRole("button", { name: "المتابعة بالبريد الإلكتروني" }).click();
      await dialog.getByText("تحقق من بريدك الإلكتروني").waitFor();
    };
    await ask();
    const sent = asked.find((entry) => entry.path === "/auth/v1/otp");
    assert.equal(sent.body.email, "sara@example.com");
    const link = new URLSearchParams(sent.query).get("redirect_to");
    assert.equal(link, `${ORIGIN}/auth/callback?next=%2Fapp%2Fintegrations`);
    assert.equal(sent.body.create_user, false, "Reload's team makes the accounts, not this page");
    // A link that no longer works says so, and keeps where they were going.
    await page.goto(`${link}&code=used`);
    await page.waitForURL(/\/auth\?error=link&returnUrl=%2Fapp%2Fintegrations$/);
    await dialog.getByText(/رابط الدخول انتهت صلاحيته/).waitFor();
    await look(visit, "auth-old-link-phone-ar");
    await ask();
    await page.goto(`${link}&code=good`);
    await page.waitForURL(`${ORIGIN}/app/integrations`);
    await page.getByRole("heading", { name: "ربط الـCRM" }).waitFor();
  });

  drive("an address without an account is answered like any other, and is shown the way to a demo", async (browser) => {
    db.unknown = true;
    const visit = await open(browser, "/auth", { size: PHONE });
    const dialog = visit.page.getByRole("dialog");
    assert.equal(await dialog.getByRole("link", { name: "اطلب ديمو" }).getAttribute("href"), "/#book");
    assert.equal(await dialog.getByRole("link", { name: /حساب/ }).count(), 0);
    await dialog.locator("#auth-email").fill("somebody@example.com");
    await dialog.getByRole("button", { name: "المتابعة بالبريد الإلكتروني" }).click();
    await dialog.getByText("تحقق من بريدك الإلكتروني").waitFor();
    await dialog.getByText("إذا كان فريق ريلود قد جهّز حسابًا بهذا البريد", { exact: false }).waitFor();
    await look(visit, "auth-sent-phone-ar");
    assert.equal(asked.find((entry) => entry.path === "/auth/v1/otp").body.create_user, false);
  });

  drive("the team signs in on its own page, by e-mail, and its desk opens; a stranger's account does not open it", async (browser) => {
    db.team = "owner";
    const visit = await open(browser, "/admin", { locale: "ar" });
    const { page } = visit;
    await page.waitForURL(`${ORIGIN}/admin/login`);
    await page.locator("#team-email").fill("sara@example.com");
    await page.locator("#team-email").press("Enter");
    await page.getByRole("heading", { name: "تحقق من بريدك" }).waitFor();
    const link = new URLSearchParams(asked.find((entry) => entry.path === "/auth/v1/otp").query).get("redirect_to");
    assert.equal(link, `${ORIGIN}/auth/callback?next=%2Fadmin`);
    // One that no longer works brings them back to their own page, which says so.
    await page.goto(`${link}&code=used`);
    await page.waitForURL(`${ORIGIN}/admin/login?error=link`);
    await page.getByText(/رابط الدخول انتهت صلاحيته/).waitFor();
    await look(visit, "team-old-link-desk-ar", { words: false });
    await page.locator("#team-email").fill("sara@example.com");
    await page.locator("#team-email").press("Enter");
    await page.getByRole("heading", { name: "تحقق من بريدك" }).waitFor();
    await page.goto(`${link}&code=good`);
    await page.waitForURL(`${ORIGIN}/admin`);
    await page.getByText("العملاء المحتملون").first().waitFor();
    await page.goto(`${ORIGIN}/admin?view=leads`);
    await page.getByText(NAME).first().waitFor();
    // With Reduce Motion the desk's counters begin at their value in the browser and at 0 on the server, so React draws them again.
    await look(visit, "team-leads-desk-ar", { words: false, known: /#418/ });
    db.team = null;
    await page.goto(`${ORIGIN}/admin`);
    await page.getByRole("heading", { name: "هذا الحساب ليس ضمن الفريق بعد" }).waitFor();
  });

  drive("a link that is refused says so, also when only the page can see the refusal, and so does the sending limit", async (browser) => {
    const refusal = "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=";
    const { page } = await open(browser, `/auth/callback?next=%2Fapp%2Fsettings${refusal}`, { size: PHONE });
    const dialog = page.getByRole("dialog");
    await dialog.getByText(/رابط الدخول انتهت صلاحيته/).waitFor();
    assert.equal(page.url(), `${ORIGIN}/auth?returnUrl=%2Fapp%2Fsettings`, "the refusal is out of the address, the destination is kept");
    // Asked twice within a minute, for instance from another device: how long to wait, not that all e-mails are used up.
    db.paused = 42;
    await dialog.locator("#auth-email").fill("sara@example.com");
    await dialog.getByRole("button", { name: "المتابعة بالبريد الإلكتروني" }).click();
    await dialog.getByText("طلبت رابطًا لهذا البريد قبل أقل من دقيقة.", { exact: false }).waitFor();
    await dialog.getByRole("button", { name: /المحاولة بعد \u2066?(?:4[0-2]|3\d)/ }).waitFor();
    assert.equal(await dialog.getByText(/حد الإرسال/).count(), 0);
    Object.assign(db, { paused: 0, limited: true });
    const again = await open(browser, "/auth", { size: PHONE });
    await again.page.getByRole("dialog").locator("#auth-email").fill("sara@example.com");
    await again.page.getByRole("dialog").getByRole("button", { name: "المتابعة بالبريد الإلكتروني" }).click();
    await again.page.getByRole("dialog").getByText(/وصلت رسائل تسجيل الدخول إلى حد الإرسال/).waitFor();
    assert.equal(await again.page.getByRole("dialog").getByText("تحقق من بريدك الإلكتروني").count(), 0);
  });

  drive("WhatsApp campaigns are kept, off the menu, for who runs the workspace", async (browser) => {
    db.companies = company();
    const visit = await open(browser, "/app/campaigns", { signedIn: true });
    const { page } = visit;
    await page.getByRole("heading", { name: "حملات واتساب" }).waitFor();
    await page.getByText("لا توجد حملات بعد").first().waitFor();
    assert.equal(await page.locator("[data-sidebar=menu-button]").count(), 5, "three pages, the public site and sign-out");
    await look(visit, "campaigns-desk-ar");
    await page.goto(`${ORIGIN}/app/inbox`);
    await page.getByRole("heading", { name: "المحادثات" }).waitFor();
    await page.getByText("تابع الردود على حملاتك من هنا.").waitFor();
    await look(visit, "inbox-desk-ar");
    db.companies = company("member");
    await page.goto(`${ORIGIN}/app/campaigns`);
    await page.getByText("يدير الحملات مسؤولو مساحة العمل.").waitFor();
  });

  drive("after sign-in nobody is sent to another site, and a session ended elsewhere asks again", async (browser) => {
    for (const [address, lands] of [["/%5Cevil.example", "/app"], ["//evil.example", "/app"], ["/%09/evil.example", "/app"], ["/app/settings", "/app/settings"]]) {
      const { page } = await open(browser, `/auth?returnUrl=${address}`, { signedIn: true });
      await page.waitForURL(ORIGIN + lands);
    }
    const { page } = await open(browser, "/app", { signedIn: true });
    await page.getByRole("heading", { name: "لنجهّز فريقك" }).waitFor();
    db.ended = true;
    await page.locator("[data-sidebar=menu-button]", { hasText: "الإعدادات" }).click();
    await page.waitForURL(/\/auth\?returnUrl=%2Fapp%2Fsettings$/);
    await page.getByRole("dialog").getByText("تسجيل الدخول إلى ريلود").waitFor();
    // An account that was removed: the browser still has its session, and the page lets go of it instead of standing still.
    Object.assign(db, { ended: false, gone: true });
    const removed = await open(browser, "/auth", { signedIn: true });
    await removed.page.getByRole("dialog").getByText("تسجيل الدخول إلى ريلود").waitFor();
    // Where they were going, with all of its address.
    const deep = await open(browser, "/app/settings?tab=team");
    await deep.page.waitForURL(`${ORIGIN}/auth?returnUrl=%2Fapp%2Fsettings%3Ftab%3Dteam`);
  });

  drive("a new company sees what is left, step by step, and no store anywhere", async (browser) => {
    const visit = await open(browser, "/app", { signedIn: true });
    const { page } = visit;
    await page.getByRole("heading", { name: "لنجهّز فريقك" }).waitFor();
    for (const step of ["اكتب اسم شركتك", "اربط Zoho CRM"]) await page.getByText(step, { exact: true }).waitFor();
    // Reload connects Zoho together with the company, so nobody can say how long that takes.
    assert.doesNotMatch(await page.locator("body").innerText(), /باقي/);
    await page.getByText("لنربط Zoho ونجهّز تطبيق فريقك معك.", { exact: false }).waitFor();
    assert.doesNotMatch(await page.locator("body").innerText(), /My Store/);
    await page.getByText("شركتك", { exact: true }).first().waitFor();
    assert.equal(await page.locator("[data-sidebar=menu-button]").count(), 5, "three pages, the public site and sign-out");
    await look(visit, "overview-new-desk-ar");
    await page.getByRole("link", { name: "افتح الإعدادات" }).click();
    await page.waitForURL(`${ORIGIN}/app/settings`);
    await page.locator("#store-name").fill(NAME);
    await page.getByRole("button", { name: "حفظ التغييرات" }).click();
    await page.getByText("تم حفظ اسم الشركة").waitFor();
    assert.deepEqual(asked.find((entry) => entry.method === "PATCH").body, { name: NAME });
    await page.locator("[data-sidebar=header]").getByText(NAME).waitFor();
    await look(visit, "settings-desk-ar");
  });

  drive("a company that is ready, in Arabic and English, light and dark", async (browser) => {
    Object.assign(db, { companies: company(), crm: zoho() });
    const visit = await open(browser, "/app", { signedIn: true, size: PHONE });
    const { page } = visit;
    await page.getByRole("heading", { name: "شركتك جاهزة" }).waitFor();
    await look(visit, "overview-ready-phone-ar");
    await page.getByRole("button", { name: "المزيد" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "الموقع العام" }).waitFor();
    await look(visit, "more-phone-ar");
    const english = await open(browser, "/app", { signedIn: true, locale: "en", theme: "dark" });
    await english.page.getByRole("heading", { name: "Your company is ready" }).waitFor();
    await look(english, "overview-ready-desk-en-dark");
  });

  drive("an employee sees only their own part, and lands in the company they were added to", async (browser) => {
    // The database gives every new account an empty workspace of its own, which comes first.
    db.companies = [{ store_id: OWN, role: "owner", stores: { name: "My Store" } }, ...company("member")];
    db.crm = zoho();
    const visit = await open(browser, "/app", { signedIn: true, size: PHONE });
    const { page } = visit;
    await page.getByRole("heading", { name: "مساحة عمل شركتك" }).waitFor();
    assert.equal(await page.getByText("اكتب اسم شركتك").count(), 0, "naming the company is not theirs to do");
    assert.ok(asked.filter((entry) => entry.path === "/rest/v1/crm_connections").every((entry) => entry.query.includes(COMPANY)), "the company with a name was opened");
    await look(visit, "overview-employee-phone-ar");
    // Also when they have named their own.
    db.companies[0].stores.name = "مساحة سارة";
    const named = await open(browser, "/app", { signedIn: true, size: PHONE });
    await named.page.getByRole("heading", { name: "مساحة عمل شركتك" }).waitFor();
    db.companies[0].stores.name = "My Store";
    const desk = await open(browser, "/app", { signedIn: true });
    await desk.page.locator("[data-sidebar=header]").getByRole("button", { name: "تبديل مساحة العمل" }).click();
    await desk.page.getByRole("menuitem", { name: "شركة بلا اسم" }).waitFor();
  });

  drive("a connection that cannot be read is not shown as missing", async (browser) => {
    Object.assign(db, { companies: company(), down: true });
    const { page } = await open(browser, "/app", { signedIn: true });
    await page.getByText("تعذّر التحقق من الربط. أعد تحميل الصفحة.").waitFor({ timeout: 60_000 });
    await page.goto(`${ORIGIN}/app/integrations`);
    await page.getByText("أعد تحميل الصفحة لترى حالة الربط.").waitFor({ timeout: 60_000 });
    assert.equal(await page.getByRole("link", { name: "راسلنا" }).count(), 0, "nothing to connect while nobody knows");
  });

  drive("the CRM connection: Zoho only, in each of its states", async (browser) => {
    const visit = await open(browser, "/app/integrations", { signedIn: true });
    const { page } = visit;
    await page.getByRole("heading", { name: "ربط الـCRM" }).waitFor();
    assert.deepEqual(await page.locator(".admin-card h2").allInnerTexts(), ["Zoho CRM"], "one CRM to connect");
    assert.match(await page.getByRole("link", { name: "راسلنا" }).getAttribute("href"), /^mailto:info@reload\.sa\?subject=/);
    await look(visit, "crm-new-desk-ar");
    db.crm = zoho();
    await page.reload();
    await page.getByText(NAME).waitFor();
    await page.getByText(/تم الربط \u2066?20\u2069? ديسمبر \u2066?2026/).waitFor(); // Numbers are isolated from the Arabic around them.
    assert.doesNotMatch(await page.locator("body").innerText(), /2026-12-20T/, "a date, not a time stamp");
    await look(visit, "crm-connected-desk-ar");
    Object.assign(db, { crm: zoho("EXPIRED"), companies: company("member") });
    await page.reload();
    await page.getByText("يحتاج انتباهًا").waitFor();
    const phone = await open(browser, "/app/integrations", { signedIn: true, size: PHONE, locale: "en" });
    await phone.page.getByRole("heading", { name: "CRM connection" }).waitFor();
    await look(phone, "crm-ended-phone-en");
  });

  drive("a person without a company makes one", async (browser) => {
    db.companies = [];
    const visit = await open(browser, "/app", { signedIn: true });
    const { page } = visit;
    await page.getByRole("heading", { name: "أنشئ مساحة عمل شركتك" }).waitFor();
    await look(visit, "create-company-desk-ar");
    await page.locator("#store-name").fill("شركة نوفا");
    await page.getByRole("button", { name: "إنشاء مساحة العمل" }).click();
    await page.getByRole("heading", { name: "لنجهّز فريقك" }).waitFor();
    assert.equal(asked.find((entry) => entry.path.endsWith("create_my_store_workspace")).body.p_store_name, "شركة نوفا");
  });

  drive("the menu of commands has the three pages, and an old address of a store screen opens the workspace", async (browser) => {
    const visit = await open(browser, "/app/cases/11111111-1111-4111-8111-111111111111", { signedIn: true });
    const { page } = visit;
    await page.waitForURL(`${ORIGIN}/app`);
    await page.getByRole("button", { name: "فتح قائمة الأوامر" }).click();
    const menu = page.getByRole("dialog");
    await menu.getByRole("option", { name: "ربط الـCRM" }).waitFor();
    assert.equal(await menu.getByRole("option").count(), 5, "three pages, the language and the theme");
    await look(visit, "commands-desk-ar");
    await menu.getByRole("option", { name: "ربط الـCRM" }).click();
    await page.waitForURL(`${ORIGIN}/app/integrations`);
  });
}
