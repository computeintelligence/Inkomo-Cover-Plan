// WhatsApp template registry.
//
// The copy lives in docs/whatsapp/templates.md and is submitted to Meta by
// hand. This file only knows the template names and the order of their body
// parameters, so a caller cannot send a template that was never approved or
// with its placeholders in the wrong order.

export interface TemplateDefinition {
  /** Ordered body parameter keys ({{1}}, {{2}}, …). */
  params: string[];
  /** wa_settings key that switches this template on. */
  setting: string;
}

export const TEMPLATES: Record<string, TemplateDefinition> = {
  premium_reminder: { params: ["first_name", "amount", "month", "reference"], setting: "payment_reminders_enabled" },
  proof_received: { params: ["first_name", "month"], setting: "payment_reminders_enabled" },
  proof_verified: { params: ["first_name", "amount", "month"], setting: "payment_reminders_enabled" },
  proof_rejected: { params: ["first_name", "month"], setting: "payment_reminders_enabled" },
  claim_status_update: { params: ["first_name", "deceased_name", "status"], setting: "claim_updates_enabled" },
  order_ready: { params: ["first_name", "item_name", "branch"], setting: "order_updates_enabled" },
  credit_request_update: { params: ["first_name", "item_name", "status"], setting: "order_updates_enabled" },
  waiting_period_ended: { params: ["first_name"], setting: "payment_reminders_enabled" },
  admin_reply_outside_window: { params: ["first_name", "reply"], setting: "admin_reply_delivery_enabled" },
};

// Free-text copy of each template, mirrored from docs/whatsapp/templates.md.
// Used only as a fallback when Meta reports the template as not approved yet
// (error 132001): the member then gets the same wording as a plain message
// while their 24-hour session is open.
const TEXT_COPY: Record<string, { en: string; zu: string }> = {
  premium_reminder: {
    en: "Hi {first_name}, your Inkomo Cover Plan premium of R{amount} for {month} is due. Pay to FNB account 63139202864 using reference {reference}. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, inkokhelo yakho ye-Inkomo Cover Plan engu-R{amount} ka-{month} isidlule. Khokha ku-akhunti ye-FNB engu-63139202864 usebenzisa inkomba {reference}. Phendula ngo-STOP ukuze uyeke.",
  },
  proof_received: {
    en: "Hi {first_name}, we received your proof of payment for {month}. We will check it and let you know. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, sithole ubufakazi bakho bokukhokha buka-{month}. Sizobuhlola bese sikwazisa. Phendula ngo-STOP ukuze uyeke.",
  },
  proof_verified: {
    en: "Hi {first_name}, your payment of R{amount} for {month} is verified. Thank you. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, inkokhelo yakho engu-R{amount} ka-{month} iqinisekisiwe. Siyabonga. Phendula ngo-STOP ukuze uyeke.",
  },
  proof_rejected: {
    en: "Hi {first_name}, we could not verify your proof of payment for {month}. Please send a clearer proof or contact your branch. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, asikwazanga ukuqinisekisa ubufakazi bakho bokukhokha buka-{month}. Sicela uthumele ubufakazi obucacile noma uxhumane negatsha lakho. Phendula ngo-STOP ukuze uyeke.",
  },
  claim_status_update: {
    en: "Hi {first_name}, your claim for {deceased_name} is now {status}. We will contact you about the next steps. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, isimangalo sakho sika-{deceased_name} manje sithi {status}. Sizoxhumana nawe mayelana nezinyathelo ezilandelayo. Phendula ngo-STOP ukuze uyeke.",
  },
  order_ready: {
    en: "Hi {first_name}, your order {item_name} is ready for collection at {branch} branch. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, i-oda lakho {item_name} lilungele ukulandwa egatsheni lase-{branch}. Phendula ngo-STOP ukuze uyeke.",
  },
  credit_request_update: {
    en: "Hi {first_name}, your cow credit request for {item_name} is now {status}. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, isicelo sakho sesikweletu senkomo sika-{item_name} manje sithi {status}. Phendula ngo-STOP ukuze uyeke.",
  },
  waiting_period_ended: {
    en: "Hi {first_name}, your 6-month waiting period has ended. Your Inkomo Cover Plan benefits are now active. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, isikhathi sakho sokulinda sezinyanga ezi-6 sesiphelile. Izinzuzo zakho ze-Inkomo Cover Plan sezisebenza. Phendula ngo-STOP ukuze uyeke.",
  },
  admin_reply_outside_window: {
    en: "Hi {first_name}, our team replied to your message: {reply}. Reply to continue the conversation. Reply STOP to opt out.",
    zu: "Sawubona {first_name}, ithimba lethu liphendule umyalezo wakho: {reply}. Phendula ukuze uqhubeke nengxoxo. Phendula ngo-STOP ukuze uyeke.",
  },
};

/** Meta's limit for one body parameter. */
const MAX_PARAM = 1024;

export function isKnownTemplate(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(TEMPLATES, name);
}

/**
 * Build the positional parameter array for a template. Missing values become an
 * empty string (Meta rejects a missing parameter); over-long values are cut to
 * Meta's limit so the send never fails on length.
 */
export function buildTemplateParams(
  name: string,
  values: Record<string, unknown>,
): string[] {
  const definition = TEMPLATES[name];
  if (!definition) throw new Error(`unknown template: ${name}`);
  return definition.params.map((key) => {
    const value = values[key];
    const text = value === undefined || value === null ? "" : String(value);
    return text.slice(0, MAX_PARAM);
  });
}

/**
 * Plain-text form of a template, for the fallback send when Meta says the
 * template is not approved yet. Unknown placeholders render as an empty string.
 */
export function buildTemplateText(
  name: string,
  values: Record<string, unknown>,
  language: string,
): string {
  const copy = TEXT_COPY[name];
  if (!copy) return "";
  return copy[language === "zu" ? "zu" : "en"].replace(/\{(\w+)\}/g, (_match, key: string) => {
    const value = values[key];
    return value === undefined || value === null ? "" : String(value);
  });
}

/**
 * Readable form of a template from its positional params, for the wa_messages
 * preview so the admin chat shows the wording instead of "[template:name]".
 */
export function templatePreview(name: string, params: string[], language: string): string {
  const definition = TEMPLATES[name];
  if (!definition) return `[template:${name}]`;
  const values: Record<string, string> = {};
  definition.params.forEach((key, index) => {
    values[key] = params[index] ?? "";
  });
  return buildTemplateText(name, values, language) || `[template:${name}]`;
}

/** Human-readable status for the claim/credit templates. */
export function statusLabel(status: string): string {
  const clean = String(status ?? "").replace(/_/g, " ").trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
}
