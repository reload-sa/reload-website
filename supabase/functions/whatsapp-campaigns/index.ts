import { corsHeaders, json } from "../_shared/http.ts";
import { adminClient, userClient } from "../_shared/supabase.ts";
import {
  CampaignError,
  campaignLive,
  campaignRpc,
  campaignToken,
  graph,
  parameterCount,
  refreshSender,
  senderFor,
  supportedTemplate,
  uuid,
} from "../_shared/campaign-provider.ts";

import {
  campaignSignupAvailable,
  finishCampaignSignup,
  startCampaignSignup,
} from "../_shared/campaign-signup.ts";

type Admin = ReturnType<typeof adminClient>;
const get = <T>(r: { data: T; error: unknown }) => {
  if (r.error) throw new CampaignError("campaign_database_error");
  return r.data;
};
const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
function contacts(input: unknown) {
  if (!Array.isArray(input) || input.length > 5000) {
    throw new CampaignError("invalid_audience_size");
  }
  const valid = new Map<string, { phone: string; name: string }>();
  let invalid = 0, duplicates = 0;
  for (const row of input) {
    let phone = clean(row?.phone, 60).replace(
      /[٠-٩۰-۹]/g,
      (digit) => String(digit.charCodeAt(0) % 16),
    ).replace(/[\s()+-]/g, "");
    if (phone.startsWith("00")) phone = phone.slice(2);
    if (/^05\d{8}$/.test(phone)) phone = "966" + phone.slice(1);
    if (!/^9665\d{8}$/.test(phone)) {
      invalid++;
      continue;
    }
    if (valid.has(phone)) {
      duplicates++;
      continue;
    }
    valid.set(phone, { phone, name: clean(row?.name, 120) });
  }
  return { rows: [...valid.values()], invalid, duplicates };
}
async function saveTemplate(
  admin: Admin,
  store: string,
  waba: string,
  item: any,
  observed: string,
) {
  const id = String(item?.id ?? "");
  if (
    !/^\d+$/.test(id) || !item.name || !item.language || !item.category ||
    !item.status || !Array.isArray(item.components)
  ) return;
  await campaignRpc(admin, "campaign_save_template", {
    p_store: store,
    p_waba: waba,
    p_id: id,
    p_template: item,
    p_at: observed,
  });
}
async function syncTemplates(
  admin: Admin,
  store: string,
  waba: string,
  token: string,
) {
  const ids: string[] = [];
  const observed = new Date().toISOString();
  let cursor = "";
  for (let i = 0; i < 50; i++) {
    const query = new URLSearchParams({
      limit: "100",
      fields:
        "id,name,language,category,status,components,rejected_reason,quality_score",
    });
    if (cursor) query.set("after", cursor);
    const page = await graph(token, `${waba}/message_templates?${query}`);
    if (!Array.isArray(page.data)) {
      throw new CampaignError("provider_response_invalid");
    }
    const templates = page.data.filter((v: any) => v.category === "MARKETING");
    await Promise.all(
      templates.map((v: any) =>
        saveTemplate(
          admin,
          store,
          waba,
          { ...v, reason: v.rejected_reason },
          observed,
        )
      ),
    );
    ids.push(
      ...templates.map((v: any) => String(v.id)).filter((v: string) =>
        /^\d+$/.test(v)
      ),
    );
    if (!page.paging?.next) {
      let absent = admin.from("campaign_templates").update({
        status: "UNAVAILABLE",
        status_at: observed,
      }).eq("store_id", store).eq("waba_id", waba).lte("status_at", observed);
      if (ids.length) {
        absent = absent.not("meta_id", "in", `(${ids.join(",")})`);
      }
      get(await absent);
      return ids.length;
    }
    if (
      typeof page.paging?.cursors?.after !== "string" ||
      page.paging.cursors.after === cursor
    ) break;
    cursor = page.paging.cursors.after;
  }
  throw new CampaignError("template_sync_incomplete");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }
  const auth = request.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) {
    return json({ error: "authentication_required" }, 401);
  }
  try {
    const client = userClient(auth);
    const { data: { user } } = await client.auth.getUser();
    if (!user) return json({ error: "authentication_required" }, 401);
    const raw = await request.text();
    if (raw.length > 2_000_000) return json({ error: "file_too_large" }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "invalid_request" }, 400);
    }
    const store = body?.storeId;
    if (!uuid(store)) return json({ error: "invalid_store" }, 400);
    const admin = adminClient();
    const membership = get(
      await admin.from("memberships").select("role").eq("store_id", store).eq(
        "user_id",
        user.id,
      ).maybeSingle(),
    );
    if (!["owner", "admin"].includes(membership?.role ?? "")) {
      return json({ error: "store_admin_required" }, 403);
    }
    const action = String(body.action ?? "");
    const id = uuid(body.id) ? body.id : null;
    if (action === "signup_start" || action === "signup_finish") {
      if (membership?.role !== "owner") {
        return json({ error: "store_admin_required" }, 403);
      }
      return json(
        action === "signup_start"
          ? await startCampaignSignup(admin, store, user.id)
          : await finishCampaignSignup(admin, store, user.id, body),
      );
    }
    if (action === "overview") {
      const page = Math.min(
        50,
        Math.max(0, Math.floor(Number(body.page) || 0)),
      );
      const [sender, templates, campaigns, rows, opted] = await Promise.all([
        senderFor(admin, store),
        admin.from("campaign_templates").select("*").eq("store_id", store)
          .order("name").limit(300),
        admin.from("campaigns").select(
          "id,name,status,template_id,variables,audience,scheduled_at,pause_reason,reply_language,rate_minor",
        ).eq("store_id", store).order("created_at", { ascending: false }).limit(
          100,
        ),
        admin.from("campaign_contacts").select("phone,name,tags,updated_at").eq(
          "store_id",
          store,
        ).order("phone").range(page * 100, page * 100 + 99),
        admin.from("campaign_opt_outs").select("phone").eq("store_id", store)
          .order("phone").range(page * 100, page * 100 + 99),
      ]);
      const people = get(rows) ?? [];
      const excluded = people.length
        ? get(
          await admin.from("campaign_opt_outs").select("phone").eq(
            "store_id",
            store,
          ).in("phone", people.map((r) => r.phone)),
        ) ?? []
        : [];
      const signup = membership?.role === "owner" && campaignSignupAvailable()
        ? {
          allowed: true,
          pending: await campaignRpc<boolean>(
            admin,
            "campaign_signup_pending",
            { p_store: store },
          ),
        }
        : null;
      return json({
        signup,
        sender: sender
          ? {
            number: sender.display_number,
            enabled: sender.enabled && campaignLive(),
            capacity: sender.capacity,
            used: sender.used,
            qualityHold: sender.quality_hold,
            rate: sender.rate_minor,
            available: sender.balance_minor - sender.reserved_minor,
          }
          : null,
        live: campaignLive(),
        templates: (get(templates) ?? []).map((t) => ({
          ...t,
          selectable: t.status === "APPROVED" && t.category === "MARKETING" &&
            t.waba_id === sender?.waba_id &&
            !["RED", "YELLOW"].includes(t.quality) && supportedTemplate(t),
        })),
        campaigns: get(campaigns),
        contacts: people,
        opted: [
          ...new Set([...(get(opted) ?? []), ...excluded].map((r) => r.phone)),
        ],
      });
    }
    if (action === "import_preview" || action === "import") {
      const { rows, invalid, duplicates } = contacts(body.rows);
      const excluded = new Set<string>();
      for (let i = 0; i < rows.length; i += 100) {
        const values = get(
          await admin.from("campaign_opt_outs").select("phone").eq(
            "store_id",
            store,
          ).in("phone", rows.slice(i, i + 100).map((r) => r.phone)),
        ) ?? [];
        for (const row of values) excluded.add(row.phone);
      }
      const eligible = rows.filter((r) => !excluded.has(r.phone));
      const summary = {
        eligible: eligible.length,
        invalid,
        duplicates,
        optedOut: excluded.size,
      };
      if (action === "import_preview") return json(summary);
      const source = clean(body.source, 240);
      const evidence = String(body.consentedAt ?? "");
      if (
        body.confirmed !== true || !source ||
        !Number.isFinite(Date.parse(evidence)) ||
        Date.parse(evidence) > Date.now() || !eligible.length
      ) {
        throw new CampaignError("invalid_consent");
      }
      const imported = await campaignRpc(admin, "campaign_import_contacts", {
        p_store: store,
        p_actor: user.id,
        p_rows: eligible,
        p_source: source,
        p_consented_at: new Date(evidence).toISOString(),
      });
      return json({ ...summary, imported });
    }
    if (action === "opt_out" || action === "tag") {
      const phone = contacts([{ phone: body.phone }]).rows[0]?.phone;
      if (!phone) throw new CampaignError("invalid_contact");
      if (action === "opt_out") {
        await campaignRpc(admin, "campaign_opt_out", {
          p_store: store,
          p_phone: phone,
          p_source: "operator",
        });
      } else {get(
          await admin.from("campaign_contacts").update({
            tags: Array.isArray(body.tags)
              ? [
                ...new Set(
                  body.tags.slice(0, 20).map((x: unknown) => clean(x, 32))
                    .filter(Boolean),
                ),
              ]
              : [],
          }).eq("store_id", store).eq("phone", phone),
        );}
      return json({ ok: true });
    }
    if (action === "results" && id) {
      const campaign = get(
        await admin.from("campaigns").select(
          "id,name,status,rate_minor,scheduled_at,pause_reason",
        ).eq("id", id).eq("store_id", store).maybeSingle(),
      );
      if (!campaign) return json({ error: "campaign_not_found" }, 404);
      const items = [];
      for (let i = 0; i < 5000; i += 1000) {
        const rows = get(
          await admin.from("campaign_recipients").select(
            "id,phone,name,state,error_code,sent_at,delivered_at,read_at,replied_at,actual_minor",
          )
            .eq("campaign_id", id).eq("store_id", store).order("id").range(
              i,
              i + 999,
            ),
        ) ?? [];
        items.push(...rows);
        if (rows.length < 1000) break;
      }
      const delivered = items.filter((r) => r.delivered_at);
      const pending = items.some((r) =>
        ["QUEUED", "SENDING", "HELD", "SENT"].includes(r.state)
      );
      const replies = await campaignRpc<
        Record<string, { conversation: string; alert: string }>
      >(admin, "campaign_result_replies", { p_store: store, p_campaign: id });
      return json({
        campaign,
        items: items.map((row) => ({ ...row, reply: replies[row.id] ?? null })),
        counts: {
          sent: items.filter((r) => r.sent_at).length,
          delivered: delivered.length,
          read: items.filter((r) => r.read_at).length,
          replied: items.filter((r) => r.replied_at).length,
          failed: items.filter((r) => r.state === "FAILED").length,
        },
        actual: !pending && delivered.every((r) => r.actual_minor !== null)
          ? delivered.reduce((sum, r) => sum + r.actual_minor!, 0)
          : null,
      });
    }
    if (action === "draft") {
      const name = clean(body.name, 120);
      if (!name) throw new CampaignError("campaign_name_required");
      const variables = Array.isArray(body.variables)
        ? body.variables.slice(0, 10).map((x: unknown) => clean(x, 120))
        : [];
      if (variables.some((v: string) => !v)) {
        throw new CampaignError("template_variables_invalid");
      }
      const template_id = clean(body.templateId, 64) || null;
      const audience = Array.isArray(body.audience)
        ? contacts(body.audience.map((phone: unknown) => ({ phone }))).rows.map(
          (r) => r.phone,
        )
        : null;
      const values = {
        name,
        template_id,
        variables,
        audience,
        reply_language: body.language === "en" ? "en" : "ar",
        updated_at: new Date().toISOString(),
      };
      const saved = id
        ? get(
          await admin.from("campaigns").update(values).eq("id", id).eq(
            "store_id",
            store,
          ).eq("status", "DRAFT").select("id").maybeSingle(),
        )
        : get(
          await admin.from("campaigns").insert({ store_id: store, ...values })
            .select("id").single(),
        );
      if (!saved) throw new CampaignError("campaign_not_draft");
      return json(saved);
    }
    if (["pause", "resume", "cancel"].includes(action) && id) {
      const ok = await campaignRpc(admin, "campaign_control", {
        p_store: store,
        p_id: id,
        p_action: action,
      });
      return ok
        ? json({ ok: true })
        : json({ error: "campaign_state_conflict" }, 409);
    }
    if (action === "quote" && id) {
      const draft = get(
        await admin.from("campaigns").select("audience").eq("id", id).eq(
          "store_id",
          store,
        ).eq("status", "DRAFT").maybeSingle(),
      );
      if (!draft) throw new CampaignError("campaign_not_draft");
      let sender = await senderFor(admin, store);
      if (campaignLive() && sender?.enabled) {
        try {
          await refreshSender(admin, sender, await campaignToken(sender));
        } catch {
          sender = { ...sender, capacity: null };
        }
      }
      if (sender?.capacity !== null) sender = await senderFor(admin, store);
      const review = await campaignRpc<
        { count: number; revision: string; fingerprint: string }
      >(admin, "campaign_quote_audience", { p_store: store, p_draft: id });
      if (!review) throw new CampaignError("campaign_not_draft");
      return json({
        ...review,
        rate: sender?.rate_minor ?? null,
        estimate: sender?.rate_minor == null
          ? null
          : review.count * sender.rate_minor,
        available: sender ? sender.balance_minor - sender.reserved_minor : null,
        capacity: sender?.capacity == null
          ? null
          : Math.max(0, sender.capacity - sender.used),
        enabled: Boolean(
          sender?.enabled && !sender.quality_hold && campaignLive(),
        ),
      });
    }
    if (!["sync", "create_template", "schedule"].includes(action)) {
      return json({ error: "invalid_action" }, 400);
    }
    if (!campaignLive()) return json({ error: "campaign_live_disabled" }, 409);
    const sender = await senderFor(admin, store);
    if (!sender) throw new CampaignError("sender_unavailable");
    const token = await campaignToken(sender);
    if (action === "sync") {
      return json({
        synced: await syncTemplates(admin, store, sender.waba_id, token),
      });
    }
    if (action === "create_template") {
      const name = clean(body.name, 120),
        display_name = clean(body.displayName, 120) || null,
        language = body.language === "ar" ? "ar" : "en_US",
        text = clean(body.text, 1024),
        header = clean(body.header, 60);
      if (!/^[a-z0-9_]{2,120}$/.test(name) || !text) {
        throw new CampaignError("template_invalid");
      }
      const count = parameterCount(text);
      const examples = Array.isArray(body.examples)
        ? body.examples.map((x: unknown) => clean(x, 120))
        : [];
      if (count !== examples.length || examples.some((x: string) => !x)) {
        throw new CampaignError("template_examples_required");
      }
      const buttons: Array<Record<string, string>> = [];
      if (body.link) {
        const link = clean(body.link, 512);
        if (
          !link.startsWith("https://") || /[{}\s]/.test(link) ||
          !clean(body.linkLabel, 25)
        ) throw new CampaignError("template_link_invalid");
        buttons.push({
          type: "URL",
          text: clean(body.linkLabel, 25),
          url: link,
        });
      }
      if (body.optOut === true) {
        buttons.push({
          type: "QUICK_REPLY",
          text: language === "ar" ? "إيقاف العروض" : "Stop promotions",
        });
      }
      const components = [
        ...(header ? [{ type: "HEADER", format: "TEXT", text: header }] : []),
        {
          type: "BODY",
          text,
          ...(count ? { example: { body_text: [examples] } } : {}),
        },
        ...(buttons.length ? [{ type: "BUTTONS", buttons }] : []),
      ];
      const result = await graph(token, `${sender.waba_id}/message_templates`, {
        name,
        language,
        category: "MARKETING",
        components,
      });
      if (!result.id) throw new CampaignError("provider_receipt_unknown", true);
      await saveTemplate(admin, store, sender.waba_id, {
        ...result,
        name,
        display_name,
        language,
        category: result.category ?? "MARKETING",
        components,
        status: result.status ?? "PENDING",
      }, new Date().toISOString());
      return json({
        id: String(result.id),
        status: result.status ?? "PENDING",
      });
    }
    if (action === "schedule" && id && body.confirmed === true) {
      const draft = get(
        await admin.from("campaigns").select("template_id,variables").eq(
          "store_id",
          store,
        ).eq("id", id).eq("status", "DRAFT").maybeSingle(),
      );
      if (!draft) throw new CampaignError("campaign_not_draft");
      const template = get(
        await admin.from("campaign_templates").select(
          "meta_id,waba_id,name,language,components",
        ).eq("store_id", store).eq("meta_id", draft.template_id).eq(
          "status",
          "APPROVED",
        ).maybeSingle(),
      );
      if (
        !template || template.waba_id !== sender.waba_id ||
        !supportedTemplate(template) ||
        parameterCount(
            template.components.find((c: any) => c.type === "BODY")?.text ?? "",
          ) !== draft.variables.length
      ) {
        throw new CampaignError("template_not_approved");
      }
      const checkedAt = new Date().toISOString();
      const current = await graph(
        token,
        `${template.meta_id}?fields=id,name,language,category,status,components,rejected_reason,quality_score`,
      );
      await saveTemplate(admin, store, sender.waba_id, {
        ...current,
        reason: current.rejected_reason,
      }, checkedAt);
      if (current.status !== "APPROVED" || current.category !== "MARKETING") {
        throw new CampaignError("template_not_approved");
      }
      await refreshSender(admin, sender, token);
      const time = body.now === true
        ? new Date().toISOString()
        : typeof body.riyadhTime === "string" &&
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.riyadhTime)
        ? `${body.riyadhTime}:00+03:00`
        : "";
      if (!Number.isFinite(Date.parse(time))) {
        throw new CampaignError("invalid_send_time");
      }
      if (
        !Number.isInteger(body.count) || !Number.isInteger(body.rate) ||
        typeof body.revision !== "string" ||
        !/^[0-9a-f]{32}$/.test(body.fingerprint ?? "")
      ) throw new CampaignError("review_changed");
      const count = await campaignRpc(admin, "campaign_schedule", {
        p_store: store,
        p_id: id,
        p_time: time,
        p_revision: body.revision,
        p_count: body.count,
        p_rate: body.rate,
        p_fingerprint: body.fingerprint,
      });
      return json({ count });
    }
    return json({ error: "invalid_action" }, 400);
  } catch (error) {
    return json({
      error: error instanceof CampaignError
        ? error.code
        : "campaign_unavailable",
    }, error instanceof CampaignError ? 409 : 500);
  }
});
