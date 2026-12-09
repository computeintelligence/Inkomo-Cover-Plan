// wa-admin — the staff side of the WhatsApp channel.
//
// Called from the admin portal with the staff member's Supabase access token
// (never with the bot secret). It verifies the token, confirms the caller is
// staff in public.app_users and then:
//
//   { action: "reply", member_profile_id, content }   send a staff reply to WhatsApp
//   { action: "markRead", member_profile_id }         clear the handover badge
//   { action: "notify", member_profile_id, template, params, dedupe_key? }
//   { action: "process" }                             flush queued notifications
//   { action: "runReminders", force? }                run premium/waiting reminders now
//   { action: "sendNumbers", wa_ids, content }        start a chat with one or more numbers
//   { action: "sendReminders", member_profile_ids }   send payment reminders to chosen members
//
// A reply inside the 24-hour customer service window is sent as text; outside
// it, the approved `admin_reply_outside_window` template is used.

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { monthlyPremium } from "../_shared/catalogue.ts";
import { queueNotification, processQueue } from "../_shared/notify.ts";
import { dayKey, monthKey, monthLabel, runReminders } from "../_shared/reminders.ts";
import { newId, normaliseWaId, requireEnv } from "../_shared/util.ts";

const db = createClient(
  requireEnv("SUPABASE_URL"),
  requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false } },
);

const WINDOW_MS = 24 * 60 * 60 * 1000;
const STAFF_ROLES = new Set(["admin", "branch_operator"]);

interface Staff {
  id: string;
  role: string;
  email: string | null;
  branch: string | null;
}

// Bearer-token auth (no cookies), so any origin may call it. The token is what
// authorises the call, never the origin.
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-max-age": "86400",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ ok: false, error: "unauthorized" }, 401);

  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth?.user) return json({ ok: false, error: "unauthorized" }, 401);

  const staff = await loadStaff(auth.user.id);
  if (!staff) return json({ ok: false, error: "forbidden" }, 403);

  let payload: Record<string, any>;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const action = String(payload?.action ?? "");
  try {
    switch (action) {
      case "reply":
        return json({ ok: true, data: await reply(staff, payload) });
      case "markRead":
        return json({ ok: true, data: await markRead(staff, payload) });
      case "notify":
        return json({ ok: true, data: await notify(staff, payload) });
      case "process":
        return json({ ok: true, data: await processQueue(db, 20) });
      case "runReminders":
        return json({ ok: true, data: await runReminders(db, { force: payload.force === true }) });
      case "sendNumbers":
        return json({ ok: true, data: await sendNumbers(staff, payload) });
      case "sendReminders":
        return json({ ok: true, data: await sendReminders(staff, payload) });
      default:
        return json({ ok: false, error: "unknown_action" }, 400);
    }
  } catch (error) {
    console.error("wa_admin_error", action, (error as Error)?.message);
    return json({ ok: false, error: "internal_error" }, 500);
  }
});

async function loadStaff(authUserId: string): Promise<Staff | null> {
  const { data } = await db.from("app_users")
    .select("id,role,email,branch")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
  if (!data || !STAFF_ROLES.has(String(data.role))) return null;
  return {
    id: data.id,
    role: String(data.role),
    email: data.email ?? null,
    branch: data.branch ?? null,
  };
}

async function memberFor(staff: Staff, memberProfileId: unknown) {
  const id = String(memberProfileId ?? "");
  if (!id) throw new Error("member_profile_id_required");
  const { data: member } = await db.from("member_profiles")
    .select("id,full_name,phone,branch,account_number,plan,plans,grocery_addon,grocery_addon_qty,goat_addon,goat_addon_qty")
    .eq("id", id)
    .maybeSingle();
  if (!member) throw new Error("member_not_found");
  // Branch operators only see and message their own branch.
  if (staff.role === "branch_operator" && staff.branch && member.branch !== staff.branch) {
    throw new Error("forbidden_branch");
  }
  return member;
}

async function linkFor(memberProfileId: string) {
  const { data } = await db.from("wa_links")
    .select("wa_id,opt_in,language")
    .eq("member_profile_id", memberProfileId)
    .maybeSingle();
  return data ?? null;
}

async function insideWindow(waId: string): Promise<boolean> {
  const { data } = await db.from("wa_sessions")
    .select("last_inbound_at")
    .eq("wa_id", waId)
    .maybeSingle();
  const last = data?.last_inbound_at ? new Date(data.last_inbound_at).getTime() : 0;
  return last > 0 && Date.now() - last <= WINDOW_MS;
}

async function reply(staff: Staff, payload: Record<string, any>) {
  const member = await memberFor(staff, payload.member_profile_id);
  const content = String(payload.content ?? "").trim().slice(0, 4000);
  if (!content) throw new Error("content_required");

  const link = await linkFor(member.id);
  if (!link?.opt_in) {
    return { delivered: false, reason: "member_not_on_whatsapp" };
  }
  const waId = normaliseWaId(link.wa_id);
  if (!waId) return { delivered: false, reason: "member_not_on_whatsapp" };

  const { data: message, error } = await db.from("messages").insert({
    id: newId(),
    member_profile_id: member.id,
    sender_role: "admin",
    content,
    is_read: true,
    channel: "whatsapp",
    delivered_to_whatsapp: false,
  }).select("id").single();
  if (error) throw new Error("message_write_failed");

  const inWindow = await insideWindow(waId);
  let delivered = false;
  let mode: "text" | "template" = "text";
  let reason: string | null = null;

  if (inWindow) {
    delivered = await sendText(waId, content);
    reason = delivered ? null : "send_failed";
  } else {
    mode = "template";
    const result = await queueNotification(db, {
      memberProfileId: member.id,
      template: "admin_reply_outside_window",
      params: { first_name: String(member.full_name ?? "").trim().split(/\s+/)[0] ?? "", reply: content },
      dedupeKey: `admin_reply:${message?.id ?? crypto.randomUUID()}`,
    });
    delivered = result.status === "sent";
    reason = delivered ? null : result.reason ?? "send_failed";
  }

  if (delivered && message?.id) {
    await db.from("messages").update({ delivered_to_whatsapp: true }).eq("id", message.id);
  }

  await audit(staff, member.id, "admin_reply", {
    message_id: message?.id ?? null,
    mode,
    delivered,
    reason,
  });

  return { delivered, mode, reason, message_id: message?.id ?? null };
}

async function sendText(waId: string, content: string): Promise<boolean> {
  try {
    const baseUrl = requireEnv("SUPABASE_URL").replace(/\/$/, "");
    const secret = requireEnv("BOT_SHARED_SECRET");
    const response = await fetch(`${baseUrl}/functions/v1/wa-send`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bot-secret": secret },
      body: JSON.stringify({ wa_id: waId, message: { type: "text", body: content } }),
    });
    return response.ok;
  } catch (error) {
    console.error("wa_admin_reply_send_failed", (error as Error)?.message);
    return false;
  }
}

/** Start a chat with one or more numbers from the admin portal. */
async function sendNumbers(staff: Staff, payload: Record<string, any>) {
  const content = String(payload.content ?? "").trim().slice(0, 4000);
  if (!content) throw new Error("content_required");

  const raw = Array.isArray(payload.wa_ids) ? payload.wa_ids : [];
  const waIds = [...new Set(raw.map((id) => normaliseWaId(String(id ?? ""))).filter(Boolean))].slice(0, 50);
  if (!waIds.length) throw new Error("recipients_required");

  const results = [];
  for (const waId of waIds) {
    results.push(await sendToNumber(staff, waId, content));
  }

  const count = (status: string) => results.filter((row) => row.status === status).length;
  return { results, sent: count("sent"), queued: count("queued"), skipped: count("skipped") };
}

async function sendToNumber(staff: Staff, waId: string, content: string) {
  const { data: link } = await db.from("wa_links")
    .select("member_profile_id,opt_in")
    .eq("wa_id", waId)
    .maybeSingle();

  // Not linked to a member yet: message the number directly. Inside the 24-hour
  // window a plain text is delivered; outside it the approved reply template is
  // used, which WhatsApp allows to a number that has not chatted to us yet.
  if (!link?.member_profile_id) {
    if (await insideWindow(waId)) {
      const delivered = await sendText(waId, content);
      return {
        wa_id: waId,
        name: null,
        status: delivered ? "sent" : "skipped",
        mode: "text",
        reason: delivered ? null : "send_failed",
      };
    }
    const queued = await queueNotification(db, {
      waId,
      template: "admin_reply_outside_window",
      params: { first_name: "there", reply: content },
      allowUnlinked: true,
    });
    return { wa_id: waId, name: null, status: queued.status, mode: "template", reason: queued.reason ?? null };
  }

  const { data: member } = await db.from("member_profiles")
    .select("id,full_name,branch")
    .eq("id", link.member_profile_id)
    .maybeSingle();
  if (!member) return { wa_id: waId, status: "skipped", reason: "member_not_found" };
  if (staff.role === "branch_operator" && staff.branch && member.branch !== staff.branch) {
    return { wa_id: waId, status: "skipped", reason: "forbidden_branch" };
  }
  if (!link.opt_in) return { wa_id: waId, status: "skipped", reason: "opted_out" };

  const { data: message, error } = await db.from("messages").insert({
    id: newId(),
    member_profile_id: member.id,
    sender_role: "admin",
    content,
    is_read: true,
    channel: "whatsapp",
    delivered_to_whatsapp: false,
  }).select("id").single();
  if (error) return { wa_id: waId, status: "skipped", reason: "message_write_failed" };

  let status: "sent" | "queued" | "skipped" = "skipped";
  let mode: "text" | "template" = "text";
  let reason: string | null = null;

  if (await insideWindow(waId)) {
    const delivered = await sendText(waId, content);
    status = delivered ? "sent" : "skipped";
    reason = delivered ? null : "send_failed";
  } else {
    mode = "template";
    const queued = await queueNotification(db, {
      memberProfileId: member.id,
      template: "admin_reply_outside_window",
      params: { first_name: String(member.full_name ?? "").trim().split(/\s+/)[0] ?? "", reply: content },
      dedupeKey: `admin_new:${message?.id ?? crypto.randomUUID()}`,
    });
    status = queued.status;
    reason = queued.reason ?? null;
  }

  if (status === "sent" && message?.id) {
    await db.from("messages").update({ delivered_to_whatsapp: true }).eq("id", message.id);
  }

  await audit(staff, member.id, "new_chat", { wa_id: waId, mode, status, reason });
  return { wa_id: waId, name: member.full_name ?? null, status, mode, reason };
}

/** Send the approved premium reminder to the members staff selected. */
async function sendReminders(staff: Staff, payload: Record<string, any>) {
  const raw = Array.isArray(payload.member_profile_ids) ? payload.member_profile_ids : [];
  const ids = [...new Set(raw.map((id) => String(id ?? "").trim()).filter(Boolean))].slice(0, 200);
  if (!ids.length) throw new Error("members_required");

  const now = new Date();
  const month = monthKey(now);
  const results = [];
  for (const id of ids) {
    results.push(await sendReminderTo(staff, id, month, now));
  }

  const count = (status: string) => results.filter((row) => row.status === status).length;
  return { month, results, sent: count("sent"), queued: count("queued"), skipped: count("skipped") };
}

async function sendReminderTo(staff: Staff, memberId: string, month: string, now: Date) {
  try {
    const member = await memberFor(staff, memberId);
    const queued = await queueNotification(db, {
      memberProfileId: member.id,
      template: "premium_reminder",
      params: {
        amount: monthlyPremium(member),
        month: monthLabel(month),
        reference: member.account_number ?? "",
      },
      // One manual reminder per member per day; the scheduled job has its own key.
      dedupeKey: `premium_manual:${member.id}:${month}:${dayKey(now)}`,
      // Members who have never chatted to the bot still get the reminder on
      // their profile number; an explicit opt-out is still respected.
      allowUnlinked: true,
    });
    await audit(staff, member.id, "payment_reminder", {
      month,
      result: queued.status,
      reason: queued.reason ?? null,
    });
    return {
      member_profile_id: member.id,
      name: member.full_name ?? null,
      status: queued.status,
      reason: queued.reason ?? null,
    };
  } catch (error) {
    return { member_profile_id: memberId, status: "skipped", reason: (error as Error)?.message ?? "failed" };
  }
}

async function markRead(staff: Staff, payload: Record<string, any>) {
  const member = await memberFor(staff, payload.member_profile_id);
  const { error } = await db.from("messages")
    .update({ is_read: true })
    .eq("member_profile_id", member.id)
    .eq("sender_role", "member")
    .eq("is_read", false);
  if (error) throw new Error("message_update_failed");
  return { ok: true };
}

async function notify(staff: Staff, payload: Record<string, any>) {
  const member = await memberFor(staff, payload.member_profile_id);
  const result = await queueNotification(db, {
    memberProfileId: member.id,
    template: String(payload.template ?? ""),
    params: payload.params && typeof payload.params === "object" ? payload.params : {},
    dedupeKey: payload.dedupe_key ?? null,
  });
  await audit(staff, member.id, "notify", {
    template: payload.template ?? null,
    result: result.status,
    reason: result.reason ?? null,
  });
  return result;
}

async function audit(staff: Staff, memberId: string, action: string, summary: Record<string, unknown>) {
  try {
    await db.from("popia_audit_logs").insert({
      id: newId(),
      action: `whatsapp_${action}`,
      entity_type: "MemberProfile",
      entity_id: memberId,
      user_email: staff.email,
      user_role: staff.role,
      device: "whatsapp",
      new_value: JSON.stringify(summary).slice(0, 4000),
    });
  } catch (error) {
    console.error("wa_admin_audit_failed", (error as Error)?.message);
  }
}
