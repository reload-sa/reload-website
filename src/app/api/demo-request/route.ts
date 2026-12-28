import { createClient as createAdmin } from "@supabase/supabase-js";
import { after } from "next/server";
import nodemailer from "nodemailer";
import { ceiling } from "@/lib/demo-ceiling";
import { confirmDemoRequest } from "@/lib/demo-confirmation";

export const runtime = "nodejs";

/*
 * Homepage "Request a demo" form. Emails the request through Zoho Mail SMTP to
 * DEMO_TO_EMAIL (default info@reload.sa), where the team answers it, and saves
 * it as a lead. The visitor gets a confirmation (src/lib/demo-confirmation.ts).
 * It makes no account and opens nothing. Same-site posts only.
 * The lead is retained if email delivery fails, but the request returns an
 * error so the browser does not claim that the email was delivered.
 */

/** Without the marks that nobody sees: a phone number copied from a chat or a contact often carries them. */
const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "").trim().replace(/\s+/g, " ").slice(0, max) : "";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Keeps a program from filling the team's mailbox. One ceiling for all visitors
 * together: the guests of an event share one network, and a limit per network
 * would turn real requests away.
 */
const perMinute = Number(process.env.DEMO_REQUESTS_PER_MINUTE);
const mailboxHasRoom = ceiling(perMinute > 0 ? perMinute : 40);

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  try {
    if (origin) {
      const originUrl = new URL(origin);
      const requestUrl = new URL(request.url);
      const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
      const requestHost = forwardedHost || request.headers.get("host") || requestUrl.host;
      const sameHost = originUrl.host === requestHost || originUrl.host === requestUrl.host;
      const knownPublicSite =
        originUrl.hostname === "reload.sa" ||
        originUrl.hostname === "www.reload.sa" ||
        originUrl.hostname === "reload-marketing-preview-ydd73v.cranl.net" ||
        originUrl.hostname === "reload-marketing-site-dxzpu8.cranl.net";
      if (!sameHost && !knownPublicSite)
        return Response.json({ error: "forbidden" }, { status: 403 });
    }
  } catch {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > 8192)
    return Response.json({ error: "invalid" }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    return Response.json({ error: "invalid" }, { status: 400 });

  // Honeypot: a hidden field people never fill in.
  if (text(body.website, 200)) return Response.json({ ok: true });

  const name = text(body.name, 120);
  const company = text(body.company, 120);
  const phone = text(body.phone, 25);
  const role = text(body.role, 80);
  const email = text(body.email, 254);
  const reps = text(body.reps, 40);
  const leads = text(body.leads, 40);
  const crm = text(body.crm, 40);
  const estimate = text(body.calc_estimate, 20);
  const lang = body.lang === "en" ? "en" : "ar";
  const event = body.from === "event";
  const digits = phone.replace(/\D/g, "");
  if (!name || !company || !/^[+\d\s()-]+$/.test(phone) || digits.length < 7 || digits.length > 15 ||
      (email && !/^\S+@\S+\.\S+$/.test(email)))
    return Response.json({ error: "invalid" }, { status: 400 });

  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let saved = false;

  // source_label is limited to 120 characters; it carries the qualifying answers.
  const label = [event ? "Event signup" : "Demo request", reps && `reps ${reps}`, leads && `leads ${leads}`, role]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 120);

  if (secret && url) {
    const db = createAdmin(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    // With a time limit: the team answers the email, so a slow list must not hold it up.
    const { error } = await db.from("leads").insert({
      store_name: company,
      contact_name: name,
      phone,
      email: email || null,
      store_platform: crm || null,
      preferred_contact: "call",
      source_type: event ? "qr" : "website",
      source_label: label,
      contact_consent: true,
      marketing_consent: false,
      partner_sharing_consent: false,
    }).abortSignal(AbortSignal.timeout(4_000));
    if (error) {
      // Keep email delivery independent from an optional lead-table permission issue.
      console.error("[/api/demo-request] Supabase lead insert failed:", error.message);
    } else {
      saved = true;
    }
  } else {
    console.error("[/api/demo-request] Supabase lead storage is not configured.");
  }

  const smtpUser = process.env.ZOHO_SMTP_USER?.trim();
  const smtpPass = process.env.ZOHO_SMTP_PASS?.trim();
  const smtpHost = process.env.ZOHO_SMTP_HOST?.trim() || "smtppro.zoho.com";
  const smtpPort = Number(process.env.ZOHO_SMTP_PORT?.trim() || "465");
  const smtpSecure =
    process.env.ZOHO_SMTP_SECURE !== undefined
      ? process.env.ZOHO_SMTP_SECURE === "true"
      : smtpPort === 465;
  const to = process.env.DEMO_TO_EMAIL?.trim() || "info@reload.sa";
  const from =
    process.env.DEMO_FROM_EMAIL?.trim() ||
    (smtpUser ? `Reload Website <${smtpUser}>` : "");

  if (!smtpUser || !smtpPass || !from) {
    console.error("[/api/demo-request] Zoho SMTP is not configured.");
    return Response.json({ error: "email_unavailable", saved }, { status: 503 });
  }
  if (!mailboxHasRoom()) {
    console.error("[/api/demo-request] Too many requests in a short time: this one was not emailed.");
    return Response.json({ error: "email_unavailable", saved }, { status: 503 });
  }

  const onePlainAddress = /^[^\s@,;<>"]+@[^\s@,;<>"]+$/.test(email);
  const kind = event ? "Reload demo request (event)" : "Reload demo request";
  const rows: [string, string][] = [
    ["Came from", event ? "The QR code of an event" : "The website"],
    ["Name", name], ["Job title", role], ["Company", company], ["Mobile", phone], ["Work email", email],
    ["Sales reps", reps], ["Leads per month", leads], ["CRM", crm],
    ["Calculator estimate (SAR / month)", estimate ? `+${estimate}` : ""], ["Page language", lang],
  ];
  const textBody = rows
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join("\n");
  const html = `<h2>${kind}</h2><table cellpadding="6">${rows
    .filter(([, value]) => value)
    .map(([label, value]) => `<tr><td><b>${esc(label)}</b></td><td>${esc(value)}</td></tr>`)
    .join("")}</table>`;

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number.isFinite(smtpPort) ? smtpPort : 465,
      secure: smtpSecure,
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    const info = await transporter.sendMail({
      from,
      to,
      // "Reply" writes to the person who asked, not to the mailbox that sent this.
      ...(onePlainAddress && { replyTo: { name, address: email } }),
      subject: `${kind}: ${company}`,
      text: textBody,
      html,
      // With the list's four seconds still an answer before the page gives up at 30 (public/assets/form.js).
      signal: AbortSignal.timeout(24_000),
    });
    if (!Array.isArray(info.accepted) || info.accepted.length === 0) {
      return Response.json({ error: "email_delivery_failed", saved }, { status: 502 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown SMTP error";
    console.error("[/api/demo-request] Zoho SMTP delivery failed:", message);
    return Response.json({ error: "email_delivery_failed", saved }, { status: 502 });
  }
  // After the answer: the visitor does not wait for it, and it cannot make an error of a request that arrived.
  if (onePlainAddress) after(() => confirmDemoRequest(email, lang, to));
  return Response.json({ ok: true, saved });
}
