// wa-notify — proactive template messages.
//
// Server-to-server only (X-Bot-Secret), like bot-api and wa-send. Two actions:
//
//   { action: "send", template, member_profile_id | wa_id, params, dedupe_key?, scheduled_for? }
//   { action: "process", limit? }   flush due queued notifications
//
// Every message is recorded in public.wa_notifications first. The switches in
// public.wa_settings decide whether anything is sent at all, and a member who
// has not opted in (or has replied STOP) is never messaged.

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { processQueue, queueNotification } from "../_shared/notify.ts";
import { json, requireEnv, timingSafeEqual } from "../_shared/util.ts";

const db = createClient(
  requireEnv("SUPABASE_URL"),
  requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false } },
);

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const secret = Deno.env.get("BOT_SHARED_SECRET") ?? "";
  if (!secret) return json({ ok: false, error: "wa_notify_not_configured" }, 500);
  if (!timingSafeEqual(req.headers.get("x-bot-secret") ?? "", secret)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let payload: Record<string, any>;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const action = String(payload?.action ?? "send");

  if (action === "send") {
    const template = String(payload.template ?? "");
    if (!template) return json({ ok: false, error: "template_required" }, 400);
    const result = await queueNotification(db, {
      template,
      memberProfileId: payload.member_profile_id ?? null,
      waId: payload.wa_id ?? null,
      params: payload.params && typeof payload.params === "object" ? payload.params : {},
      dedupeKey: payload.dedupe_key ?? null,
      scheduledFor: payload.scheduled_for ?? null,
    });
    return json({ ok: true, data: result });
  }

  if (action === "process") {
    const limit = Math.min(Math.max(Number(payload.limit) || 20, 1), 100);
    const result = await processQueue(db, limit);
    return json({ ok: true, data: result });
  }

  return json({ ok: false, error: "unknown_action" }, 400);
});
