// The email to a visitor who asked for a demo: whom it may go to, how often, and what it says.
//   node --experimental-strip-types --test tests/demo-confirmation.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { confirmationEmail, confirmDemoRequest, markOf, mayConfirm } from "../src/lib/demo-confirmation.ts";

const HOUR = 3_600_000;

test("spellings that lead to one mailbox count as one", () => {
  const same = markOf("visitor.exampleaddress@gmail.com");
  for (const spelling of ["Visitor.ExampleAddress@Gmail.com", "visitorexampleaddress@gmail.com", "v.isitor.exampleaddress+demo@gmail.com", "visitorexampleaddress@googlemail.com"]) assert.equal(markOf(spelling), same, spelling);
  assert.equal(markOf("sara+1@example.com"), markOf("sara@example.com"));
  assert.notEqual(markOf("sa.ra@example.com"), markOf("sara@example.com"), "only Gmail ignores the dots");
  assert.notEqual(markOf("sara@example.com"), markOf("sara@example.org"));
  assert.match(same, /^[0-9a-f]{64}$/, "a fingerprint, not the address");
});

test("one email per mailbox in 24 hours, and a ceiling for all of them together", () => {
  process.env.DEMO_CONFIRMATIONS_PER_DAY = "2";
  const [first, second, third] = ["first@example.com", "second@example.com", "third@example.com"].map(markOf);
  // Long ago: what is counted here is over by the time of the tests below.
  const start = Date.now() - 1000 * HOUR;
  assert.equal(mayConfirm(first, start), true);
  assert.equal(mayConfirm(first, start + HOUR), false, "the same mailbox again");
  assert.equal(mayConfirm(second, start + HOUR), true);
  assert.equal(mayConfirm(third, start + 2 * HOUR), false, "over the ceiling");
  assert.equal(mayConfirm(third, start + 24 * HOUR), true, "a day after the first one there is room again");
  assert.equal(mayConfirm(first, start + 24 * HOUR), false, "and then no more");

  process.env.DEMO_CONFIRMATIONS_PER_DAY = "0";
  assert.equal(mayConfirm(first, start + 100 * HOUR), false, "0 switches it off");
  for (const [turn, nonsense] of ["", "many", "-1"].entries()) {
    process.env.DEMO_CONFIRMATIONS_PER_DAY = nonsense;
    const day = start + (200 + turn * 100) * HOUR;
    for (let one = 0; one < 20; one += 1) assert.equal(mayConfirm(`${nonsense}${one}`, day), true);
    assert.equal(mayConfirm(`${nonsense}20`, day), false, `20 a day unless the host says otherwise ("${nonsense}")`);
  }
  delete process.env.DEMO_CONFIRMATIONS_PER_DAY;
});

test("both languages say the same things, and lead nowhere but to the site", () => {
  for (const lang of ["ar", "en"] as const) {
    const { subject, text, html } = confirmationEmail(lang);
    for (const paragraph of text.split("\n\n").slice(0, -1)) assert.ok(html.includes(paragraph), paragraph);
    assert.ok(html.includes(`<title>${subject}</title>`));
    assert.ok(html.includes(`<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`));
    const links = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(([, link]) => link);
    assert.deepEqual(links, ["https://www.reload.sa/brand/reload-icon-192.png", ...(lang === "ar" ? ["https://www.reload.sa/", "https://www.reload.sa/privacy"] : ["https://www.reload.sa/en", "https://www.reload.sa/en/privacy"])]);
    assert.doesNotMatch(text, /حساب|تسجيل|متجر|مجان|account|sign|password|free|store/i, "no account, no way in, no trial");
  }
  assert.equal(confirmationEmail("ar").text.split("\n\n").length, confirmationEmail("en").text.split("\n\n").length);
});

test("nothing is sent without a key, a failure ends in the log, and the log has no address", async () => {
  const [fetched, logged] = [globalThis.fetch, console.error];
  const calls: string[] = [];
  const log: string[] = [];
  let answer = () => Promise.reject<Response>(new Error("the line is dead"));
  globalThis.fetch = (address) => {
    calls.push(String(address));
    return answer();
  };
  console.error = (...words: unknown[]) => void log.push(words.join(" "));
  try {
    delete process.env.RESEND_API_KEY;
    await confirmDemoRequest("nobody@example.com", "ar", "info@reload.sa");
    assert.deepEqual([calls, log], [[], []]);

    process.env.RESEND_API_KEY = "made up for this test";
    await confirmDemoRequest("dead-line@example.com", "ar", "info@reload.sa");
    answer = () => Promise.resolve(Response.json({ name: "daily_quota_exceeded", message: "for refused@example.com" }, { status: 429 }));
    await confirmDemoRequest("refused@example.com", "en", "info@reload.sa");
    // Resend knows this mailbox from before a restart: not a failure.
    answer = () => Promise.resolve(Response.json({ name: "invalid_idempotent_request" }, { status: 409 }));
    await confirmDemoRequest("yesterday@example.com", "en", "info@reload.sa");
    assert.deepEqual(calls, Array(3).fill("https://api.resend.com/emails"));
    assert.deepEqual(log.map((line) => line.replace(/^.*not sent: /, "")), ["the line is dead", "Resend answered 429 daily_quota_exceeded"]);
    // A key that was pasted with a line break in it: refused before anything is sent, in words that repeat it.
    globalThis.fetch = fetched;
    process.env.RESEND_API_KEY = "made up\nfor this test";
    await confirmDemoRequest("broken-key@example.com", "ar", "info@reload.sa");
    assert.match(log[2], /not sent: .*\[key\]/);
    assert.doesNotMatch(log.join(), /@example|made up/);
  } finally {
    [globalThis.fetch, console.error] = [fetched, logged];
    delete process.env.RESEND_API_KEY;
  }
});
