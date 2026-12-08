// wa-reminders — scheduled premium and waiting-period messages.
//
// Server-to-server only (X-Bot-Secret), like wa-notify. A scheduler (Supabase
// Cron, or any external cron) calls it once a day; staff can also run it from
// Admin → WhatsApp Channel with `force: true`.
//
//   { force?: boolean }   run due reminders now
//
// Premium reminders only go out from `premium_reminder_day` (default 25)
// onwards unless `force` is set. Every send is deduped per member and month, so
// running the job repeatedly is safe.

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { runReminders } from "../_shared/reminders.ts";
import { json, requireEnv, timingSafeEqual } from "../_shared/util.ts";

const db = createClient(
  requireEnv("SUPABASE_URL"),
  requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false } },
);

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const secret = Deno.env.get("BOT_SHARED_SECRET") ?? "";
  if (!secret) return json({ ok: false, error: "wa_reminders_not_configured" }, 500);
  if (!timingSafeEqual(req.headers.get("x-bot-secret") ?? "", secret)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let payload: Record<string, any> = {};
  try {
    payload = await req.json();
  } catch {
    // An empty body is a valid "run now" call.
  }

  try {
    const data = await runReminders(db, { force: payload?.force === true });
    return json({ ok: true, data });
  } catch (error) {
    console.error("wa_reminders_failed", (error as Error)?.message);
    return json({ ok: false, error: "internal_error" }, 500);
  }
});
