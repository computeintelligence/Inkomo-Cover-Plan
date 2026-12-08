import { staffAccessToken } from "@/api/supabaseClient";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

/**
 * Call the staff-only WhatsApp function. Fire-and-forget callers pass
 * `silent: true` so a notification problem never blocks the admin action the
 * staff member actually pressed.
 */
export async function whatsappAdmin(action, payload = {}, { silent = false } = {}) {
  try {
    const token = await staffAccessToken();
    if (!token) throw new Error("Staff session required");
    const response = await fetch(`${SUPABASE_URL}/functions/v1/wa-admin`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action, ...payload }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.ok) {
      throw new Error(body?.error || `WhatsApp function failed (${response.status})`);
    }
    return body.data;
  } catch (error) {
    if (!silent) throw error;
    console.warn("whatsapp_admin_call_failed", error?.message);
    return null;
  }
}

/**
 * Send an approved template to one member. Never throws: an admin status change
 * must succeed even when the member is not on WhatsApp or the channel is off.
 */
export function notifyMemberWhatsApp(memberProfileId, template, params, dedupeKey) {
  if (!memberProfileId) return Promise.resolve(null);
  return whatsappAdmin(
    "notify",
    { member_profile_id: memberProfileId, template, params, dedupe_key: dedupeKey },
    { silent: true },
  );
}
