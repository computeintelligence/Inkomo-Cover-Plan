// Scheduled WhatsApp reminders.
//
// Two proactive messages the plan asks for are generated here, from the app's
// own tables: a premium reminder for the current month (from the 25th) and a
// one-off message when the six-month waiting period ends. Every send goes
// through the same notification queue as the staff-triggered templates, so the
// dedupe key stops a daily run from messaging the same member twice.
//
// The function is pure data work: the Edge Function wrapper authenticates the
// caller, and a scheduler (or the admin screen) decides when to run it.

import { monthlyPremium } from "./catalogue.ts";
import { processQueue, queueNotification } from "./notify.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

export interface ReminderResult {
  premium_queued: number;
  premium_skipped: number;
  waiting_queued: number;
  waiting_skipped: number;
  flushed: { sent: number; failed: number };
}

const TRUTHY = new Set(["1", "true", "yes", "on"]);

async function setting(db: Db, key: string): Promise<string | null> {
  const { data } = await db.from("wa_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}

function enabled(value: string | null, fallback = true): boolean {
  if (value === null || value === undefined || value === "") return fallback;
  return TRUTHY.has(String(value).trim().toLowerCase());
}

/** Current month in the app's YYYY-MM shape. */
export function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/** "December 2026", the wording the template expects for {{3}}. */
export function monthLabel(month: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return month;
  return date.toLocaleDateString("en-ZA", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** YYYY-MM-DD for date-only columns. */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function hasPlan(member: Record<string, any>): boolean {
  if (member.plan && member.plan !== "none") return true;
  return Array.isArray(member.plans) && member.plans.some((plan: string) => plan && plan !== "none");
}

export async function runReminders(
  db: Db,
  opts: { now?: Date; force?: boolean } = {},
): Promise<ReminderResult> {
  const now = opts.now ?? new Date();
  const result: ReminderResult = {
    premium_queued: 0,
    premium_skipped: 0,
    waiting_queued: 0,
    waiting_skipped: 0,
    flushed: { sent: 0, failed: 0 },
  };

  const { data: members } = await db.from("member_profiles")
    .select(
      "id,full_name,phone,plan,plans,grocery_addon,grocery_addon_qty,goat_addon,goat_addon_qty,account_number,status,waiting_period_end",
    )
    .eq("status", "active")
    .limit(2000);
  const active = ((members ?? []) as Record<string, any>[]).filter(hasPlan);

  // --- Premium reminder ----------------------------------------------------
  const reminderDay = Math.min(Math.max(Number(await setting(db, "premium_reminder_day")) || 25, 1), 31);
  const premiumDue = opts.force === true || now.getUTCDate() >= reminderDay;
  const month = monthKey(now);

  if (premiumDue && enabled(await setting(db, "payment_reminders_enabled"))) {
    const { data: payments } = await db.from("payments")
      .select("member_profile_id,status,proof_url,month")
      .eq("month", month)
      .limit(5000);
    const settled = new Set<string>();
    for (const payment of (payments ?? []) as Record<string, any>[]) {
      if (
        payment.proof_url ||
        ["paid", "verified", "pending_review"].includes(String(payment.status ?? ""))
      ) {
        settled.add(String(payment.member_profile_id));
      }
    }

    for (const member of active) {
      if (settled.has(String(member.id))) continue;
      const queued = await queueNotification(db, {
        memberProfileId: member.id,
        template: "premium_reminder",
        params: {
          amount: monthlyPremium(member),
          month: monthLabel(month),
          reference: member.account_number ?? "",
        },
        dedupeKey: `premium:${member.id}:${month}`,
      });
      if (queued.status === "skipped") result.premium_skipped += 1;
      else result.premium_queued += 1;
    }
  }

  // --- Waiting period ended ------------------------------------------------
  if (enabled(await setting(db, "waiting_period_alerts_enabled"))) {
    const today = dayKey(now);
    const windowStart = dayKey(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));

    for (const member of active) {
      const end = member.waiting_period_end ? String(member.waiting_period_end).slice(0, 10) : "";
      if (!end || end > today || end < windowStart) continue;
      const queued = await queueNotification(db, {
        memberProfileId: member.id,
        template: "waiting_period_ended",
        dedupeKey: `waiting:${member.id}:${end}`,
      });
      if (queued.status === "skipped") result.waiting_skipped += 1;
      else result.waiting_queued += 1;
    }
  }

  result.flushed = await processQueue(db, 50);
  return result;
}
