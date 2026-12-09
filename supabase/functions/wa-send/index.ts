// Single outbound sender for the WhatsApp channel.
//
// Every outbound message goes through here so the 24-hour customer service
// window, Meta payload limits and the masked wa_messages log are enforced in
// one place. Called by wa-webhook and (from Phase 4) wa-notify.

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { buildMetaPayload, type Outbound, previewOfOutbound, sendToMeta } from "../_shared/meta.ts";
import { templatePreview } from "../_shared/templates.ts";
import { json, maskPreview, normaliseWaId, requireEnv, timingSafeEqual } from "../_shared/util.ts";

const db = createClient(
  requireEnv("SUPABASE_URL"),
  requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false } },
);

const WINDOW_MS = 24 * 60 * 60 * 1000;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const secret = Deno.env.get("BOT_SHARED_SECRET") ?? "";
  if (!secret) return json({ ok: false, error: "wa_send_not_configured" }, 500);
  if (!timingSafeEqual(req.headers.get("x-bot-secret") ?? "", secret)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let payload: { wa_id?: string; message?: Outbound };
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const waId = normaliseWaId(payload?.wa_id ?? "");
  const message = payload?.message;
  if (!waId || !message || typeof message !== "object" || !("type" in message)) {
    return json({ ok: false, error: "wa_id_and_message_required" }, 400);
  }

  if (message.type !== "template") {
    const inWindow = await isInsideWindow(waId);
    if (!inWindow) return json({ ok: false, error: "window_closed" }, 409);
  }

  let metaPayload: Record<string, unknown>;
  try {
    metaPayload = buildMetaPayload(waId, message);
  } catch (error) {
    return json({ ok: false, error: String((error as Error)?.message ?? error) }, 400);
  }

  const result = await sendToMeta(metaPayload);
  await logOutbound(waId, message, result);

  if (!result.ok) return json({ ok: false, error: result.error ?? "send_failed" }, 502);
  return json({ ok: true, data: { wa_message_id: result.id ?? null } });
});

async function isInsideWindow(waId: string): Promise<boolean> {
  const { data, error } = await db.from("wa_sessions")
    .select("last_inbound_at")
    .eq("wa_id", waId)
    .maybeSingle();
  if (error) {
    console.error("wa_window_check_failed", error.code, error.message);
    return false;
  }
  const last = data?.last_inbound_at ? new Date(data.last_inbound_at).getTime() : 0;
  return last > 0 && Date.now() - last <= WINDOW_MS;
}

async function logOutbound(waId: string, message: Outbound, result: { ok: boolean; id?: string; error?: string }): Promise<void> {
  // Templates are logged with their real wording so the admin chat shows what
  // the member received instead of a "[template:name]" placeholder.
  const preview = message.type === "template"
    ? templatePreview(message.name, message.params, message.language)
    : previewOfOutbound(message);
  const { error } = await db.from("wa_messages").insert({
    wa_id: waId,
    direction: "out",
    wa_message_id: result.id ?? null,
    type: message.type,
    preview: maskPreview(preview),
    status: result.ok ? "sent" : "failed",
  });
  if (error) console.error("wa_outbound_log_failed", error.code, error.message);
}
