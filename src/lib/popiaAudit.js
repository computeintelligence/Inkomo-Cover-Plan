import { db } from "@/api/supabaseClient";

const getDevice = () => {
  try {
    return navigator.userAgent || "unknown";
  } catch {
    return "unknown";
  }
};

/**
 * Records a POPIA audit log entry. Errors are swallowed so audit
 * logging never breaks the primary user flow.
 */
export async function logPopiaAudit({
  action,
  entity_type = "",
  entity_id = "",
  user_email = "",
  user_role = "",
  old_value = null,
  new_value = null,
}) {
  try {
    await db.entities.PopiaAuditLog.create({
      action,
      entity_type,
      entity_id,
      user_email,
      user_role,
      device: getDevice(),
      ip_address: "client",
      old_value: old_value ? JSON.stringify(old_value) : "",
      new_value: new_value ? JSON.stringify(new_value) : "",
    });
  } catch {
    /* audit logging must never break the user flow */
  }
}

/** Fetches the currently active privacy policy version. */
export async function getActivePrivacyPolicy() {
  try {
    const list = await db.entities.PrivacyPolicy.list("-effective_date", 50);
    return list.find((p) => p.is_active) || list[0] || null;
  } catch {
    return null;
  }
}