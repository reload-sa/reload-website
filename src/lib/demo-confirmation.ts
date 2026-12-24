import { createHash } from "node:crypto";
import type { Locale } from "@/lib/locale-server";

/*
 * Tells the visitor by email that a demo request arrived.
 *
 * It goes out through Resend, from mail.reload.sa, and not through the mailbox
 * where the team reads the requests, so that mail to visitors can never hold
 * those up. Without RESEND_API_KEY nothing is sent, and the form works as before.
 *
 * Whoever fills in the form need not own the address in it. So the words are
 * always ours and never what was typed, they advertise nothing, an address gets
 * one such email in 24 hours, and all of them together have a ceiling. The
 * request itself is never refused for that.
 */

const SITE = "https://www.reload.sa";
const FROM = "demo@mail.reload.sa";
const DAY = 24 * 60 * 60 * 1000;

const WORDS = {
  ar: {
    name: "ريلود",
    subject: "وصلنا طلبك للديمو",
    title: "وصلنا طلبك",
    lines: [
      "فريق ريلود بيتواصل معك على جوالك أو إيميلك لتحديد موعد الديمو.",
      "إذا عندك سؤال قبلها، رد على هذا الإيميل.",
    ],
    why: "وصلك هذا الإيميل لأن عنوان إيميلك انكتب في نموذج «اطلب ديمو» في www.reload.sa. إذا مو أنت، تجاهله.",
    privacy: "سياسة الخصوصية",
  },
  en: {
    name: "Reload",
    subject: "We got your demo request",
    title: "We got your request",
    lines: [
      "The Reload team will contact you by phone or email to arrange the demo.",
      "Have a question before then? Reply to this email.",
    ],
    why: "You are getting this email because your email address was entered in the “Request a demo” form on www.reload.sa. If that was not you, ignore it.",
    privacy: "Privacy policy",
  },
} as const;

/** The email in the language of the page. Mail programs keep only tables and inline styles, and may leave the picture out. */
export function confirmationEmail(lang: Locale) {
  const words = WORDS[lang];
  const home = SITE + (lang === "en" ? "/en" : "/");
  const privacy = `${SITE}${lang === "en" ? "/en" : ""}/privacy`;
  const side = lang === "ar" ? 'dir="rtl" align="right"' : 'dir="ltr" align="left"';
  const font = `font-family:${lang === "ar" ? "'IBM Plex Sans Arabic','Segoe UI',Tahoma," : "'IBM Plex Sans','Segoe UI',"}Arial,sans-serif`;
  const table = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
  const small = `margin:0 0 10px;font-size:13px;line-height:1.7;color:#6b6e7a;${font}`;
  return {
    subject: words.subject,
    text: [words.title, ...words.lines, words.why, home].join("\n\n"),
    html: `<!doctype html>
<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${words.subject}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f6;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${words.lines.join(" ")}</div>
<table ${table} style="background:#f4f4f6;"><tr><td align="center" style="padding:32px 16px;">
<table ${table} style="max-width:520px;">
<tr><td ${side} style="padding:0 4px 18px;">
<img src="${SITE}/brand/reload-icon-192.png" width="40" height="40" alt="" style="display:inline-block;vertical-align:middle;border:0;">
<span style="display:inline-block;vertical-align:middle;padding:0 8px;font-size:20px;font-weight:700;color:#0f0f12;${font}">${words.name}</span>
</td></tr>
<tr><td ${side} style="background:#ffffff;border:1px solid #e6e6ea;border-radius:20px;padding:32px 28px 20px;">
<h1 style="margin:0 0 14px;font-size:24px;line-height:1.4;font-weight:700;color:#0f0f12;${font}">${words.title}</h1>
${words.lines.map((line) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.8;color:#3a3b42;${font}">${line}</p>`).join("\n")}
</td></tr>
<tr><td ${side} style="padding:20px 4px 0;">
<p style="${small}">${words.why}</p>
<p style="${small}"><a href="${home}" style="color:#2c3a92;">www.reload.sa</a> &nbsp;·&nbsp; <a href="${privacy}" style="color:#2c3a92;">${words.privacy}</a></p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`,
  };
}

/** A fingerprint of an address. Spellings of one mailbox count as one: capitals, "+something", Gmail's dots. */
export function markOf(address: string) {
  const at = address.lastIndexOf("@");
  const domain = address.slice(at + 1).toLowerCase();
  const name = address.slice(0, at).toLowerCase().split("+")[0];
  const gmail = /^(?:gmail|googlemail)\.com$/.test(domain);
  return createHash("sha256").update(gmail ? `${name.replace(/\./g, "")}@gmail.com` : `${name}@${domain}`).digest("hex");
}

/** How many go out in 24 hours, counted from the app's last start; 0 for none. */
function ceiling() {
  const set = process.env.DEMO_CONFIRMATIONS_PER_DAY?.trim();
  return set && Number(set) >= 0 ? Number(set) : 20;
}

/** When we last tried to write to a mailbox, also when that failed. In memory: the site runs as one process. After a restart Resend still knows the key below for a day. */
const written = new Map<string, number>();

/** Says whether this mailbox may be written to now, and counts it. */
export function mayConfirm(mark: string, now = Date.now()) {
  for (const [old, at] of written) if (now - at >= DAY) written.delete(old);
  if (written.has(mark) || written.size >= ceiling()) return false;
  written.set(mark, now);
  return true;
}

/** Never throws: the request has arrived already, whatever becomes of this. */
export async function confirmDemoRequest(address: string, lang: Locale, replyTo: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return;
  const mark = markOf(address);
  if (!mayConfirm(mark)) return;
  try {
    const answer = await fetch(`${process.env.RESEND_BASE_URL?.trim() || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `demo-request/${mark}` },
      body: JSON.stringify({
        from: `${WORDS[lang].name} <${FROM}>`,
        to: [address],
        // "Reply" writes to the team.
        reply_to: replyTo,
        ...confirmationEmail(lang),
        // So that nobody's "out of office" answers it (RFC 3834).
        headers: { "Auto-Submitted": "auto-generated" },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    // 409: this mailbox had one in the last 24 hours, before this process started.
    if (answer.ok || answer.status === 409) return;
    const reason = (await answer.json().catch(() => null)) as { name?: unknown } | null;
    throw new Error(`Resend answered ${answer.status} ${typeof reason?.name === "string" ? reason.name : ""}`.trim());
  } catch (error) {
    // Without the address, which has no place in a log, and without the key: Node repeats a header that it cannot send.
    console.error("[/api/demo-request] The visitor's confirmation was not sent:", (error instanceof Error ? error.message : "unknown error").replaceAll(key, "[key]"));
  }
}
