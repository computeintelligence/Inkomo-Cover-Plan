// Notification queue: the one path for proactive (template) WhatsApp messages.
//
// A notification is written to public.wa_notifications first, then sent through
// wa-send. That gives staff a visible log, a dedupe key so a repeated admin
// click cannot message a member twice, and a queue the `process` action can
// flush later (a scheduled call, or the admin status screen).

import { buildTemplateParams, buildTemplateText, TEMPLATES } from "./templates.ts";
import { normaliseLang } from "./i18n.ts";
import { normaliseWaId, phoneVariants, requireEnv } from "./util.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

export interface NotifyRequest {
  memberProfileId?: string | null;
  waId?: string | null;
  template: string;
  params?: Record<string, unknown>;
  dedupeKey?: string | null;
  scheduledFor?: string | null;
  /**
   * Send to a number that has no opt-in link yet (staff typing a new number, or
   * a member whose profile number has never chatted to the bot). An explicit
   * opt-out is still respected.
   */
  allowUnlinked?: boolean;
}

export interface NotifyResult {
  status: "sent" | "queued" | "skipped";
  id?: string | null;
  reason?: string;
}

const TRUTHY = new Set(["1", "true", "yes", "on"]);

async function setting(db: Db, key: string): Promise<string | null> {
  const { data } = await db.from("wa_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}

function enabled(value: string | null, fallback: boolean): boolean {
  if (value === null || value === undefined || value === "") return fallback;
  return TRUTHY.has(String(value).trim().toLowerCase());
}

interface Target {
  member: { id: string | null; full_name?: string | null };
  waId: string;
  language: "en" | "zu";
}

/** Resolve the member and their opted-in WhatsApp number, or say why not. */
async function resolveTarget(db: Db, req: NotifyRequest): Promise<Target | string> {
  let member: { id: string; full_name?: string | null; phone?: string | null } | null = null;

  if (req.memberProfileId) {
    const { data } = await db.from("member_profiles")
      .select("id,full_name,phone")
      .eq("id", req.memberProfileId)
      .maybeSingle();
    member = data ?? null;
  }

  const waId = normaliseWaId(req.waId ?? "");
  if (!member && waId) {
    const { data: link } = await db.from("wa_links")
      .select("member_profile_id")
      .eq("wa_id", waId)
      .maybeSingle();
    if (link?.member_profile_id) {
      const { data } = await db.from("member_profiles")
        .select("id,full_name,phone")
        .eq("id", link.member_profile_id)
        .maybeSingle();
      member = data ?? null;
    }
  }
  if (!member) {
    if (req.allowUnlinked && waId) {
      return { member: { id: null, full_name: null }, waId, language: "en" };
    }
    return "member_not_found";
  }

  let link: { wa_id: string; opt_in: boolean; language: string } | null = null;
  if (waId) {
    const { data } = await db.from("wa_links")
      .select("wa_id,opt_in,language")
      .eq("wa_id", waId)
      .maybeSingle();
    link = data ?? null;
  }
  if (!link) {
    const { data } = await db.from("wa_links")
      .select("wa_id,opt_in,language")
      .eq("member_profile_id", member.id)
      .maybeSingle();
    link = data ?? null;
  }
  if (!link) {
    if (!req.allowUnlinked) return "not_linked";
    const fallback = waId || normaliseWaId(phoneVariants(String(member.phone ?? ""))[0] ?? "");
    if (!fallback) return "no_number";
    const { data: preference } = await db.from("popia_communication_preferences")
      .select("whatsapp")
      .eq("member_profile_id", member.id)
      .maybeSingle();
    if (preference && preference.whatsapp === false) return "preference_off";
    return { member, waId: fallback, language: "en" };
  }
  if (!link.opt_in) return "opted_out";

  // The privacy centre's communication preference is a second opt-out: a
  // member who turned WhatsApp off must not receive proactive messages even
  // while their POPIA consent record stays active.
  const { data: preference } = await db.from("popia_communication_preferences")
    .select("whatsapp")
    .eq("member_profile_id", member.id)
    .maybeSingle();
  if (preference && preference.whatsapp === false) return "preference_off";

  // Prefer the number that actually opted in; fall back to the member's phone.
  const resolvedWaId = normaliseWaId(link.wa_id) || phoneVariants(String(member.phone ?? ""))[0];
  if (!resolvedWaId) return "no_number";

  return {
    member,
    waId: resolvedWaId,
    language: normaliseLang(link.language),
  };
}

/** POST one message to wa-send; never throws. */
async function sendVia(
  waId: string,
  message: unknown,
): Promise<{ ok: boolean; error: string | null }> {
  try {
    const baseUrl = requireEnv("SUPABASE_URL").replace(/\/$/, "");
    const secret = requireEnv("BOT_SHARED_SECRET");
    const response = await fetch(`${baseUrl}/functions/v1/wa-send`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bot-secret": secret },
      body: JSON.stringify({ wa_id: waId, message }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      return { ok: false, error: String(body?.error ?? `wa_send_${response.status}`).slice(0, 200) };
    }
    return { ok: true, error: null };
  } catch (cause) {
    return { ok: false, error: String((cause as Error)?.message ?? cause).slice(0, 200) };
  }
}

async function sendTemplate(
  db: Db,
  row: {
    id: string;
    wa_id: string;
    template_name: string;
    params: Record<string, unknown>;
    language: string;
  },
): Promise<NotifyResult> {
  const language = normaliseLang(row.language);
  const message = {
    type: "template" as const,
    name: row.template_name,
    language,
    params: buildTemplateParams(row.template_name, row.params ?? {}),
  };

  let { ok, error } = await sendVia(row.wa_id, message);

  // Meta answers 132001 while a template has not been approved in the business
  // account. The member can still receive the same wording as free text during
  // their 24-hour session, so try that before recording a failure.
  if (!ok && error && error.includes("132001")) {
    const fallback = buildTemplateText(row.template_name, row.params ?? {}, language);
    if (fallback) {
      const retry = await sendVia(row.wa_id, { type: "text", body: fallback });
      if (retry.ok) {
        ok = true;
        error = null;
      } else {
        error = retry.error === "window_closed"
          ? "Template not approved in Meta yet, and this chat's 24h window is closed"
          : retry.error;
      }
    }
  }

  await db.from("wa_notifications").update({
    status: ok ? "sent" : "failed",
    sent_at: ok ? new Date().toISOString() : null,
    error,
    updated_at: new Date().toISOString(),
  }).eq("id", row.id);

  return ok ? { status: "sent", id: row.id } : { status: "skipped", id: row.id, reason: error ?? "send_failed" };
}

/**
 * Queue one template message and send it straight away unless it is scheduled
 * for later. Never throws for an expected refusal (not linked, opted out,
 * switch off, duplicate): the caller gets a `skipped` result with a reason.
 */
export async function queueNotification(db: Db, req: NotifyRequest): Promise<NotifyResult> {
  const template = String(req.template ?? "");
  const definition = TEMPLATES[template];
  if (!definition) return { status: "skipped", reason: "unknown_template" };

  if (!enabled(await setting(db, "notifications_enabled"), true)) {
    return { status: "skipped", reason: "notifications_disabled" };
  }
  if (!enabled(await setting(db, definition.setting), true)) {
    return { status: "skipped", reason: "template_disabled" };
  }

  const target = await resolveTarget(db, req);
  if (typeof target === "string") return { status: "skipped", reason: target };

  const values: Record<string, unknown> = { ...(req.params ?? {}) };
  if (definition.params.includes("first_name") && !values.first_name) {
    values.first_name = String(target.member.full_name ?? "").trim().split(/\s+/)[0] ?? "";
  }

  const scheduledFor = req.scheduledFor ? new Date(req.scheduledFor).toISOString() : null;
  const { data: inserted, error } = await db.from("wa_notifications").insert({
    member_profile_id: target.member.id,
    wa_id: target.waId,
    template_name: template,
    params: values,
    dedupe_key: req.dedupeKey ?? null,
    status: "queued",
    scheduled_for: scheduledFor,
  }).select("id").single();

  if (error) {
    if (error.code === "23505") return { status: "skipped", reason: "duplicate" };
    console.error("wa_notification_insert_failed", error.code, error.message);
    return { status: "skipped", reason: "queue_write_failed" };
  }

  const row = {
    id: inserted.id as string,
    wa_id: target.waId,
    template_name: template,
    params: values,
    language: target.language,
  };

  if (scheduledFor && new Date(scheduledFor).getTime() > Date.now()) {
    return { status: "queued", id: row.id };
  }
  return sendTemplate(db, row);
}

/** Send every queued notification whose scheduled time has arrived. */
export async function processQueue(db: Db, limit = 20): Promise<{ sent: number; failed: number }> {
  const now = new Date().toISOString();
  const { data: rows, error } = await db.from("wa_notifications")
    .select("id,wa_id,template_name,params")
    .eq("status", "queued")
    .or(`scheduled_for.is.null,scheduled_for.lte.${now}`)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) {
    console.error("wa_notification_queue_read_failed", error.code, error.message);
    return { sent: 0, failed: 0 };
  }

  let sent = 0;
  let failed = 0;
  for (const row of rows ?? []) {
    const { data: link } = await db.from("wa_links")
      .select("language,opt_in")
      .eq("wa_id", row.wa_id)
      .maybeSingle();
    if (!link?.opt_in) {
      await db.from("wa_notifications").update({
        status: "skipped",
        error: "opted_out",
        updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      continue;
    }
    const result = await sendTemplate(db, {
      id: row.id,
      wa_id: row.wa_id,
      template_name: row.template_name,
      params: (row.params ?? {}) as Record<string, unknown>,
      language: link?.language ?? "en",
    });
    if (result.status === "sent") sent += 1;
    else failed += 1;
  }

  return { sent, failed };
}
