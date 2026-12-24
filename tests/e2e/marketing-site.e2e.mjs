// The marketing website end to end: the built app, started with the settings of
// its host, and driven in WebKit and Chromium. The mailbox's server, the service
// that writes to visitors and the database are stand-ins in this process: a
// request is really sent, over SMTP, to a server that keeps it here. Nothing
// reaches a real mailbox. What the pages ask of other hosts is cut, or, for the
// homepage's own scripts, only read.
//
//   npx next build --webpack && PLAYWRIGHT=<folder that has playwright installed> node --test tests/e2e/marketing-site.e2e.mjs
//
// The platform's and the team's own pages, which this host keeps closed, are in
// platform.e2e.mjs. SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import { createRequire } from "node:module";
import { createServer as createTcpServer } from "node:net";
import { join } from "node:path";
import test, { after, before, beforeEach } from "node:test";

const ROOT = join(import.meta.dirname, "../..");
const [DATABASE, MAIL, RESEND, SITE, TEAM, BUSY] = [56390, 56391, 56392, 56402, 56403, 56404];
const ORIGIN = `http://localhost:${SITE}`;
const MAILBOX = { user: "website@mail.example", pass: "made up for this test" };
/** What the host sets when the app starts. No area is open there (src/lib/areas.ts). */
const HOST = {
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DATABASE}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SERVICE_ROLE_KEY: "made up for this test",
};
const SMTP = { ZOHO_SMTP_HOST: "127.0.0.1", ZOHO_SMTP_PORT: String(MAIL), ZOHO_SMTP_SECURE: "false", ZOHO_SMTP_USER: MAILBOX.user, ZOHO_SMTP_PASS: MAILBOX.pass };
const STORE_WORDS = /متجر|متاجر|تاجر|(?<![\u0621-\u064a])(?:سلة|زد)(?![\u0621-\u064a])|شوبيفاي|إرجاع|مرتجع|\bstores?\b|\bsalla\b|\bzid\b|shopify|\breturns?\b|merchant/i;
/** What a page for visitors must not offer: a way in, an account, a trial. */
const WAY_IN = /تسجيل الدخول|سجّل دخولك|إنشاء حساب|أنشئ حساب|جرّب ريلود|sign in|log ?in|sign up|create (?:an |your company's )?account|try reload|free trial/i;

/* ------------------------------------------ the stand-in for the mailbox */

let box = [];
let postman = "works"; // or "refuses", "gone", "slow"

const bytes = (text) => Buffer.from(text, "latin1").toString("utf8");
const quoted = (text) => text.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
const base64 = (text) => Buffer.from(text, "base64").toString("latin1");
/** Header lines with their folds undone and their encoded words (RFC 2047) decoded. */
const headersOf = (text) => Object.fromEntries(text.replace(/\r\n[ \t]+/g, " ").split("\r\n").map((line) => {
  const at = line.indexOf(":");
  const value = line.slice(at + 1).trim().replace(/\?=\s+=\?/g, "?==?").replace(/=\?utf-8\?([bq])\?(.*?)\?=/gi, (_, kind, word) => (/b/i.test(kind) ? base64(word) : quoted(word.replace(/_/g, " "))));
  return [line.slice(0, at).toLowerCase(), bytes(value)];
}));
const halves = (part) => [headersOf(part.slice(0, part.indexOf("\r\n\r\n"))), part.slice(part.indexOf("\r\n\r\n") + 4)];
function letterOf(raw, to) {
  const [headers, body] = halves(raw);
  const boundary = /boundary="([^"]+)"/.exec(headers["content-type"])[1];
  const parts = body.split(`--${boundary}`).slice(1, -1).map((part) => halves(part.replace(/^\r\n/, "")));
  const read = (type) => {
    const [head, text] = parts.find(([headers]) => headers["content-type"].startsWith(type));
    return bytes(head["content-transfer-encoding"] === "base64" ? base64(text) : quoted(text)).replace(/\r\n/g, "\n").trim();
  };
  return { to, headers, text: read("text/plain"), html: read("text/html") };
}
const mailbox = createTcpServer((socket) => {
  socket.on("error", () => {});
  if (postman === "gone") return socket.destroy();
  const say = (line) => socket.write(`${line}\r\n`);
  let [rest, letter, to, known] = ["", null, [], false];
  say("220 mail.example ESMTP");
  socket.on("data", (chunk) => {
    rest += chunk.toString("latin1");
    for (let end; (end = rest.indexOf("\r\n")) >= 0; ) {
      const line = rest.slice(0, end);
      rest = rest.slice(end + 2);
      if (letter) {
        if (line !== ".") letter.push(line.startsWith("..") ? line.slice(1) : line);
        else {
          box.push(letterOf(letter.join("\r\n"), to));
          letter = null;
          setTimeout(() => say("250 2.0.0 kept"), postman === "slow" ? 1500 : 0);
        }
      } else if (/^EHLO/i.test(line)) say("250-mail.example\r\n250-AUTH PLAIN\r\n250 8BITMIME");
      else if (/^AUTH PLAIN /i.test(line)) {
        known = base64(line.slice(11)) === `\0${MAILBOX.user}\0${MAILBOX.pass}`;
        say(known ? "235 2.7.0 welcome" : "535 5.7.8 who is this");
      } else if (/^MAIL FROM:/i.test(line)) say(known ? "250 ok" : "530 5.7.0 sign in first");
      else if (/^RCPT TO:/i.test(line)) {
        if (postman === "refuses") say("550 5.1.1 not here");
        else {
          to.push(/<(.*)>/.exec(line)[1]);
          say("250 ok");
        }
      } else if (/^DATA/i.test(line)) {
        letter = [];
        say("354 go on");
      } else if (/^QUIT/i.test(line)) {
        say("221 bye");
        socket.end();
      } else say("250 ok");
    }
  });
});

/* ----------------------------------------- the stand-in for the database */

let asked = [];
let databaseDown = false; // or true, or "silent"
const database = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  asked.push({ method: request.method, path: request.url.split("?")[0], key: request.headers.apikey, body: body ? JSON.parse(body) : null });
  const answer = (status, payload) => response.writeHead(status, { "content-type": "application/json" }).end(payload === undefined ? "" : JSON.stringify(payload));
  if (databaseDown === "silent") return;
  if (databaseDown) return answer(500, { message: "down" });
  return request.url.startsWith("/rest/v1/leads") ? answer(201) : answer(401, { message: "no session" });
});

/* ------------------- the stand-in for the service that writes to visitors */

let written = [];
let service = "works"; // or "refuses", "silent"
const resend = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  written.push({ method: request.method, path: request.url, key: request.headers.authorization, once: request.headers["idempotency-key"], ...JSON.parse(body) });
  if (service === "silent") return;
  const [status, answer] = service === "refuses" ? [403, { name: "restricted_api_key" }] : [200, { id: "1" }];
  response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(answer));
});
/** It goes out after the answer to the visitor, so: what was written to this address within a second. */
const writtenTo = async (address, enough = 1) => {
  const found = () => written.filter(({ to }) => to.some((one) => one.toLowerCase().startsWith(address)));
  for (let tries = 0; tries < 20 && found().length < enough; tries += 1) await new Promise((resolve) => setTimeout(resolve, 50));
  return found();
};

/* ------------------------------------------------------------------ the app */

const apps = [];
const start = async (port, settings) => {
  // On every address, as in the image: request.url then has 0.0.0.0, not the address the visitor used.
  const { PATH, HOME } = process.env;
  apps.push(spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", String(port)], { cwd: ROOT, env: { PATH, HOME, NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production", ...settings }, stdio: ["ignore", "ignore", "inherit"] }));
  for (let tries = 0; ; tries += 1) {
    if (await fetch(`http://127.0.0.1:${port}/robots.txt`).then((answer) => answer.ok, () => false)) return;
    assert.ok(tries < 240, "the app did not start");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
};
before(async () => {
  await Promise.all([[database, DATABASE], [mailbox, MAIL], [resend, RESEND]].map(([server, port]) => new Promise((resolve) => server.listen(port, "127.0.0.1", resolve))));
  // The second one has the team's desk open and no mailbox, the third a mailbox that is soon full.
  await Promise.all([start(SITE, { ...HOST, ...SMTP, RESEND_API_KEY: "made up for this test", RESEND_BASE_URL: `http://127.0.0.1:${RESEND}` }), start(TEAM, { ...HOST, RELOAD_OPEN_AREAS: "team" }), start(BUSY, { ...HOST, ...SMTP, DEMO_REQUESTS_PER_MINUTE: "2" })]);
});
after(() => {
  for (const app of apps) app.kill("SIGKILL");
  database.closeAllConnections();
  database.close();
  mailbox.close();
  resend.closeAllConnections();
  resend.close();
});
beforeEach(() => {
  [box, asked, written, postman, databaseDown, service] = [[], [], [], "works", false, "works"];
});

/** One plain request; a browser's own fetch would follow redirects and forbid some of these headers. */
const ask = (path, { method = "GET", headers = {}, body, port = SITE } = {}) => new Promise((resolve, reject) => {
  const request = httpRequest({ host: "127.0.0.1", port, path, method, headers }, async (answer) => {
    let text = "";
    for await (const chunk of answer) text += chunk;
    resolve({ status: answer.statusCode, headers: answer.headers, to: answer.headers.location, text });
  });
  request.on("error", reject).end(body);
});
const SARA = { name: "سارة العتيبي", email: "sara@example.com", role: "مدير المبيعات", company: "شركة الواحة للتقنية", phone: "0500000000", crm: "Zoho", lang: "ar", website: "", from: "" };
const post = async (fields, options = {}) => {
  const { status, text } = await ask("/api/demo-request", { method: "POST", headers: { "content-type": "application/json", ...options.headers }, body: typeof fields === "string" ? fields : JSON.stringify({ ...SARA, ...fields }), port: options.port });
  return { status, ...JSON.parse(text) };
};

/* ------------------------------------------------------- pages and addresses */

test("addresses, languages, crawlers' files and closed areas (scripts/check-public-seo.mjs)", () => {
  const said = execFileSync(process.execPath, ["scripts/check-public-seo.mjs"], { cwd: ROOT, env: { ...process.env, SEO_CHECK_ORIGIN: ORIGIN }, encoding: "utf8" });
  assert.match(said, /^PASS everything/m);
});

test("the address without www leads to the site, and the printed event code to the form in the phone's language", async () => {
  for (const headers of [{ host: "reload.sa" }, { host: "10.0.0.5:3000", "x-forwarded-host": "reload.sa" }]) {
    const answer = await ask("/privacy?x=1", { headers });
    assert.deepEqual([answer.status, answer.to], [308, "https://www.reload.sa/privacy?x=1"]);
  }
  assert.equal((await ask("/privacy", { headers: { host: "www.reload.sa" } })).status, 200);
  // What the event kit prints, and what it printed before. The second takes two steps, and a browser carries "#book" over the second.
  const [, host, path] = /EVENT_QR_URL = "https:\/\/([^/"]+)(\/[^"]+)"/.exec(readFileSync(join(ROOT, "src/lib/brand-qr.ts"), "utf8"));
  assert.deepEqual([host, path], ["www.reload.sa", "/qr"]);
  for (const name of [host, "reload.sa"])
    for (const [language, form] of [["ar-SA,ar;q=0.9", "/?from=event#book"], ["en-SA,en;q=0.9,ar;q=0.8", "/?from=event#book"], ["en-US,en;q=0.9", "/en?from=event#book"]]) {
      const code = await ask(path, { headers: { host: name, "accept-language": language } });
      assert.deepEqual([code.status, code.to], [307, form], `${name} ${language}`);
    }
  const home = await ask("/?from=event", { headers: { host: "reload.sa" } });
  assert.deepEqual([home.status, home.to], [308, "https://www.reload.sa/?from=event"]);
});

/** The cookie of somebody who signed in on another day: well formed, so that a page that asks who it is does ask the sign-in service. */
const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const later = Math.floor(Date.now() / 1000) + 3600;
const OLD_SESSION = `sb-127-auth-token=base64-${part({ access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: "x", exp: later })}.x`, token_type: "bearer", expires_in: 3600, expires_at: later, refresh_token: "x", user: { id: "x" } })}`;

test("visitors reach nothing of the platform and nothing of the team's desk, however the address is written", async () => {
  for (const path of ["/admin", "/admin/", "/admin/login", "/admin/login?error=link", "/admin/setup", "/admin/shipping", "/admin/workspaces/11111111-1111-4111-8111-111111111111", "/%61dmin/login", "//admin/login", "/Admin/login", "/admin/login.png", "/admin/workspaces/x.png"])
    for (const headers of [{}, { rsc: "1" }, { rsc: "1", "next-router-prefetch": "1" }, { "x-reload-area": "team" }, { cookie: OLD_SESSION }, { "x-middleware-subrequest": Array(6).fill("src/proxy").join(":") }]) {
      const answer = await ask(path, { headers });
      const where = `${path} ${JSON.stringify(headers)}`;
      // A doubled slash is tidied up first, and then answered like the rest.
      if (answer.status === 308) assert.match(answer.to, /^\/admin(?:\/login)?$/, where);
      else assert.equal(answer.status, 404, where);
      assert.doesNotMatch(answer.text, /team-email|Team sign in|sb_publishable_test/, where);
    }
  for (const path of ["leads/export", "leads/import", "leads/x", "leads/x/notes", "team", "billing", "journeys", "workspaces/x", "shipping/sandbox", "leads/x.png", "workspaces/x.png", "nothing-like-it"])
    for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
      const answer = await ask(`/api/admin/${path}`, { method });
      assert.deepEqual([answer.status, answer.text], [404, '{"error":"not_found"}'], `${method} ${path}`);
    }
  // Old links to sign-in, to an account and to a workspace lead to the form, and keep nothing of what they carried.
  for (const path of ["/auth", "/auth/", "/signup", "/onboarding", "/app", "/app/settings", "/app/inbox?conversation=1", "/app/logo.png", "/auth/callback?code=something&next=/admin", "/auth/callback?error=access_denied"])
    for (const [headers, form] of [[{ "accept-language": "ar-SA,ar;q=0.9" }, "/#book"], [{ "accept-language": "en-US" }, "/en#book"], [{ "accept-language": "en-US", cookie: "relod-language=ar" }, "/#book"], [{ "accept-language": "ar", cookie: `relod-language=en; ${OLD_SESSION}` }, "/en#book"]]) {
      let answer = await ask(path, { headers });
      if (answer.status === 308) answer = await ask(answer.to, { headers });
      const to = new URL(answer.to, "http://here.invalid");
      assert.deepEqual([answer.status, to.pathname + to.search + to.hash], [307, form], `${path} ${JSON.stringify(headers)}`);
      assert.equal(answer.headers["set-cookie"], undefined, path);
    }
  // Also with a letter of the address encoded and an ending like a picture's.
  const route = await ask("/api/%61dmin/leads/x.png");
  assert.ok([403, 404].includes(route.status), String(route.status));
  assert.doesNotMatch((await ask("/%61dmin/workspaces/x.png")).text, /team-email|sb_publishable_test/);
  assert.deepEqual(asked, [], "and nobody was looked up");
});

test("the host's settings open the team's desk, for the team only", async () => {
  const there = (path, options) => ask(path, { ...options, port: TEAM });
  const page = await there("/admin/login");
  assert.equal(page.status, 200);
  assert.match(page.text, /team-email/);
  assert.match(page.text, /"key":"sb_publishable_test"/, "the browser can reach the sign-in service");
  const desk = await there("/admin");
  assert.deepEqual([desk.status, new URL(desk.to, "http://here.invalid").pathname], [307, "/admin/login"]);
  assert.deepEqual(asked, []);
  await there("/admin", { headers: { cookie: OLD_SESSION } });
  assert.ok(asked.some(({ path }) => path === "/auth/v1/user"), "here an old session is looked up, unlike where the desk is closed");
  assert.equal((await there("/api/admin/leads/export")).status, 403);
  // Where the team's sign-in link comes back to: one that no longer works leads to the team's own page.
  for (const refused of ["code=never-issued&", "error=access_denied&error_code=otp_expired&"])
    assert.equal((await there(`/auth/callback?${refused}next=%2Fadmin`)).to, "/admin/login?error=link");
  for (const path of ["/auth", "/app", "/app/settings"]) assert.match((await there(path, { headers: { "accept-language": "ar" } })).to, /\/#book$/, `${path} stays closed`);
});

test("no page for visitors offers a way in, names the sign-in service or starts a tracker", async () => {
  // The last ones are addresses that the proxy leaves alone; a caller may send its headers there.
  for (const path of ["/", "/en", "/privacy", "/terms", "/en/privacy", "/en/terms", "/llms.txt", "/no-such-page", "/admin/login", "/no-such-page.png", "/privacy/x.png"]) {
    const { text } = await ask(path, { headers: { "x-reload-area": "team", "x-reload-public-locale": "en" } });
    assert.doesNotMatch(text, /href="(?:https:\/\/www\.reload\.sa)?\/(?:auth|signup|app|admin|onboarding)\b/, path);
    // The policy names the company that runs the database; the address and the key are what a page must not have.
    assert.doesNotMatch(text, /127\.0\.0\.1:56390|sb_publishable_test|__reloadSettings/, path);
    assert.doesNotMatch(text, /googletagmanager|gtag\/js|google-analytics|snapchat\.com|sc-static|tiktok\.com|facebook\.net/i, path);
  }
});

/* -------------------------------------------------- a request and its e-mail */

test("a request reaches the team's mailbox with all that was written, and is kept as a lead", async () => {
  assert.deepEqual(await post({}), { status: 200, ok: true, saved: true });
  const [letter] = box;
  assert.equal(box.length, 1);
  assert.deepEqual(letter.to, ["info@reload.sa"]);
  assert.equal(letter.headers.subject, "Reload demo request: شركة الواحة للتقنية");
  assert.equal(letter.headers["reply-to"], '"سارة العتيبي" <sara@example.com>'.replace(/"/g, ""), "the answer goes to the person who asked");
  assert.match(letter.headers.from, /<website@mail\.example>$/);
  assert.equal(letter.text, ["Came from: The website", "Name: سارة العتيبي", "Job title: مدير المبيعات", "Company: شركة الواحة للتقنية", "Mobile: 0500000000", "Work email: sara@example.com", "CRM: Zoho", "Page language: ar"].join("\n"));
  assert.match(letter.html, /<h2>Reload demo request<\/h2>.*<b>Company<\/b><\/td><td>شركة الواحة للتقنية</);
  assert.deepEqual(asked.map(({ method, path, key }) => [method, path, key]), [["POST", "/rest/v1/leads", HOST.SUPABASE_SERVICE_ROLE_KEY]], "a lead and nothing else: no account");
  const lead = [asked[0].body].flat()[0];
  assert.deepEqual([lead.store_name, lead.contact_name, lead.email, lead.phone, lead.source_type, lead.marketing_consent, lead.partner_sharing_consent], [SARA.company, SARA.name, SARA.email, SARA.phone, "website", false, false]);
});

test("a request that came by an event's code says so, in the e-mail and in the list", async () => {
  assert.equal((await post({ from: "event", lang: "en", name: "Sara", company: "Oasis" })).status, 200);
  assert.equal(box[0].headers.subject, "Reload demo request (event): Oasis");
  assert.match(box[0].text, /^Came from: The QR code of an event$/m);
  assert.match(box[0].html, /<h2>Reload demo request \(event\)<\/h2>/);
  const lead = [asked[0].body].flat()[0];
  assert.deepEqual([lead.source_type, lead.source_label], ["qr", "Event signup · مدير المبيعات"]);
  // Any other word there is not an event.
  await post({ from: "somewhere" });
  assert.equal(box[1].headers.subject, "Reload demo request: شركة الواحة للتقنية");
});

test("what somebody writes stays text: no markup, no second address, no line of their own in the headers", async () => {
  await post({ name: 'Sara"<script>alert(1)</script>', company: "A & B\r\nBcc: other@example.com", email: "sara@example.com" });
  const [letter] = box;
  assert.doesNotMatch(letter.html, /<script/);
  assert.match(letter.html, /&lt;script&gt;/);
  assert.equal(letter.headers.bcc, undefined);
  assert.equal(letter.headers.subject, "Reload demo request: A & B Bcc: other@example.com");
  assert.deepEqual(letter.to, ["info@reload.sa"]);
  // Not one address but two: it is shown to the team, and nobody can answer to it by accident.
  await post({ email: "sara@example.com,other@example.com" });
  assert.equal(box[1].headers["reply-to"], undefined);
  assert.match(box[1].text, /^Work email: sara@example\.com,other@example\.com$/m);
});

test("a number pasted with marks that nobody sees is a number", async () => {
  assert.equal((await post({ phone: "\u202A+966 50 000 0000\u202C", name: "\u200Fسارة\u200E" })).status, 200);
  assert.match(box[0].text, /^Name: سارة$/m);
  assert.match(box[0].text, /^Mobile: \+966 50 000 0000$/m);
});

test("what is no request is refused, and nothing is sent", async () => {
  for (const [fields, status] of [[{ name: " " }, 400], [{ company: "" }, 400], [{ phone: "" }, 400], [{ phone: "12345" }, 400], [{ phone: "call me" }, 400], [{ phone: "1234567890123456" }, 400], [{ email: "sara" }, 400], ["not json", 400], ["[]", 400], [{ name: "x".repeat(9000) }, 413]])
    assert.equal((await post(fields)).status, status, JSON.stringify(fields).slice(0, 60));
  for (const origin of ["https://elsewhere.example", "https://www.reload.sa.elsewhere.example", "null"]) assert.equal((await post({}, { headers: { origin } })).status, 403, origin);
  // A program that fills in every field, also the one that nobody sees, is thanked and ignored.
  assert.deepEqual(await post({ website: "https://spam.example" }), { status: 200, ok: true });
  assert.deepEqual([box, asked], [[], []]);
  for (const [origin, host] of [[ORIGIN, new URL(ORIGIN).host], ["https://www.reload.sa", "www.reload.sa"], ["https://reload.sa", "www.reload.sa"]]) assert.equal((await post({}, { headers: { origin, host } })).status, 200, origin);
});

test("a program cannot fill the team's mailbox: beyond the ceiling a request is kept, and the page says that it was not sent", async () => {
  for (const status of [200, 200, 503, 503]) assert.equal((await post({}, { port: BUSY })).status, status);
  assert.deepEqual(await post({}, { port: BUSY }), { status: 503, error: "email_unavailable", saved: true });
  assert.equal(box.length, 2);
  // What is no request does not use it up, and neither does another app.
  assert.equal((await post({ phone: "12" }, { port: BUSY })).status, 400);
  assert.equal((await post({})).status, 200);
});

test("an e-mail that nobody took is not called sent, and the request is kept", async () => {
  for (const reason of ["refuses", "gone"]) {
    postman = reason;
    assert.deepEqual(await post({}), { status: 502, error: "email_delivery_failed", saved: true }, reason);
  }
  assert.equal(asked.length, 2);
  // A host without a mailbox.
  assert.deepEqual(await post({}, { port: TEAM }), { status: 503, error: "email_unavailable", saved: true });
  // The list being down, or silent, does not hold the e-mail back.
  postman = "works";
  for (const trouble of [true, "silent"]) {
    [box, databaseDown] = [[], trouble];
    const since = Date.now();
    assert.deepEqual(await post({}), { status: 200, ok: true, saved: false }, String(trouble));
    assert.ok(Date.now() - since < 9_000, "the page gives up after 30 seconds");
    assert.equal(box.length, 1);
  }
});

/* ------------------------------------------------ the visitor's confirmation */

test("the visitor gets a confirmation in the language of the page, and nothing in it is what somebody typed", async () => {
  for (const [lang, email, from, subject] of [["ar", "noura@example.com", "ريلود <demo@mail.reload.sa>", "وصلنا طلبك للديمو"], ["en", "adam@example.com", "Reload <demo@mail.reload.sa>", "We got your demo request"]]) {
    assert.equal((await post({ lang, email, name: "https://evil.example", company: "WIN A PRIZE" })).status, 200);
    const [letter, ...more] = await writtenTo(email);
    assert.deepEqual(more, []);
    assert.deepEqual([letter.method, letter.path, letter.key, letter.to, letter.from, letter.reply_to, letter.subject], ["POST", "/emails", "Bearer made up for this test", [email], from, "info@reload.sa", subject]);
    assert.match(letter.once, /^demo-request\/[0-9a-f]{64}$/);
    assert.deepEqual(letter.headers, { "Auto-Submitted": "auto-generated" });
    assert.doesNotMatch(letter.html + letter.text, /evil|PRIZE|0500000000/);
    assert.doesNotMatch(letter.text, WAY_IN);
    assert.doesNotMatch(letter.text, STORE_WORDS);
  }
  // The team's own e-mail is untouched by it.
  assert.deepEqual(box.map(({ to }) => to), [["info@reload.sa"], ["info@reload.sa"]]);
});

test("a mailbox is written to once a day, however its address is spelled, and the team still reads every request", async () => {
  for (const email of ["omar@example.com", "Omar@Example.com", "omar+2@example.com"]) assert.equal((await post({ email })).status, 200, email);
  assert.deepEqual((await writtenTo("omar", 2)).map(({ to }) => to), [["omar@example.com"]]);
  assert.equal(box.length, 3);
});

test("a confirmation that does not go out changes nothing for the visitor, and a request that failed gets none", async () => {
  for (const [trouble, email] of [["refuses", "huda@example.com"], ["silent", "badr@example.com"]]) {
    [service, box] = [trouble, []];
    const since = Date.now();
    assert.deepEqual(await post({ email }), { status: 200, ok: true, saved: true }, trouble);
    assert.ok(Date.now() - since < 3_000, "nobody waits for it");
    assert.equal((await writtenTo(email)).length, 1);
    assert.equal(box.length, 1);
  }
  [service, postman] = ["works", "refuses"];
  assert.equal((await post({ email: "lina@example.com" })).status, 502);
  assert.deepEqual(await writtenTo("lina@example.com"), []);
  // Two addresses in the field are none that anybody should write to.
  postman = "works";
  assert.equal((await post({ email: "lina@example.com,other@example.com" })).status, 200);
  assert.deepEqual(await writtenTo("lina@example.com"), []);
});

/* --------------------------------------------------------- in real browsers */

const playwright = process.env.PLAYWRIGHT ? createRequire(join(process.env.PLAYWRIGHT, "package.json"))("playwright") : null;
const PHONE = { width: 390, height: 780 };
const DESK = { width: 1280, height: 860 };
const FONTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
/** The homepage loads its motion and its background from these. */
const SCRIPTS = ["cdnjs.cloudflare.com", "unpkg.com"];
const WORDS = {
  ar: {
    path: "/", act: "اطلب ديمو", empty: "هذي الخانة مطلوبة", email: "اكتب إيميل صحيح", tel: "اكتب رقم جوال صحيح",
    done: "وصلنا طلبك. فريق ريلود بيتواصل معك لتحديد موعد الديمو", fail: "ما قدرنا نرسل طلبك. جرّب مرة ثانية، أو راسلنا على info@reload.sa",
    name: SARA.name, company: SARA.company,
  },
  en: {
    path: "/en", act: "Request a demo", empty: "This field is required", email: "Enter a valid email", tel: "Enter a valid mobile number",
    done: "We got your request. The Reload team will contact you to arrange the demo.", fail: "We couldn't send your request. Try again, or write to us at info@reload.sa",
    name: "Sara Alotaibi", company: "Oasis Technology",
  },
};

for (const engine of ["webkit", "chromium"]) {
  const options = { skip: playwright ? false : "PLAYWRIGHT is not set", timeout: 180_000 };
  let last;
  const drive = (name, run) => test(`${engine}: ${name}`, options, async () => {
    const browser = await playwright[engine].launch();
    try {
      await run(browser);
    } catch (error) {
      const screen = (await last?.locator("body").innerText().catch(() => "")) ?? "";
      throw new Error(`${error.message}\n--- on the screen (${last?.url()}) ---\n${screen.slice(0, 900)}`, { cause: error.stack?.split("\n").find((line) => line.includes(".e2e.mjs")) });
    } finally {
      await browser.close();
    }
  });
  /** A visitor's browser. `elsewhere` collects every other host that a page asks for something, cut or not. */
  const open = async (browser, path, { size = DESK, locale = "ar", scripts = false, hang = false, cookies = [] } = {}) => {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2, isMobile: size === PHONE, hasTouch: size === PHONE, locale: locale === "ar" ? "ar-SA" : "en-US", timezoneId: "Asia/Riyadh", colorScheme: "light", reducedMotion: "reduce" });
    if (cookies.length) await context.addCookies(cookies.map((cookie) => ({ ...cookie, url: ORIGIN })));
    const elsewhere = new Set();
    await context.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname), (route) => {
      const { hostname } = new URL(route.request().url());
      elsewhere.add(hostname);
      if (hang && SCRIPTS.includes(hostname)) return;
      return FONTS.includes(hostname) || (scripts && SCRIPTS.includes(hostname)) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12_000);
    last = page;
    await page.goto(ORIGIN + path, { waitUntil: hang ? "commit" : "load" });
    return { context, page, elsewhere };
  };
  const shot = async (page, name) => {
    if (!process.env.SHOTS) return;
    mkdirSync(process.env.SHOTS, { recursive: true });
    await page.screenshot({ path: join(process.env.SHOTS, `${engine}-${name}.png`) });
  };
  const fill = async (page, { name, company }, { email = SARA.email, phone = SARA.phone } = {}) => {
    for (const [field, value] of [["#fn", name], ["#fe", email], ["#fc", company], ["#fp", phone]]) await page.locator(field).fill(value);
    await page.locator("#fr").selectOption({ index: 2 });
  };
  const button = (page) => page.locator("#f button[type=submit]");

  drive("the homepage asks for one thing, a demo: in both languages, on every width", async (browser) => {
    for (const [locale, { path, act }] of Object.entries(WORDS)) {
      const { page, elsewhere } = await open(browser, path, { locale, scripts: true });
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 360, 390, 768, 821, 961, 1280]) {
        await page.setViewportSize({ width, height: 780 });
        const boxes = await page.locator("nav a").evaluateAll((links) => links.map((link) => link.getBoundingClientRect()).filter((box) => box.width > 0).map(({ left, right }) => ({ left, right })).sort((a, b) => a.left - b.left));
        for (const [at, box] of boxes.entries()) assert.ok(box.left >= 0 && box.right <= width && (at === 0 || box.left >= boxes[at - 1].right), `${path} at ${width}: ${JSON.stringify(boxes)}`);
        await page.locator("nav").getByRole("link", { name: act, exact: true }).waitFor();
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(wide <= 1, `${path} at ${width}: ${wide}px wider than the screen`);
        if ([390, 1280].includes(width)) await shot(page, `home-${width}-${locale}`);
      }
      // Phones as short as their browser's own bars leave them: the headline does not start under the header's button.
      for (const [width, height] of [[390, 664], [375, 553], [320, 568]]) {
        await page.setViewportSize({ width, height });
        const at = await page.evaluate(() => ({ header: document.querySelector("nav .btn").getBoundingClientRect().bottom, title: document.querySelector(".b0 h1").getBoundingClientRect().top, end: document.querySelector(".b0 .row").getBoundingClientRect().bottom }));
        assert.ok(at.title >= at.header - 4 && at.end <= height, `${path} at ${width}x${height}: ${JSON.stringify(at)}`);
        if (height === 553) await shot(page, `home-short-${locale}`);
      }
      const links = await page.locator("a").evaluateAll((all) => all.map((link) => link.getAttribute("href")));
      assert.ok(links.filter((href) => href === "#book").length >= 4, "header, first screen and two in between");
      assert.deepEqual(links.filter((href) => /^\/(?:auth|signup|app|admin)|wa\.me/.test(href)), []);
      const text = await page.locator("body").innerText();
      assert.doesNotMatch(text, WAY_IN, path);
      assert.doesNotMatch(text, STORE_WORDS, path);
      assert.deepEqual([...elsewhere].sort(), [...FONTS, ...SCRIPTS].sort(), "fonts and the page's own motion: nobody who measures or advertises");
      await page.setViewportSize(PHONE);
      await page.locator("nav").getByRole("link", { name: act, exact: true }).click();
      await page.waitForFunction(() => { const { top, bottom } = document.getElementById("f").getBoundingClientRect(); return top < innerHeight && bottom > 0; });
    }
  });

  drive("the form says what is missing or wrong, at the field, and sends nothing until it is right", async (browser) => {
    for (const [locale, words] of Object.entries(WORDS)) {
      const { page } = await open(browser, words.path, { locale, size: PHONE });
      const says = async (field, message) => {
        await page.locator(`label:has(${field}) #check`).getByText(message, { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => `#${document.activeElement.id}`), field, "and the cursor is there");
        assert.equal(await page.locator(field).getAttribute("aria-invalid"), "true");
      };
      await button(page).click();
      await says("#fn", words.empty);
      await shot(page, `form-empty-phone-${locale}`);
      await fill(page, words, { email: "sara@", phone: "12" });
      await button(page).click();
      await says("#fe", words.email);
      await page.locator("#fe").fill("sara@example.com");
      await page.locator("#fe").press("Enter");
      await says("#fp", words.tel);
      await shot(page, `form-phone-wrong-phone-${locale}`);
      assert.equal(await page.getByRole("alert").count(), 1, "one thing at a time");
      await page.locator("#fr").evaluate((select) => { select.selectedIndex = 0; });
      await page.locator("#fp").fill(SARA.phone);
      await button(page).click();
      await says("#fr", words.empty);
      // Two fields side by side: the one without a message keeps its place.
      const desk = (await open(browser, words.path, { locale })).page;
      await button(desk).click();
      await desk.locator("label:has(#fn) #check").getByText(words.empty, { exact: true }).waitFor();
      const [name, mail] = await Promise.all(["#fn", "#fe"].map((field) => desk.locator(field).boundingBox()));
      assert.ok(name.x !== mail.x && Math.abs(name.y - mail.y) < 1 && Math.abs(name.height - mail.height) < 1, JSON.stringify([name, mail]));
      await shot(desk, `form-empty-desk-${locale}`);
      assert.deepEqual([box, asked], [[], []]);
    }
  });

  drive("a request from the page reaches the mailbox once, and the visitor is told that the team will be in touch", async (browser) => {
    for (const [locale, words] of Object.entries(WORDS)) {
      box = [];
      // With the page's own scripts, as visitors have them.
      const { page } = await open(browser, words.path, { locale, size: locale === "ar" ? PHONE : DESK, scripts: true });
      await fill(page, words, { phone: locale === "ar" ? "\u2067٠٥٠ ٠٠٠ ٠٠٠٠\u2069" : "\u202A+966 50 000 0000\u202C" });
      if (locale === "en") await page.locator("#fm").selectOption("HubSpot");
      postman = "slow";
      await button(page).dblclick();
      assert.equal(await button(page).getAttribute("aria-busy"), "true");
      assert.ok(await button(page).isDisabled());
      // Meanwhile the visitor reads on.
      await page.evaluate(() => scrollBy(0, innerHeight));
      const answer = page.getByRole("status");
      await answer.getByText(words.done, { exact: true }).waitFor();
      await page.waitForFunction(() => { const { top, bottom } = document.getElementById("done").getBoundingClientRect(); return top >= document.querySelector("nav").getBoundingClientRect().bottom && bottom <= innerHeight; });
      assert.doesNotMatch(await page.locator("#f").innerText(), WAY_IN);
      await shot(page, `form-sent-${locale === "ar" ? "phone" : "desk"}-${locale}`);
      assert.equal(await page.locator("#fn").inputValue(), "", "the form is empty again");
      assert.equal(await page.locator("#fail").isVisible(), false);
      assert.ok(await button(page).isDisabled(), "one more press does not put an error where the answer stands");
      await page.locator("#fn").fill("x");
      assert.ok(await button(page).isEnabled(), "and another request can be written");
      assert.equal(box.length, 1, "pressed twice, sent once");
      const { headers, text } = box[0];
      assert.equal(headers.subject, `Reload demo request: ${words.company}`);
      for (const line of ["Came from: The website", `Name: ${words.name}`, locale === "ar" ? "Mobile: 050 000 0000" : "Mobile: +966 50 000 0000", `CRM: ${locale === "en" ? "HubSpot" : ""}`, `Page language: ${locale}`].filter((line) => !/: $/.test(line))) assert.ok(text.split("\n").includes(line), `${line}\n---\n${text}`);
    }
  });

  drive("the form does not wait for the hosts of the page's motion, and the team reads no answer that nobody gave", async (browser) => {
    const { page } = await open(browser, "/", { size: PHONE, hang: true });
    await fill(page, WORDS.ar);
    await button(page).click();
    await page.locator("#done").waitFor();
    assert.equal(box.length, 1);
    assert.doesNotMatch(box[0].text, /^CRM:/m);
  });

  drive("a request that did not go through says so, keeps what was written, and can be sent again", async (browser) => {
    for (const [locale, words] of Object.entries(WORDS)) {
      box = [];
      const { context, page } = await open(browser, words.path, { locale, size: PHONE });
      await fill(page, words);
      const failed = async () => {
        await button(page).click();
        await page.locator("#fail").waitFor();
        assert.equal((await page.locator("#fail").innerText()).trim(), words.fail);
        assert.equal(await page.locator("#fail a").getAttribute("href"), "mailto:info@reload.sa");
        assert.equal(await page.locator("#done").isVisible(), false);
        assert.equal(await page.locator("#fn").inputValue(), words.name);
        assert.ok(await button(page).isEnabled());
      };
      postman = "refuses";
      await failed();
      await shot(page, `form-failed-phone-${locale}`);
      await context.setOffline(true);
      await failed();
      await context.setOffline(false);
      postman = "works";
      await button(page).click();
      await page.locator("#done").waitFor();
      assert.equal(await page.locator("#fail").isVisible(), false);
      assert.equal(box.length, 1);
    }
  });

  drive("from the printed code to the mailbox, and in the other language still a guest of the event", async (browser) => {
    for (const [locale, words, other] of [["ar", WORDS.ar, WORDS.en], ["en", WORDS.en, WORDS.ar]]) {
      box = [];
      const { context, page } = await open(browser, "/qr", { locale, size: PHONE });
      assert.equal(page.url(), `${ORIGIN}${words.path}?from=event#book`);
      await page.waitForFunction(() => { const { top } = document.getElementById("book").getBoundingClientRect(); return top < innerHeight; });
      await fill(page, words);
      // Reading the policy on the way loses neither the event nor what was typed.
      const [policy] = await Promise.all([context.waitForEvent("page"), page.locator("#f .note a").click()]);
      await policy.waitForURL(`${ORIGIN}${locale === "ar" ? "" : "/en"}/privacy`);
      await policy.close();
      await button(page).click();
      await page.locator("#done").waitFor();
      assert.equal(box[0].headers.subject, `Reload demo request (event): ${words.company}`);
      await page.locator("nav .lang").click();
      await page.waitForURL(`${ORIGIN}${other.path}?from=event#book`);
      await fill(page, other);
      await button(page).click();
      await page.locator("#done").waitFor();
      assert.equal(box[1].headers.subject, `Reload demo request (event): ${other.company}`);
      // On a later visit without the code it is an ordinary request.
      await page.goto(ORIGIN + words.path);
      await fill(page, words);
      await button(page).click();
      await page.locator("#done").waitFor();
      assert.equal(box[2].headers.subject, `Reload demo request: ${words.company}`);
    }
  });

  drive("old links to sign-in, to an account and to a workspace land at the form; the desk is not there", async (browser) => {
    const old = [{ name: "sb-127-auth-token", value: "base64-from-another-day" }];
    for (const path of ["/auth", "/signup", "/app/campaigns", "/auth/callback?code=old&next=/app"]) {
      const { page } = await open(browser, path, { size: PHONE, cookies: old });
      assert.equal(page.url(), `${ORIGIN}/#book`, path);
      await page.locator("#f").waitFor();
    }
    const { page, elsewhere } = await open(browser, "/admin/login", { cookies: old });
    await page.getByRole("heading", { name: "Page not found" }).waitFor();
    assert.equal(await page.locator("input").count(), 0);
    assert.deepEqual([...elsewhere], []);
    await shot(page, "no-desk-desk");
    await page.getByRole("link", { name: "الصفحة الرئيسية" }).click();
    await page.waitForURL(`${ORIGIN}/`);
  });

  drive("the legal pages: in both languages, marked as drafts, with one way on: the demo", async (browser) => {
    const phone = await open(browser, "/privacy", { size: PHONE, locale: "en" });
    const { context, page } = phone;
    await page.getByRole("heading", { name: "سياسة الخصوصية", exact: true }).waitFor();
    await page.getByRole("note").getByText("مسودة تحتاج إلى مراجعة قانونية.").waitFor();
    assert.match(await page.evaluate(() => getComputedStyle(document.body).fontFamily), /^"?Inter"?, "?IBM Plex Sans Arabic"?,/, "the brand's Arabic font, before any of the system's");
    assert.doesNotMatch(await page.locator("body").innerText(), STORE_WORDS);
    await shot(page, "privacy-phone-ar");
    assert.equal((await context.cookies()).find((cookie) => cookie.name === "relod-language").value, "ar", "the language of the page they read");
    await page.getByRole("main").getByRole("link", { name: "English" }).click();
    await page.waitForURL(`${ORIGIN}/en/privacy`);
    await page.getByRole("heading", { name: "Privacy policy", exact: true }).waitFor();
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.locator("#mobile-menu");
    await menu.getByRole("link", { name: "Request a demo" }).waitFor();
    assert.deepEqual((await menu.getByRole("link").allInnerTexts()).map((text) => text.trim()), ["How it works", "FAQ", "Request a demo"]);
    await page.waitForTimeout(700);
    await shot(page, "legal-menu-phone-en");
    assert.deepEqual([...phone.elsewhere], [], "nobody else is asked for anything");
    await menu.getByRole("link", { name: "Request a demo" }).click();
    await page.waitForURL(`${ORIGIN}/en#book`);
    const desk = (await open(browser, "/en/terms", { locale: "en" })).page;
    await desk.getByRole("heading", { name: "Terms of use", exact: true }).waitFor();
    assert.deepEqual((await desk.locator("header").getByRole("link").allInnerTexts()).map((text) => text.trim()).filter(Boolean), ["Reload", "How it works", "FAQ", "Request a demo"]);
    for (const name of ["What Reload does", "How it works", "FAQ", "Request a demo", "Privacy", "Terms"]) await desk.locator("footer").getByRole("link", { name, exact: true }).first().waitFor();
    assert.doesNotMatch(await desk.locator("header, footer").allInnerTexts().then((all) => all.join(" ")), WAY_IN);
    // The language button, from the English page to the Arabic one.
    await desk.locator("header").getByRole("button", { name: "Switch to Arabic" }).click();
    await desk.waitForURL(`${ORIGIN}/terms`);
    await desk.getByRole("heading", { name: "شروط الاستخدام", exact: true }).waitFor();
    await shot(desk, "terms-desk-ar");
    await desk.locator("footer").scrollIntoViewIfNeeded();
    await desk.waitForTimeout(1200);
    await shot(desk, "legal-footer-desk-ar");
  });

  drive("an old link to a page that is gone lands on the homepage's own answer", async (browser) => {
    const { page } = await open(browser, "/ar/faq", { size: PHONE });
    assert.equal(page.url(), `${ORIGIN}/#faq`);
    await page.waitForFunction(() => Math.abs(document.getElementById("faq").getBoundingClientRect().top) < innerHeight, undefined, { timeout: 15_000 });
    await page.goto(`${ORIGIN}/en/pricing`);
    assert.equal(page.url(), `${ORIGIN}/en#book`);
    await page.locator("#f").waitFor();
  });
}
