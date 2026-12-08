// WhatsApp conversation state machine (Phase 1 read-only + Phase 2 transactions).
//
// The webhook owns transport and dedupe; this module owns the conversation.
// Facts always come from the Bot API — nothing is inferred or invented here.
// Deps are injected so the flow can be unit tested without Supabase or Meta.
//
// Phase 2 adds: proof-of-payment uploads (photo/PDF), beneficiaries (view, add,
// remove) and a guided claim (details, documents, payout preference, tracking).
// Every sensitive change asks for the last 4 ID digits again before it is saved.

import { callBot, type BotError } from "./botApi.ts";
import {
  EXTENDED_FAMILY_FEE,
  GOAT_ADDON_FEE,
  GROCERY_ADDON_FEE,
  PLANS,
} from "./catalogue.ts";
import type { Outbound } from "./meta.ts";
import {
  type Lang,
  type MenuId,
  branchLabel,
  branchRows,
  claimStatusLabel,
  classifyBranch,
  menuRows,
  normaliseLang,
  paymentTypeLabel,
  payoutLabel,
  proofLabel,
  relationshipLabel,
  relationshipRows,
  statusLabel,
  t,
} from "./i18n.ts";
import { digitsOnly } from "./util.ts";

export interface DbLike {
  // Supabase query builder; kept loose so tests can pass a tiny fake.
  from(table: string): any;
}

export interface MediaInput {
  waId: string;
  mediaId: string;
  mimeType?: string;
  filename?: string;
  kind: "image" | "document";
  folder: "payment-proofs" | "claim-documents";
}

export interface ConversationDeps {
  db: DbLike;
  bot?: typeof callBot;
  send: (waId: string, message: Outbound) => Promise<void>;
  /** Download the WhatsApp media and store it, returning a public URL. */
  saveMedia?: (media: MediaInput) => Promise<string | null>;
  now?: () => Date;
}

export type Inbound =
  | { kind: "text"; text: string; waMessageId: string }
  | { kind: "button"; id: string; title: string; waMessageId: string }
  | { kind: "list"; id: string; title: string; waMessageId: string }
  | {
    kind: "media";
    mediaType: "image" | "document";
    mediaId: string;
    mimeType?: string;
    filename?: string;
    waMessageId: string;
  };

interface SessionRow {
  wa_id: string;
  state: string;
  context: Record<string, any>;
  language: string;
  verified_until: string | null;
  last_inbound_at: string | null;
}

interface LinkRow {
  wa_id: string;
  member_profile_id: string | null;
  language: string;
  opt_in: boolean;
  verified_at: string | null;
  failed_attempts: number;
  locked_until: string | null;
}

interface Settings {
  sessionTtlMinutes: number;
  maxAttempts: number;
  lockMinutes: number;
  officeHours: Record<string, string> | null;
  officePhone: string;
}

interface CoverData {
  member: {
    full_name?: string;
    account_number?: string;
    status?: string;
    waiting_period_end?: string | null;
    branch?: { id?: string; display_name?: string } | null;
    agent_name?: string | null;
    agent_phone?: string | null;
  };
  plans: { name: string; price: number; benefit: string; quantity: number }[];
  addons: { label: string; quantity: number; fee: number }[];
  monthly_total: number;
}

interface PaymentRow {
  month?: string;
  type?: string;
  amount?: number;
  status?: string;
  proof_status?: string;
  cow_proof_status?: string;
}

interface BankInstruction {
  bank: string;
  account_name: string;
  account_number: string;
  reference: string;
  amount: number;
  purpose: string;
}

interface Instructions {
  plan?: BankInstruction;
  cow?: BankInstruction;
}

interface CowShopItem {
  kind: "cow" | "combo";
  id: string;
  name: string;
  price: number;
  branch?: string | null;
  branch_label?: string | null;
  description?: string;
}

interface CowShopData {
  enabled: boolean;
  items: CowShopItem[];
  max_open_orders: number;
}

interface CowOrderRow {
  id: string;
  item_name: string;
  amount: number;
  status: string;
  branch_label?: string | null;
  created_date?: string | null;
}

interface CreditRequestRow {
  id: string;
  item_name: string;
  item_price: number;
  shortfall: number;
  monthly_installment: number;
  status: string;
}

interface SavingsData {
  enabled: boolean;
  account: {
    id: string;
    account_number?: string | null;
    balance: number;
    status: string;
  } | null;
  monthly_amount: number;
  credit_enabled: boolean;
  bank: { bank: string; account_name: string; account_number: string };
  open_requests: CreditRequestRow[];
  recent_requests?: CreditRequestRow[];
  credit_max_open?: number;
}

interface CommunicationPreferences {
  id?: string | null;
  sms: boolean;
  whatsapp: boolean;
  email: boolean;
  telephone: boolean;
  no_marketing: boolean;
}

interface StokvelGroup {
  id: string;
  name: string;
  branch?: string | null;
  branch_label?: string | null;
  combo_name?: string | null;
  combo_price: number;
  monthly_contribution: number;
  is_main_member: boolean;
  paid_total: number;
  paid_months: number;
}

interface StokvelData {
  enabled: boolean;
  groups: StokvelGroup[];
}

interface Policy {
  version: string;
  content: string;
  effective_date?: string;
}

export interface Beneficiary {
  id: string;
  full_name: string;
  relationship: string;
  plan?: string;
  is_extended?: boolean;
  extra_fee?: number;
}

export interface ClaimRow {
  id: string;
  deceased_name: string;
  relationship_to_member?: string | null;
  date_of_death: string;
  status: string;
  waiting_period_flag?: boolean;
  payment_preference?: string | null;
}

export interface ClaimDraft {
  deceased_name: string;
  relationship_to_member: string;
  date_of_death: string;
  death_certificate_url?: string;
  id_document_url?: string;
  payment_preference: "service_provider" | "monetary";
}

export interface ProofContext {
  month: string;
  reference: string;
  plan_amount: number;
  cow_enabled: boolean;
  cow_amount: number;
}

interface ClaimEligibility {
  waiting_period_end: string | null;
  in_waiting_period: boolean;
}

// ---------------------------------------------------------------------------
// Pure helpers (exported for tests)
// ---------------------------------------------------------------------------

export function classifyKeyword(raw: string): "menu" | "help" | "agent" | "stop" | "language" | null {
  const text = String(raw ?? "").trim().toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (/^(menu|imenyu)$/.test(text)) return "menu";
  if (/^(help|usizo|thus?o)$/.test(text)) return "help";
  if (/^(agent|umuntu|human|staff|talk to us|khuluma nathi)$/.test(text)) return "agent";
  if (/^(stop|unsubscribe|yeka|hamba)$/.test(text)) return "stop";
  if (/^(language|ulimi|lang)$/.test(text)) return "language";
  return null;
}

export function classifyLanguageChoice(raw: string): Lang | null {
  const text = String(raw ?? "").trim().toLowerCase();
  if (["english", "eng", "en", "1"].includes(text)) return "en";
  if (["zulu", "isizulu", "zu", "2"].includes(text)) return "zu";
  return null;
}

export function classifyIntent(raw: string): MenuId | null {
  const text = ` ${String(raw ?? "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ")} `;
  const has = (...needles: string[]) => needles.some((needle) => text.includes(` ${needle} `) || text.includes(needle));
  if (has("privacy", "popia", "consent", "ubumfihlo", "policy")) return "privacy";
  if (has("stokvel", "isitokofela")) return "stokvel";
  if (has("saving", "savings", "save", "ukonga", "credit", "loan", "imali")) return "savings";
  if (has("cow", "cows", "inkomo", "cattle", "shop", "buy")) return "cows";
  if (has("claim", "claims", "isimangalo", "death", "funeral")) return "claims";
  if (has("pay", "payment", "payments", "premium", "inkokhelo", "refund")) return "payments";
  if (has("cover", "ikhava", "plan", "plans", "benefit")) return "cover";
  if (has("agent", "human", "person", "umuntu", "staff", "talk", "help", "usizo")) return "agent";
  return null;
}

/** Map a typed relationship word or a rel_* row id to the app's enum value. */
export function classifyRelationship(raw: string): "spouse" | "child" | "parent" | "sibling" | "extended" | null {
  const text = String(raw ?? "").trim().toLowerCase();
  if (text.startsWith("rel_")) {
    const value = text.slice(4);
    return ["spouse", "child", "parent", "sibling", "extended"].includes(value)
      ? (value as "spouse" | "child" | "parent" | "sibling" | "extended")
      : null;
  }
  if (/\b(spouse|wife|husband|umyeni|umkami)\b/.test(text)) return "spouse";
  if (/\b(child|son|daughter|ingane|umntwana)\b/.test(text)) return "child";
  if (/\b(parent|mother|father|mom|dad|umzali|umama|ubaba)\b/.test(text)) return "parent";
  if (/\b(sibling|brother|sister|umfowethu|udadewethu)\b/.test(text)) return "sibling";
  if (/\b(extended|cousin|aunt|uncle|other|umndeni)\b/.test(text)) return "extended";
  return null;
}

/** Map a plan row id, plan id or typed plan name to a plan id ("none" = later). */
export function classifyPlan(raw: string): string | null {
  const text = String(raw ?? "").trim().toLowerCase();
  if (!text) return null;
  if (text === "pl_none" || /^(none|decide later|later|ngquma kamuva)$/.test(text)) return "none";
  const id = text.startsWith("pl_") ? text.slice(3) : text;
  if (Object.prototype.hasOwnProperty.call(PLANS, id)) return id;
  const match = Object.values(PLANS).find((plan) =>
    text.includes(plan.name.toLowerCase()) ||
    plan.name.toLowerCase().includes(text) && text.length >= 6
  );
  return match?.id ?? null;
}

/** Read a yes/no button or typed answer. */
export function parseYesNo(message: Inbound): boolean | null {
  if (message.kind === "button") {
    if (message.id === "addon_yes" || message.id === "ben_ext_yes") return true;
    if (message.id === "addon_no" || message.id === "ben_ext_no") return false;
    return null;
  }
  if (message.kind !== "text") return null;
  const text = message.text.trim().toLowerCase();
  if (/^(yes|yebo|y|ngiyavuma|true)$/.test(text)) return true;
  if (/^(no|cha|n|angivumi|false)$/.test(text)) return false;
  return null;
}

/** Accept YYYY-MM-DD, reject impossible or future dates. */
export function parseIsoDate(raw: string, now: Date = new Date()): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(raw ?? "").trim());
  if (!match) return null;
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  if (Number(match[1]) < 1900) return null;
  if (date.getTime() > now.getTime()) return null;
  return iso;
}

export function money(value: number | null | undefined): string {
  return `R${Number(value ?? 0).toLocaleString("en-ZA")}`;
}

export function formatMonth(month: string | null | undefined): string {
  if (!month) return "";
  if (!/^\d{4}-\d{2}$/.test(month)) return month;
  const date = new Date(`${month}-01T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? month
    : date.toLocaleDateString("en-ZA", { month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
}

export function truncate(value: string, max: number): string {
  const text = String(value ?? "");
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function formatHours(lang: Lang, hours: Record<string, string> | null | undefined): string {
  if (!hours?.start || !hours?.end) return t(lang, "handover_default_hours");
  const days = hours.days ?? "";
  return `${days} ${hours.start}–${hours.end}`.trim();
}

export function formatCover(data: CoverData, lang: Lang): string {
  const lines: string[] = [`*${t(lang, "cover_title")}*`];
  if (!data.plans?.length) lines.push(t(lang, "cover_no_plans"));
  for (const plan of data.plans ?? []) {
    lines.push(
      "",
      `*${plan.name}*${plan.quantity > 1 ? ` ×${plan.quantity}` : ""} — ${money(plan.price)}/mo`,
      `  ${plan.benefit}`,
    );
  }
  if (data.addons?.length) {
    lines.push("", `*${t(lang, "cover_addons")}*`);
    for (const addon of data.addons) {
      lines.push(`• ${addon.label} ×${addon.quantity} — ${money(addon.fee)}/mo`);
    }
  }
  lines.push("", `${t(lang, "cover_status")}: ${statusLabel(lang, data.member?.status)}`);
  if (data.member?.waiting_period_end) {
    const end = new Date(data.member.waiting_period_end);
    lines.push(
      end.getTime() <= Date.now()
        ? t(lang, "cover_waiting_done")
        : t(lang, "cover_waiting", { date: formatDate(data.member.waiting_period_end) }),
    );
  }
  if (data.member?.branch?.display_name) {
    lines.push(t(lang, "cover_branch", { branch: data.member.branch.display_name }));
  }
  if (data.member?.account_number) {
    lines.push(t(lang, "cover_account", { account: data.member.account_number }));
  }
  if (data.member?.agent_name) {
    lines.push(t(lang, "cover_agent", {
      name: data.member.agent_name,
      phone: data.member.agent_phone ?? "",
    }));
  }
  if (data.monthly_total != null) {
    lines.push("", `*${t(lang, "cover_total", { amount: money(data.monthly_total) })}*`);
  }
  return lines.join("\n");
}

export function formatPayments(rows: PaymentRow[], lang: Lang): string {
  if (!rows?.length) return t(lang, "payments_none");
  const lines = [`*${t(lang, "payments_title")}*`];
  for (const row of rows) {
    const proof = row.type === "cow_savings" ? row.cow_proof_status : row.proof_status;
    lines.push(
      `• ${formatMonth(row.month)} — ${paymentTypeLabel(lang, row.type)} — ${money(row.amount)} — ${
        proofLabel(lang, proof)
      }`,
    );
  }
  return lines.join("\n");
}

export function formatInstructions(data: Instructions, lang: Lang): string {
  const blocks: string[] = [`*${t(lang, "instructions_title")}*`];
  for (const [key, instruction] of [["plan", data.plan], ["cow", data.cow]] as const) {
    if (!instruction) continue;
    blocks.push(
      "",
      `*${t(lang, key === "plan" ? "instructions_plan" : "instructions_cow", { bank: instruction.bank })}*`,
      t(lang, "instructions_account_name", { name: instruction.account_name }),
      t(lang, "instructions_account_no", { number: instruction.account_number }),
      t(lang, "instructions_reference", { reference: instruction.reference }),
      t(lang, "instructions_amount", { amount: money(instruction.amount) }),
      t(lang, "instructions_note", { reference: instruction.reference }),
    );
  }
  if (blocks.length === 1) return t(lang, "instructions_none");
  return blocks.join("\n");
}

export function formatCowShop(data: CowShopData, lang: Lang): string {
  if (!data?.items?.length) return t(lang, "cows_none");
  const lines = [`*${t(lang, "cows_title")}*`];
  for (const item of data.items.slice(0, 10)) {
    const branch = item.branch_label ? ` — ${item.branch_label}` : "";
    lines.push(`• ${item.name} — ${money(item.price)}${branch}`);
  }
  if (data.items.length > 10) lines.push(t(lang, "and_more", { count: data.items.length - 10 }));
  lines.push("", t(lang, "cows_note"));
  return lines.join("\n");
}

export function orderStatusLabel(lang: Lang, status: string | null | undefined): string {
  switch (status) {
    case "pending":
      return t(lang, "order_status_pending");
    case "confirmed":
      return t(lang, "order_status_confirmed");
    case "ready_for_collection":
      return t(lang, "order_status_ready_for_collection");
    case "collected":
      return t(lang, "order_status_collected");
    case "cancelled":
      return t(lang, "order_status_cancelled");
    default:
      return status ?? "";
  }
}

export function formatCowOrders(rows: CowOrderRow[], lang: Lang): string {
  if (!rows?.length) return t(lang, "cows_orders_none");
  const lines = [`*${t(lang, "cows_orders_title")}*`];
  for (const row of rows.slice(0, 6)) {
    lines.push(t(lang, "cows_orders_line", {
      item: row.item_name,
      amount: money(row.amount),
      status: orderStatusLabel(lang, row.status),
    }));
  }
  return lines.join("\n");
}

const PREFERENCE_CHANNELS = ["sms", "whatsapp", "email", "telephone", "no_marketing"] as const;
type PreferenceChannel = typeof PREFERENCE_CHANNELS[number];

function preferenceLabel(lang: Lang, channel: PreferenceChannel): string {
  switch (channel) {
    case "sms":
      return t(lang, "privacy_channel_sms");
    case "whatsapp":
      return t(lang, "privacy_channel_whatsapp");
    case "email":
      return t(lang, "privacy_channel_email");
    case "telephone":
      return t(lang, "privacy_channel_telephone");
    default:
      return t(lang, "privacy_channel_marketing");
  }
}

/** Marketing is opt-out: `no_marketing = true` reads as "off". */
function preferenceIsOn(prefs: CommunicationPreferences, channel: PreferenceChannel): boolean {
  if (channel === "no_marketing") return !prefs.no_marketing;
  return prefs[channel] !== false;
}

export function formatPrivacyPrefs(prefs: CommunicationPreferences, lang: Lang): string {
  const lines = [`*${t(lang, "privacy_prefs_title")}*`];
  for (const channel of PREFERENCE_CHANNELS) {
    lines.push(t(lang, "privacy_prefs_line", {
      channel: preferenceLabel(lang, channel),
      state: t(lang, preferenceIsOn(prefs, channel) ? "privacy_on" : "privacy_off"),
    }));
  }
  return lines.join("\n");
}

export function formatSavings(data: SavingsData, lang: Lang): string {
  const lines = [`*${t(lang, "savings_title")}*`];
  if (data?.account) {
    lines.push(t(lang, "savings_balance", { amount: money(data.account.balance) }));
    lines.push(t(lang, "savings_status", { status: statusLabel(lang, data.account.status) }));
    if (data.account.account_number) {
      lines.push(t(lang, "cover_account", { account: data.account.account_number }));
    }
  } else {
    lines.push(t(lang, "savings_none"));
  }
  lines.push(t(lang, "savings_monthly", { amount: money(data?.monthly_amount ?? 0) }));
  lines.push(
    data?.credit_enabled
      ? t(lang, "savings_credit_on")
      : t(lang, "savings_credit_off"),
  );
  const requests = data?.recent_requests ?? data?.open_requests ?? [];
  if (requests.length) {
    lines.push("", `*${t(lang, "savings_recent_requests")}*`);
    for (const request of requests.slice(0, 3)) {
      lines.push(t(lang, "savings_request_line", {
        item: request.item_name,
        amount: money(request.shortfall),
        status: statusLabel(lang, request.status),
      }));
    }
  }
  if (data?.bank) {
    lines.push("", t(lang, "savings_bank", {
      bank: data.bank.bank,
      number: data.bank.account_number,
    }));
  }
  lines.push("", t(lang, "savings_note"));
  return lines.join("\n");
}

export function formatStokvel(data: StokvelData, lang: Lang): string {
  if (!data?.groups?.length) return t(lang, "stokvel_none");
  const lines = [`*${t(lang, "stokvel_title")}*`];
  for (const group of data.groups.slice(0, 5)) {
    const branch = group.branch_label ? ` (${group.branch_label})` : "";
    lines.push("", `*${group.name}*${branch}`);
    if (group.combo_name) {
      lines.push(t(lang, "stokvel_target", {
        combo: group.combo_name,
        amount: money(group.combo_price),
      }));
    }
    lines.push(t(lang, "stokvel_monthly", { amount: money(group.monthly_contribution) }));
    lines.push(t(lang, "stokvel_paid", {
      amount: money(group.paid_total),
      months: group.paid_months,
    }));
  }
  lines.push("", t(lang, "stokvel_note"));
  return lines.join("\n");
}

export function formatBeneficiaries(rows: Beneficiary[], lang: Lang): string {
  if (!rows?.length) return t(lang, "ben_none");
  const lines = [`*${t(lang, "ben_title")}*`];
  for (const row of rows) {
    const extra = Number(row.extra_fee) > 0 ? t(lang, "ben_extra_fee", { fee: money(row.extra_fee) }) : "";
    lines.push(`• ${row.full_name} — ${relationshipLabel(lang, row.relationship)}${extra}`);
  }
  return lines.join("\n");
}

export function formatClaims(rows: ClaimRow[], lang: Lang): string {
  if (!rows?.length) return t(lang, "claims_none");
  const lines = [`*${t(lang, "claims_title")}*`];
  for (const row of rows.slice(0, 5)) {
    const flag = row.waiting_period_flag ? " ⚠" : "";
    lines.push(
      `• ${row.deceased_name} — ${claimStatusLabel(lang, row.status)}${flag} — ${formatDate(row.date_of_death)}`,
    );
  }
  if (rows.length > 5) lines.push(t(lang, "and_more", { count: rows.length - 5 }));
  return lines.join("\n");
}

export function formatClaimSummary(claim: ClaimDraft, lang: Lang): string {
  return t(lang, "claim_confirm", {
    name: claim.deceased_name,
    relationship: relationshipLabel(lang, claim.relationship_to_member),
    date: formatDate(claim.date_of_death),
    payout: payoutLabel(lang, claim.payment_preference),
  });
}

/** Short human reference from a UUID, e.g. WC-4F9A21. */
export function claimReference(id: string | null | undefined): string {
  const compact = String(id ?? "").replace(/-/g, "").toUpperCase();
  return compact ? `WC-${compact.slice(-6)}` : "";
}

// ---------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------

export async function handleInbound(
  waId: string,
  inbound: Inbound,
  deps: ConversationDeps,
): Promise<void> {
  const bot = deps.bot ?? callBot;
  const now = deps.now ? deps.now() : new Date();
  const nowIso = now.toISOString();
  const settings = await loadSettings(deps.db);

  const session = await loadSession(deps.db, waId, nowIso);
  let link = await loadLink(deps.db, waId);
  let lang = normaliseLang(session.language);
  let state = session.state || "new";
  let ctx: Record<string, any> = { ...(session.context ?? {}) };
  let verifiedUntil = session.verified_until;

  const wasVerified = !!verifiedUntil && new Date(verifiedUntil) > now;
  if (wasVerified) {
    verifiedUntil = new Date(now.getTime() + settings.sessionTtlMinutes * 60_000).toISOString();
  }

  const send = async (message: Outbound) => {
    try {
      await deps.send(waId, message);
    } catch (error) {
      // A transport failure must not abort the flow or leave the session unsaved.
      console.error("wa_send_failed", (error as Error)?.message);
    }
  };
  const text = (body: string) => send({ type: "text", body });
  const isVerified = () => !!verifiedUntil && new Date(verifiedUntil) > now;

  const save = async (
    patch: Partial<{ state: string; context: Record<string, any>; language: string; verified_until: string | null }> = {},
  ) => {
    if (patch.state !== undefined) state = patch.state;
    if (patch.context !== undefined) ctx = patch.context;
    if (patch.language !== undefined) lang = normaliseLang(patch.language);
    if (patch.verified_until !== undefined) verifiedUntil = patch.verified_until;
    try {
      await deps.db.from("wa_sessions").update({
        state,
        context: ctx,
        language: lang,
        verified_until: verifiedUntil,
        last_inbound_at: nowIso,
        updated_at: nowIso,
      }).eq("wa_id", waId);
    } catch (error) {
      console.error("wa_session_save_failed", (error as Error)?.message);
    }
  };

  /** Drop in-progress transaction data but keep the member identity. */
  const clearFlow = () => {
    for (const key of ["ben", "ben_list", "claim", "pending", "proof", "eligibility"]) delete ctx[key];
  };

  const notMemberText = () =>
    t(lang, "not_member") +
    (settings.officePhone ? `\n\n${t(lang, "not_member_office", { phone: settings.officePhone })}` : "");

  const sendLanguage = async (changing = false) => {
    await send({
      type: "buttons",
      body: changing ? t(lang, "choose_language") : `${t(lang, "greeting")}\n\n${t(lang, "choose_language")}`,
      buttons: [
        { id: "lang_en", title: "English" },
        { id: "lang_zu", title: "isiZulu" },
      ],
    });
  };

  const sendVerifyPrompt = async () => {
    if (link?.locked_until && new Date(link.locked_until) > now) {
      await text(t(lang, "verify_locked", { minutes: minutesUntil(link.locked_until, now) }));
      return;
    }
    await text(t(lang, "verify_prompt"));
  };

  const sendMenu = async () => {
    clearFlow();
    await save({ state: "menu", context: ctx });
    await send({
      type: "list",
      body: t(lang, "menu_title"),
      button: t(lang, "menu_button"),
      rows: menuRows(lang),
    });
  };

  const sendConsent = async () => {
    const policy = await bot<Policy>("getPrivacyPolicy", {}).catch(() => null);
    if (!policy?.content) {
      // Never collect consent without being able to show the policy.
      await text(t(lang, "generic_error"));
      return;
    }
    if (policy.version) ctx.policy_version = policy.version;
    await save({ state: "consent", context: ctx });
    await text(t(lang, "consent_intro"));
    await text(`${t(lang, "policy_intro", { version: policy.version })}\n\n${truncate(policy.content, 2800)}`);
    await send({
      type: "buttons",
      body: t(lang, "consent_question"),
      buttons: [
        { id: "consent_accept", title: t(lang, "consent_accept") },
        { id: "consent_decline", title: t(lang, "consent_decline") },
      ],
    });
  };

  const findAndLink = async (): Promise<boolean> => {
    const found = await bot<{ member?: { id: string; full_name?: string } | null }>("findMemberByPhone", {
      wa_id: waId,
    });
    if (!found?.member?.id) return false;
    const previous = await loadLink(deps.db, waId);
    const patch: Record<string, unknown> = {
      wa_id: waId,
      member_profile_id: found.member.id,
      language: lang,
    };
    // A number that was linked to a different member (or unlinked) must consent
    // and verify again.
    if (previous?.member_profile_id !== found.member.id) {
      patch.opt_in = false;
      patch.verified_at = null;
      patch.failed_attempts = 0;
      patch.locked_until = null;
    }
    try {
      await deps.db.from("wa_links").upsert(patch, { onConflict: "wa_id" });
    } catch (error) {
      console.error("wa_link_upsert_failed", (error as Error)?.message);
    }
    ctx.member_profile_id = found.member.id;
    ctx.member_name = found.member.full_name ?? "";
    link = await loadLink(deps.db, waId);
    return true;
  };

  const startOnboarding = async () => {
    if (!link?.member_profile_id) {
      let found = false;
      try {
        found = await findAndLink();
      } catch (error) {
        console.error("wa_find_member_failed", (error as Error)?.message);
        await text(t(lang, "generic_error"));
        return;
      }
      if (!found) {
        await save({ state: "welcome", context: ctx });
        await sendWelcome();
        return;
      }
    }
    await save({ state: "language", context: ctx });
    await sendLanguage();
  };

  const gate = async () => {
    link = await loadLink(deps.db, waId);
    if (!link?.member_profile_id) {
      await startOnboarding();
      return;
    }
    if (!link.opt_in) {
      await sendConsent();
      return;
    }
    if (!isVerified()) {
      await save({ state: "verify", context: ctx });
      await sendVerifyPrompt();
      return;
    }
    await sendMenu();
  };

  const handleStop = async () => {
    await bot("withdrawConsent", { wa_id: waId, reason: "stop" }).catch(() => null);
    try {
      await deps.db.from("wa_links").update({ opt_in: false }).eq("wa_id", waId);
    } catch (error) {
      console.error("wa_link_optout_failed", (error as Error)?.message);
    }
    await save({ state: "declined", context: ctx });
    await text(t(lang, "stop_confirmed"));
  };

  const handleHandover = async (message: Inbound) => {
    if (!link?.member_profile_id) {
      await sendWelcome();
      return;
    }
    const content = message.kind === "text" && message.text.trim()
      ? message.text.trim()
      : "Member requested a human agent from WhatsApp.";
    const result = await bot<{
      office_hours?: Record<string, string> | null;
      branch?: { display_name?: string; phone?: string } | null;
    }>("sendMessageToAdmin", { wa_id: waId, content }).catch(() => null);
    if (!result) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    const hours = formatHours(lang, result.office_hours ?? settings.officeHours);
    await text(t(lang, "handover_recorded", { hours }));
    if (result?.branch?.display_name) {
      await text(t(lang, "handover_branch", {
        branch: result.branch.display_name,
        phone: result.branch.phone ?? "",
      }));
    }
    await sendMenu();
  };

  // --- Registration for new members ---------------------------------------
  //
  // A number that matches no member profile is not a dead end: it gets a menu
  // (register / already a member / office contact) and the registration flow
  // collects the same facts the member portal's sign-up does — full name, SA ID
  // number, branch and POPIA consent — and creates a pending profile.

  const sendWelcome = async () => {
    await send({
      type: "buttons",
      body: `${t(lang, "welcome_title")}\n\n${t(lang, "welcome_body")}`,
      buttons: [
        { id: "reg_start", title: t(lang, "welcome_register") },
        { id: "reg_existing", title: t(lang, "welcome_existing") },
        { id: "reg_contact", title: t(lang, "welcome_contact") },
      ],
    });
  };

  const startRegistration = async () => {
    ctx = {};
    await save({ state: "reg_name", context: ctx });
    await text(t(lang, "reg_name_prompt"));
  };

  const sendBranchChoices = async () => {
    await save({ state: "reg_branch", context: ctx });
    await send({
      type: "list",
      body: t(lang, "reg_branch_prompt"),
      button: t(lang, "menu_button"),
      rows: branchRows(),
    });
  };

  const sendRegisterConsent = async () => {
    const policy = await bot<Policy>("getPrivacyPolicy", {}).catch(() => null);
    if (!policy?.content) {
      // Never collect consent without being able to show the policy.
      await text(t(lang, "generic_error"));
      return;
    }
    if (policy.version) ctx.policy_version = policy.version;
    await save({ state: "reg_consent", context: ctx });
    await text(t(lang, "reg_consent_intro"));
    await text(`${t(lang, "policy_intro", { version: policy.version })}\n\n${truncate(policy.content, 2800)}`);
    await send({
      type: "buttons",
      body: t(lang, "consent_question"),
      buttons: [
        { id: "consent_accept", title: t(lang, "consent_accept") },
        { id: "consent_decline", title: t(lang, "consent_decline") },
      ],
    });
  };

  const completeRegistration = async () => {
    const fullName = String(ctx.reg_name ?? "").trim();
    const idNumber = String(ctx.reg_id ?? "");
    const branch = String(ctx.reg_branch ?? "");

    const result = await bot<{
      member_id: string;
      account_number?: string | null;
      full_name?: string;
      branch?: string;
      plan?: string;
      plan_name?: string | null;
      monthly_total?: number;
      already_registered?: boolean;
    }>("registerMember", {
      wa_id: waId,
      full_name: fullName,
      id_number: idNumber,
      branch,
      language: lang,
      policy_version: ctx.policy_version ?? null,
      plan: ctx.reg_plan ?? "none",
      grocery_addon_qty: Number(ctx.reg_grocery_qty) || 0,
      goat_addon_qty: Number(ctx.reg_goat_qty) || 0,
    }).catch((error) => error as BotError);

    if (result instanceof Error) {
      const code = (result as BotError).code;
      if (code === "id_number_registered") {
        // The ID is already on another profile: staff must resolve it.
        await text(t(lang, "verify_unavailable"));
        await save({ state: "welcome", context: {} });
        await sendWelcome();
        return;
      }
      console.error("wa_register_failed", code ?? result.message);
      await text(t(lang, "reg_failed"));
      await save({ state: "welcome", context: {} });
      await sendWelcome();
      return;
    }

    if (result.already_registered) {
      await text(t(lang, "reg_exists"));
      await gate();
      return;
    }

    ctx = { member_profile_id: result.member_id, member_name: result.full_name ?? fullName };
    link = await loadLink(deps.db, waId);
    await save({
      state: "menu",
      context: ctx,
      verified_until: new Date(now.getTime() + settings.sessionTtlMinutes * 60_000).toISOString(),
    });
    await text(t(lang, "reg_done", {
      name: ctx.member_name,
      account: result.account_number ?? "—",
      branch: branchLabel(result.branch ?? branch),
    }));
    if (result.plan_name) {
      await text(t(lang, "reg_plan_line", {
        plan: result.plan_name,
        amount: money(Number(result.monthly_total) || 0),
      }));
    }
    await sendMenu();
  };

  const handleWelcome = async (message: Inbound) => {
    const id = message.kind === "button" || message.kind === "list" ? message.id : null;
    if (id === "reg_start") {
      await startRegistration();
      return;
    }
    if (id === "reg_existing") {
      await text(t(lang, "welcome_existing_body"));
      return;
    }
    if (id === "reg_contact") {
      if (settings.officePhone) {
        await text(t(lang, "welcome_office", {
          phone: settings.officePhone,
          hours: formatHours(lang, settings.officeHours),
        }));
      } else {
        await text(notMemberText());
      }
      return;
    }
    await sendWelcome();
  };

  const handleRegisterName = async (message: Inbound) => {
    if (message.kind !== "text") {
      await text(t(lang, "reg_name_prompt"));
      return;
    }
    const name = message.text.trim().replace(/\s+/g, " ");
    if (name.length < 3 || name.length > 80 || !/\p{L}/u.test(name)) {
      await text(t(lang, "reg_name_invalid"));
      return;
    }
    ctx.reg_name = name;
    await save({ state: "reg_id", context: ctx });
    await text(t(lang, "reg_id_prompt", { name: name.split(" ")[0] }));
  };

  const handleRegisterId = async (message: Inbound) => {
    const firstName = String(ctx.reg_name ?? "").split(" ")[0];
    if (message.kind !== "text") {
      await text(t(lang, "reg_id_prompt", { name: firstName }));
      return;
    }
    const digits = digitsOnly(message.text);
    if (digits.length !== 13) {
      await text(t(lang, "reg_id_invalid"));
      return;
    }
    ctx.reg_id = digits;
    await sendBranchChoices();
  };

  const handleRegisterBranch = async (message: Inbound) => {
    const id = message.kind === "list" || message.kind === "button" ? message.id : null;
    const branch = id?.startsWith("br_")
      ? id.slice(3)
      : message.kind === "text"
      ? classifyBranch(message.text)
      : null;
    if (!branch) {
      await sendBranchChoices();
      return;
    }
    ctx.reg_branch = branch;
    await sendPlanChoices();
  };

  // --- Registration: plan and add-ons -------------------------------------
  //
  // The member picks a plan from the app's own definitions and is only asked
  // about add-ons that plan does not already include.

  const sendPlanChoices = async () => {
    await save({ state: "reg_plan", context: ctx });
    const rows = Object.values(PLANS).map((plan) => ({
      id: `pl_${plan.id}`,
      title: truncate(plan.name, 24),
      description: truncate(t(lang, "reg_plan_desc", {
        amount: money(plan.price),
        members: plan.members,
      }), 72),
    }));
    rows.push({
      id: "pl_none",
      title: t(lang, "reg_plan_none"),
      description: truncate(t(lang, "reg_plan_none_desc"), 72),
    });
    await send({
      type: "list",
      body: t(lang, "reg_plan_prompt"),
      button: t(lang, "menu_button"),
      rows,
    });
  };

  const handleRegisterPlan = async (message: Inbound) => {
    const raw = message.kind === "list" || message.kind === "button"
      ? message.id
      : message.kind === "text"
      ? message.text
      : "";
    const planId = classifyPlan(raw);
    if (!planId) {
      await sendPlanChoices();
      return;
    }
    ctx.reg_plan = planId;
    await askGroceryAddon();
  };

  const askGroceryAddon = async () => {
    const planId = String(ctx.reg_plan ?? "none");
    const includesGrocery = planId === "plan_4" || planId === "pack_pensioner";
    if (planId === "none" || includesGrocery) {
      await askGoatAddon();
      return;
    }
    await save({ state: "reg_grocery", context: ctx });
    await send({
      type: "buttons",
      body: t(lang, "reg_grocery_prompt", { fee: money(GROCERY_ADDON_FEE) }),
      buttons: [
        { id: "addon_yes", title: t(lang, "ben_yes") },
        { id: "addon_no", title: t(lang, "ben_no") },
      ],
    });
  };

  const handleRegisterGrocery = async (message: Inbound) => {
    const answer = parseYesNo(message);
    if (answer === null) {
      await askGroceryAddon();
      return;
    }
    ctx.reg_grocery_qty = answer ? 1 : 0;
    await askGoatAddon();
  };

  const askGoatAddon = async () => {
    const planId = String(ctx.reg_plan ?? "none");
    const includesGoat = planId === "plan_5" || planId === "pack_pensioner";
    if (planId === "none" || includesGoat) {
      await sendRegisterConsent();
      return;
    }
    await save({ state: "reg_goat", context: ctx });
    await send({
      type: "buttons",
      body: t(lang, "reg_goat_prompt", { fee: money(GOAT_ADDON_FEE) }),
      buttons: [
        { id: "addon_yes", title: t(lang, "ben_yes") },
        { id: "addon_no", title: t(lang, "ben_no") },
      ],
    });
  };

  const handleRegisterGoat = async (message: Inbound) => {
    const answer = parseYesNo(message);
    if (answer === null) {
      await askGoatAddon();
      return;
    }
    ctx.reg_goat_qty = answer ? 1 : 0;
    await sendRegisterConsent();
  };

  const handleRegisterConsent = async (message: Inbound) => {
    const choice = message.kind === "button"
      ? message.id
      : message.kind === "text"
      ? message.text.trim().toLowerCase()
      : "";
    const accepted = choice === "consent_accept" ||
      ["yes", "yebo", "ngiyavuma", "accept", "i agree"].includes(choice);
    const declined = choice === "consent_decline" ||
      ["no", "cha", "angivumi", "decline"].includes(choice);

    if (accepted) {
      await completeRegistration();
      return;
    }
    if (declined) {
      await save({ state: "welcome", context: {} });
      await text(t(lang, "reg_declined"));
      return;
    }
    await send({
      type: "buttons",
      body: t(lang, "consent_question"),
      buttons: [
        { id: "consent_accept", title: t(lang, "consent_accept") },
        { id: "consent_decline", title: t(lang, "consent_decline") },
      ],
    });
  };

  const showCover = async () => {
    const data = await bot<CoverData>("getCover", { wa_id: waId }).catch(() => null);
    if (!data) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    await save({ state: "cover", context: ctx });
    await text(formatCover(data, lang));
    await send({
      type: "buttons",
      body: t(lang, "menu_title"),
      buttons: [
        { id: "cover_beneficiaries", title: t(lang, "cover_beneficiaries_btn") },
        { id: "menu", title: t(lang, "payments_back_button") },
      ],
    });
  };

  const showPayments = async () => {
    const rows = await bot<PaymentRow[]>("getPaymentHistory", { wa_id: waId, limit: 6 }).catch(() => null);
    if (!rows) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    await save({ state: "payments", context: ctx });
    await send({
      type: "buttons",
      body: formatPayments(rows, lang),
      buttons: [
        { id: "pay_instructions", title: t(lang, "payments_pay_button") },
        { id: "pay_proof", title: t(lang, "payments_proof_button") },
        { id: "menu", title: t(lang, "payments_back_button") },
      ],
    });
  };

  const showInstructions = async () => {
    const data = await bot<Instructions>("getPaymentInstructions", { wa_id: waId }).catch(() => null);
    if (!data) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    await text(formatInstructions(data, lang));
    await sendMenu();
  };

  // --- Phase 3: cow shop, savings and stokvel (read-only) -----------------

  const channelErrorText = (error: unknown): string => {
    const code = (error as BotError)?.code;
    if (
      code === "cow_shop_disabled" || code === "savings_disabled" ||
      code === "stokvel_disabled"
    ) {
      return t(lang, "channel_disabled");
    }
    return t(lang, "generic_error");
  };

  const showCowShop = async () => {
    try {
      const data = await bot<CowShopData>("getCowShopCatalogue", { wa_id: waId });
      ctx.shop = data;
      await save({ state: "cows", context: ctx });
      const buttons = [];
      if (data.items?.length) buttons.push({ id: "cow_order", title: t(lang, "cows_order_btn") });
      buttons.push({ id: "cow_orders", title: t(lang, "cows_orders_btn") });
      buttons.push({ id: "menu", title: t(lang, "payments_back_button") });
      await send({ type: "buttons", body: formatCowShop(data, lang), buttons });
    } catch (error) {
      await text(channelErrorText(error));
      await sendMenu();
    }
  };

  const showCowOrders = async () => {
    const rows = await bot<CowOrderRow[]>("getCowOrders", { wa_id: waId }).catch(() => null);
    if (!rows) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    await text(formatCowOrders(rows, lang));
    await sendMenu();
  };

  const startCowOrder = async () => {
    const shop = ctx.shop as CowShopData | undefined;
    if (!shop?.items?.length) {
      await text(t(lang, "cows_none"));
      await sendMenu();
      return;
    }
    await save({ state: "cow_order_pick", context: ctx });
    await send({
      type: "list",
      body: t(lang, "cows_order_pick"),
      button: t(lang, "cows_order_btn"),
      rows: shop.items.slice(0, 10).map((item) => ({
        id: `ord_${item.kind}_${item.id}`,
        title: truncate(item.name, 24),
        description: truncate(
          `${money(item.price)}${item.branch_label ? ` — ${item.branch_label}` : ""}`,
          72,
        ),
      })),
    });
  };

  const handleCowOrderPick = async (message: Inbound) => {
    const id = message.kind === "list" || message.kind === "button" ? message.id : null;
    const match = id?.startsWith("ord_") ? /^ord_(cow|combo)_(.+)$/.exec(id) : null;
    const shop = ctx.shop as CowShopData | undefined;
    const item = match
      ? shop?.items.find((row) => row.kind === match[1] && row.id === match[2])
      : null;
    if (!match || !item) {
      await startCowOrder();
      return;
    }
    ctx.order = { kind: match[1], id: item.id, name: item.name, price: item.price };
    await save({ state: "cow_order_confirm", context: ctx });
    await send({
      type: "buttons",
      body: t(lang, "cows_order_confirm", { item: item.name, amount: money(item.price) }),
      buttons: [
        { id: "cow_order_yes", title: t(lang, "cows_order_yes") },
        { id: "cow_order_no", title: t(lang, "credit_cancel_btn") },
      ],
    });
  };

  const executeCowOrder = async () => {
    const order = ctx.order as { kind: string; id: string; name: string; price: number } | undefined;
    if (!order) {
      await sendMenu();
      return;
    }
    const result = await bot<{
      item_name: string;
      amount: number;
      branch_label?: string | null;
      reference: string;
    }>("createCowOrder", {
      wa_id: waId,
      item_kind: order.kind,
      item_id: order.id,
    }).catch((error) => error as BotError);

    if (result instanceof Error) {
      const code = (result as BotError).code;
      if (code === "order_limit_reached") {
        const shop = ctx.shop as CowShopData | undefined;
        await text(t(lang, "cows_order_limit", { count: shop?.max_open_orders ?? 1 }));
      } else if (code === "item_unavailable") {
        await text(t(lang, "cows_order_unavailable"));
      } else {
        await text(channelErrorText(result));
      }
      await sendMenu();
      return;
    }

    await text(t(lang, "cows_order_done", {
      item: result.item_name,
      amount: money(result.amount),
      reference: result.reference,
      branch: result.branch_label ?? "—",
    }));
    await sendMenu();
  };

  const showSavings = async () => {
    try {
      const data = await bot<SavingsData>("getSavingsSummary", { wa_id: waId });
      ctx.savings = data;
      await save({ state: "savings", context: ctx });
      const buttons = [];
      if (data.credit_enabled) buttons.push({ id: "sav_credit", title: t(lang, "savings_credit_btn") });
      buttons.push({ id: "sav_proof", title: t(lang, "savings_proof_btn") });
      buttons.push({ id: "menu", title: t(lang, "payments_back_button") });
      await send({ type: "buttons", body: formatSavings(data, lang), buttons });
    } catch (error) {
      await text(channelErrorText(error));
      await sendMenu();
    }
  };

  const startCreditRequest = async () => {
    const savings = ctx.savings as SavingsData | undefined;
    if (!savings?.account) {
      await text(t(lang, "credit_no_account"));
      await sendMenu();
      return;
    }
    if (!savings.credit_enabled) {
      await text(t(lang, "credit_disabled"));
      await sendMenu();
      return;
    }
    const shop = await bot<CowShopData>("getCowShopCatalogue", { wa_id: waId }).catch(() => null);
    if (!shop?.items?.length) {
      await text(channelErrorText(null));
      await sendMenu();
      return;
    }
    ctx.credit = { balance: savings.account.balance, account_id: savings.account.id, items: shop.items };
    await save({ state: "credit_pick", context: ctx });
    await send({
      type: "list",
      body: t(lang, "credit_pick"),
      button: t(lang, "savings_credit_btn"),
      rows: shop.items.slice(0, 10).map((item) => ({
        id: `cr_${item.kind}_${item.id}`,
        title: truncate(item.name, 24),
        description: truncate(money(item.price), 72),
      })),
    });
  };

  const handleCreditPick = async (message: Inbound) => {
    const id = message.kind === "list" || message.kind === "button" ? message.id : null;
    const match = id?.startsWith("cr_") ? /^cr_(cow|combo)_(.+)$/.exec(id) : null;
    const credit = ctx.credit as { balance: number; account_id: string; items: CowShopItem[] } | undefined;
    const item = match
      ? credit?.items.find((row) => row.kind === match[1] && row.id === match[2])
      : null;
    if (!match || !item || !credit) {
      await startCreditRequest();
      return;
    }
    const shortfall = Math.max(0, item.price - credit.balance);
    ctx.credit = {
      ...credit,
      kind: match[1],
      id: item.id,
      name: item.name,
      price: item.price,
      shortfall,
      installment: 0,
    };
    await text(t(lang, "credit_summary", {
      item: item.name,
      price: money(item.price),
      savings: money(credit.balance),
      shortfall: money(shortfall),
    }));
    if (shortfall <= 0) {
      await text(t(lang, "credit_covered"));
      await askCreditReason();
      return;
    }
    await save({ state: "credit_installment", context: ctx });
    await text(t(lang, "credit_installment_prompt"));
  };

  const handleCreditInstallment = async (message: Inbound) => {
    const amount = message.kind === "text" ? Number(String(message.text).replace(/[^\d.]/g, "")) : NaN;
    if (!Number.isFinite(amount) || amount <= 0) {
      await text(t(lang, "credit_installment_invalid"));
      return;
    }
    ctx.credit = { ...(ctx.credit ?? {}), installment: Math.round(amount * 100) / 100 };
    await askCreditReason();
  };

  const askCreditReason = async () => {
    await save({ state: "credit_reason", context: ctx });
    await text(t(lang, "credit_reason_prompt"));
  };

  const handleCreditReason = async (message: Inbound) => {
    const reason = message.kind === "text" ? message.text.trim().slice(0, 500) : "";
    if (reason.length < 3) {
      await text(t(lang, "credit_reason_invalid"));
      return;
    }
    ctx.credit = { ...(ctx.credit ?? {}), reason };
    await save({ state: "credit_confirm", context: ctx });
    const credit = ctx.credit as {
      name: string;
      price: number;
      balance: number;
      shortfall: number;
      installment: number;
      reason: string;
    };
    await send({
      type: "buttons",
      body: t(lang, "credit_confirm", {
        item: credit.name,
        price: money(credit.price),
        savings: money(credit.balance),
        shortfall: money(credit.shortfall),
        installment: money(credit.installment),
        reason: credit.reason,
      }),
      buttons: [
        { id: "credit_submit", title: t(lang, "credit_submit_btn") },
        { id: "credit_cancel", title: t(lang, "credit_cancel_btn") },
      ],
    });
  };

  const executeCreditRequest = async () => {
    const credit = ctx.credit as {
      kind?: string;
      id?: string;
      reason?: string;
      installment?: number;
    } | undefined;
    if (!credit?.kind || !credit?.id) {
      await sendMenu();
      return;
    }
    const result = await bot<{
      item_name: string;
      item_price: number;
      shortfall: number;
      monthly_installment: number;
      reference: string;
    }>("createCowCreditRequest", {
      wa_id: waId,
      item_kind: credit.kind,
      item_id: credit.id,
      monthly_installment: credit.installment ?? 0,
      reason: credit.reason ?? "",
    }).catch((error) => error as BotError);

    if (result instanceof Error) {
      const code = (result as BotError).code;
      if (code === "credit_limit_reached") await text(t(lang, "credit_limit"));
      else if (code === "savings_account_required") await text(t(lang, "credit_no_account"));
      else if (code === "credit_disabled" || code === "savings_disabled") await text(t(lang, "credit_disabled"));
      else if (code === "item_unavailable") await text(t(lang, "cows_order_unavailable"));
      else await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }

    await text(t(lang, "credit_done", { reference: result.reference }));
    await sendMenu();
  };

  const showStokvel = async () => {
    try {
      const data = await bot<StokvelData>("getStokvelSummary", { wa_id: waId });
      await text(formatStokvel(data, lang));
    } catch (error) {
      await text(channelErrorText(error));
    }
    await sendMenu();
  };

  // --- Phase 5: privacy self-service --------------------------------------

  const showPrivacy = async () => {
    const policy = await bot<Policy>("getPrivacyPolicy", {}).catch(() => null);
    if (!policy?.content) {
      await text(t(lang, "privacy_missing"));
      await sendMenu();
      return;
    }
    ctx.policy_version = policy.version;
    await save({ state: "privacy", context: ctx });
    await send({
      type: "list",
      body: `${t(lang, "privacy_title", { version: policy.version })}\n\n${t(lang, "privacy_menu_body")}`,
      button: t(lang, "menu_button"),
      rows: [
        { id: "privacy_policy", title: t(lang, "privacy_policy_btn") },
        { id: "privacy_consent", title: t(lang, "privacy_consent_btn") },
        { id: "privacy_prefs", title: truncate(t(lang, "privacy_prefs_btn"), 24) },
        { id: "privacy_request", title: t(lang, "privacy_request_btn") },
        { id: "menu", title: t(lang, "payments_back_button") },
      ],
    });
  };

  const showPrivacyPolicy = async () => {
    const policy = await bot<Policy>("getPrivacyPolicy", {}).catch(() => null);
    if (!policy?.content) {
      await text(t(lang, "privacy_missing"));
      await sendMenu();
      return;
    }
    await text(
      `${t(lang, "privacy_title", { version: policy.version })}\n\n${truncate(policy.content, 3000)}\n\n${
        t(lang, "privacy_footer")
      }`,
    );
    await sendMenu();
  };

  const showPrivacyConsent = async () => {
    const consent = await bot<{
      status?: string;
      accepted_at?: string | null;
      withdrawn_at?: string | null;
    } | null>("getConsent", { wa_id: waId }).catch(() => null);

    if (!consent) {
      await text(t(lang, "privacy_consent_none"));
      await sendMenu();
      return;
    }
    const active = consent.status === "active";
    await text(t(lang, "privacy_consent_status", {
      status: t(lang, active ? "privacy_consent_active" : "privacy_consent_withdrawn"),
      date: formatDate(consent.accepted_at ?? consent.withdrawn_at ?? null),
    }));
    await send({
      type: "buttons",
      body: t(lang, "privacy_menu_body"),
      buttons: active
        ? [
          { id: "privacy_withdraw", title: t(lang, "privacy_consent_withdraw_btn") },
          { id: "menu", title: t(lang, "payments_back_button") },
        ]
        : [
          { id: "privacy_give", title: t(lang, "privacy_consent_give_btn") },
          { id: "menu", title: t(lang, "payments_back_button") },
        ],
    });
  };

  const handlePrivacyConsentAction = async (message: Inbound) => {
    const id = message.kind === "button" || message.kind === "list" ? message.id : null;
    if (id === "privacy_withdraw") {
      await send({
        type: "buttons",
        body: t(lang, "privacy_withdraw_confirm"),
        buttons: [
          { id: "privacy_withdraw_yes", title: t(lang, "privacy_withdraw_yes") },
          { id: "privacy_withdraw_no", title: t(lang, "credit_cancel_btn") },
        ],
      });
      return;
    }
    if (id === "privacy_withdraw_yes") {
      const result = await bot("withdrawConsent", { wa_id: waId, reason: "member_request" })
        .catch((error) => error as Error);
      if (result instanceof Error) {
        await text(t(lang, "generic_error"));
        await sendMenu();
        return;
      }
      link = await loadLink(deps.db, waId);
      await text(t(lang, "privacy_withdrawn"));
      await save({ state: "declined", context: {} });
      return;
    }
    if (id === "privacy_give") {
      const policy = await bot<Policy>("getPrivacyPolicy", {}).catch(() => null);
      const result = await bot("recordConsent", {
        wa_id: waId,
        accepted: true,
        policy_version: policy?.version ?? ctx.policy_version ?? null,
      }).catch((error) => error as Error);
      if (result instanceof Error) {
        await text(t(lang, "generic_error"));
        await sendMenu();
        return;
      }
      await text(t(lang, "privacy_consent_given"));
      await showPrivacy();
      return;
    }
    await showPrivacy();
  };

  const showPrivacyPrefs = async () => {
    const prefs = await bot<CommunicationPreferences>("getCommunicationPreferences", { wa_id: waId })
      .catch(() => null);
    if (!prefs) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    ctx.prefs = prefs;
    await save({ state: "privacy_prefs", context: ctx });
    await send({
      type: "list",
      body: formatPrivacyPrefs(prefs, lang),
      button: t(lang, "privacy_prefs_btn"),
      rows: [
        ...PREFERENCE_CHANNELS.map((channel) => ({
          id: `pref_${channel}`,
          title: truncate(preferenceLabel(lang, channel), 24),
          description: truncate(
            t(lang, preferenceIsOn(prefs, channel) ? "privacy_on" : "privacy_off"),
            72,
          ),
        })),
        { id: "menu", title: t(lang, "payments_back_button") },
      ],
    });
  };

  const handlePrivacyPrefPick = async (message: Inbound) => {
    const id = message.kind === "list" || message.kind === "button" ? message.id : null;
    if (id === "menu") {
      await sendMenu();
      return;
    }
    const channel = id?.startsWith("pref_") ? id.slice(5) : null;
    const prefs = ctx.prefs as CommunicationPreferences | undefined;
    if (!channel || !PREFERENCE_CHANNELS.includes(channel as PreferenceChannel) || !prefs) {
      await showPrivacyPrefs();
      return;
    }
    const typed = channel as PreferenceChannel;
    const nextOn = !preferenceIsOn(prefs, typed);
    const rawEnabled = typed === "no_marketing" ? !nextOn : nextOn;
    const result = await bot("updateCommunicationPreferences", {
      wa_id: waId,
      channel: typed,
      enabled: rawEnabled,
    }).catch((error) => error as Error);
    if (result instanceof Error) {
      await text(t(lang, "generic_error"));
      await showPrivacyPrefs();
      return;
    }
    await text(t(lang, "privacy_prefs_saved", {
      channel: preferenceLabel(lang, typed),
      state: t(lang, nextOn ? "privacy_on" : "privacy_off"),
    }));
    await showPrivacyPrefs();
  };

  const showPrivacyRequests = async () => {
    await save({ state: "privacy_request", context: ctx });
    await send({
      type: "list",
      body: t(lang, "privacy_request_pick"),
      button: t(lang, "privacy_request_btn"),
      rows: [
        { id: "popia_access", title: truncate(t(lang, "privacy_request_access"), 24) },
        { id: "popia_correction", title: truncate(t(lang, "privacy_request_correction"), 24) },
        { id: "popia_deletion", title: truncate(t(lang, "privacy_request_deletion"), 24) },
        { id: "menu", title: t(lang, "payments_back_button") },
      ],
    });
  };

  const handlePrivacyRequestPick = async (message: Inbound) => {
    const id = message.kind === "list" || message.kind === "button" ? message.id : null;
    if (id === "menu") {
      await sendMenu();
      return;
    }
    const type = id?.startsWith("popia_") ? id.slice(6) : null;
    if (!type || !["access", "correction", "deletion"].includes(type)) {
      await showPrivacyRequests();
      return;
    }
    if (type === "access") {
      ctx.popia = {
        type,
        details: "Member requested a copy of their personal information via WhatsApp.",
      };
      await confirmPrivacyRequest();
      return;
    }
    ctx.popia = { type };
    await save({ state: "privacy_details", context: ctx });
    await text(t(lang, "privacy_details_prompt", {
      action: t(lang, `privacy_action_${type}` as "privacy_action_access"),
    }));
  };

  const handlePrivacyDetails = async (message: Inbound) => {
    const details = message.kind === "text" ? message.text.trim().slice(0, 1000) : "";
    if (details.length < 3) {
      await text(t(lang, "privacy_details_invalid"));
      return;
    }
    ctx.popia = { ...(ctx.popia ?? {}), details };
    await confirmPrivacyRequest();
  };

  const confirmPrivacyRequest = async () => {
    const popia = ctx.popia as { type: string; details?: string } | undefined;
    if (!popia?.type) {
      await showPrivacyRequests();
      return;
    }
    await save({ state: "privacy_confirm", context: ctx });
    await send({
      type: "buttons",
      body: t(lang, "privacy_request_confirm", {
        type: t(lang, `privacy_request_type_${popia.type}` as "privacy_request_type_access"),
        details: popia.details ?? "",
      }),
      buttons: [
        { id: "privacy_submit", title: t(lang, "privacy_submit_btn") },
        { id: "privacy_cancel", title: t(lang, "credit_cancel_btn") },
      ],
    });
  };

  const executePrivacyRequest = async () => {
    const popia = ctx.popia as { type?: string; details?: string } | undefined;
    if (!popia?.type) {
      await sendMenu();
      return;
    }
    const result = await bot<{ reference: string }>("createPopiaRequest", {
      wa_id: waId,
      type: popia.type,
      details: popia.details ?? "",
    }).catch((error) => error as BotError);

    if (result instanceof Error) {
      const code = (result as BotError).code;
      await text(t(lang, code === "popia_requests_disabled" ? "privacy_requests_disabled" : "generic_error"));
      await sendMenu();
      return;
    }
    await text(t(lang, "privacy_request_done", { reference: result.reference }));
    await sendMenu();
  };

  // --- Phase 2: beneficiaries ---------------------------------------------

  const showBeneficiaries = async () => {
    const rows = await bot<Beneficiary[]>("getBeneficiaries", { wa_id: waId }).catch(() => null);
    if (!rows) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    ctx.ben_list = rows.map((row) => ({
      id: row.id,
      full_name: row.full_name,
      relationship: row.relationship,
    }));
    await save({ state: "beneficiaries", context: ctx });
    const buttons = [{ id: "ben_add", title: t(lang, "ben_add_btn") }];
    if (rows.length) buttons.push({ id: "ben_remove", title: t(lang, "ben_remove_btn") });
    buttons.push({ id: "menu", title: t(lang, "payments_back_button") });
    await send({ type: "buttons", body: formatBeneficiaries(rows, lang), buttons });
  };

  const startBeneficiaryAdd = async () => {
    ctx.ben = {};
    await save({ state: "ben_add_name", context: ctx });
    await text(t(lang, "ben_add_name"));
  };

  const sendRelationshipChoices = async (body: string, nextState: string) => {
    await save({ state: nextState, context: ctx });
    await send({
      type: "list",
      body,
      button: t(lang, "relationship_button"),
      rows: relationshipRows(lang).map((row) => ({ id: row.id, title: row.title })),
    });
  };

  const startBeneficiaryRemove = async () => {
    const rows = await bot<Beneficiary[]>("getBeneficiaries", { wa_id: waId }).catch(() => null);
    if (!rows) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    if (!rows.length) {
      await text(t(lang, "ben_none"));
      await sendMenu();
      return;
    }
    ctx.ben_list = rows.map((row) => ({ id: row.id, full_name: row.full_name, relationship: row.relationship }));
    await save({ state: "ben_remove_pick", context: ctx });
    await send({
      type: "list",
      body: t(lang, "ben_remove_pick"),
      button: t(lang, "ben_remove_btn"),
      rows: rows.slice(0, 10).map((row) => ({
        id: `ben_del_${row.id}`,
        title: truncate(row.full_name, 24),
        description: truncate(relationshipLabel(lang, row.relationship), 72),
      })),
    });
  };

  // --- Phase 2: proof of payment ------------------------------------------

  const showProofStart = async () => {
    const data = await bot<ProofContext>("getProofContext", { wa_id: waId }).catch(() => null);
    if (!data) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    ctx.proof = { ...data };
    await save({ state: "proof_type", context: ctx });
    const buttons = [{ id: "proof_plan", title: t(lang, "proof_plan_btn") }];
    if (data.cow_enabled) buttons.push({ id: "proof_cow", title: t(lang, "proof_cow_btn") });
    buttons.push({ id: "menu", title: t(lang, "payments_back_button") });
    await send({
      type: "buttons",
      body: t(lang, "proof_choose_type", { month: formatMonth(data.month) }),
      buttons,
    });
  };

  const startProofUpload = async (type: "monthly" | "cow_savings") => {
    const proof = ctx.proof ?? {};
    const amount = type === "monthly" ? Number(proof.plan_amount) || 0 : Number(proof.cow_amount) || 0;
    ctx.proof = { ...proof, type, amount };
    await save({ state: "proof_media", context: ctx });
    await text(t(lang, "proof_prompt", { month: formatMonth(proof.month), amount: money(amount) }));
  };

  // --- Phase 2: claims ----------------------------------------------------

  const showClaims = async () => {
    const data = await bot<ClaimEligibility & { claims: ClaimRow[] }>("getClaims", { wa_id: waId })
      .catch(() => null);
    if (!data) {
      await text(t(lang, "generic_error"));
      await sendMenu();
      return;
    }
    ctx.eligibility = {
      waiting_period_end: data.waiting_period_end ?? null,
      in_waiting_period: !!data.in_waiting_period,
    };
    await save({ state: "claims", context: ctx });
    let body = formatClaims(data.claims ?? [], lang);
    if (data.in_waiting_period && data.waiting_period_end) {
      body += `\n\n${t(lang, "claim_waiting_warning", { date: formatDate(data.waiting_period_end) })}`;
    }
    await send({
      type: "buttons",
      body,
      buttons: [
        { id: "claim_new", title: t(lang, "claim_new_btn") },
        { id: "menu", title: t(lang, "payments_back_button") },
      ],
    });
  };

  const startClaim = async () => {
    ctx.claim = {};
    await save({ state: "claim_name", context: ctx });
    const eligibility = ctx.eligibility as ClaimEligibility | undefined;
    if (eligibility?.in_waiting_period && eligibility.waiting_period_end) {
      await text(t(lang, "claim_waiting_warning", { date: formatDate(eligibility.waiting_period_end) }));
    }
    await text(t(lang, "claim_name_prompt"));
  };

  const askClaimPayout = async () => {
    await save({ state: "claim_payout", context: ctx });
    await send({
      type: "buttons",
      body: t(lang, "claim_payout_prompt"),
      buttons: [
        { id: "payout_service", title: t(lang, "claim_payout_service") },
        { id: "payout_cash", title: t(lang, "claim_payout_cash") },
      ],
    });
  };

  const askReauth = async (pending: Record<string, unknown>) => {
    ctx.pending = pending;
    await save({ state: "reauth", context: ctx });
    await text(t(lang, "reauth_prompt"));
  };

  const uploadMedia = async (
    media: Extract<Inbound, { kind: "media" }>,
    folder: MediaInput["folder"],
  ): Promise<string | null> => {
    if (!deps.saveMedia) return null;
    try {
      return await deps.saveMedia({
        waId,
        mediaId: media.mediaId,
        mimeType: media.mimeType,
        filename: media.filename,
        kind: media.mediaType,
        folder,
      });
    } catch (error) {
      console.error("wa_media_save_failed", (error as Error)?.message);
      return null;
    }
  };

  // --- Re-verification before a sensitive change ---------------------------

  const executePending = async () => {
    const pending = ctx.pending as { action?: string; data?: Record<string, any> } | undefined;
    if (!pending?.action) {
      await sendMenu();
      return;
    }
    if (pending.action === "beneficiary_add") {
      const data = pending.data ?? {};
      const created = await bot<Beneficiary>("addBeneficiary", {
        wa_id: waId,
        full_name: data.full_name,
        relationship: data.relationship,
        is_extended: !!data.is_extended,
      }).catch((error) => error as Error);
      if (created instanceof Error) {
        await text(t(lang, (created as { code?: string }).code === "beneficiary_limit_reached" ? "ben_limit" : "generic_error"));
        await sendMenu();
        return;
      }
      await text(t(lang, "ben_added", {
        name: created.full_name ?? data.full_name,
        relationship: relationshipLabel(lang, data.relationship),
      }));
      if (data.is_extended) {
        await text(t(lang, "ben_added_fee", { fee: money(created.extra_fee ?? 0) }));
      }
      await sendMenu();
      return;
    }
    if (pending.action === "beneficiary_remove") {
      const data = pending.data ?? {};
      const removed = await bot("removeBeneficiary", { wa_id: waId, beneficiary_id: data.id })
        .catch((error) => error as Error);
      if (removed instanceof Error) {
        await text(t(lang, "generic_error"));
        await sendMenu();
        return;
      }
      await text(t(lang, "ben_removed", { name: data.full_name ?? "" }));
      await sendMenu();
      return;
    }
    if (pending.action === "claim_submit") {
      const data = pending.data ?? {};
      const created = await bot<{ claim_id: string; waiting_period_flag: boolean }>("submitClaim", {
        wa_id: waId,
        ...data,
      }).catch((error) => error as Error);
      if (created instanceof Error) {
        await text(t(lang, "generic_error"));
        await sendMenu();
        return;
      }
      await text(t(lang, "claim_received", { reference: claimReference(created.claim_id) }));
      if (created.waiting_period_flag) await text(t(lang, "claim_received_waiting"));
      await sendMenu();
      return;
    }
    await sendMenu();
  };

  const handleReauth = async (message: Inbound) => {
    if (message.kind !== "text") {
      await text(t(lang, "reauth_prompt"));
      return;
    }
    const digits = digitsOnly(message.text);
    if (digits.length !== 4) {
      await text(t(lang, "verify_invalid"));
      return;
    }
    const result = await bot<{
      verified: boolean;
      attempts_left?: number;
      locked_until?: string | null;
      reason?: string;
    }>("verifyMember", { wa_id: waId, id_last4: digits }).catch(() => null);
    if (!result) {
      await text(t(lang, "generic_error"));
      return;
    }
    if (result.verified) {
      // Keep the normal session alive as well: the member just proved identity.
      await save({
        context: ctx,
        verified_until: new Date(now.getTime() + settings.sessionTtlMinutes * 60_000).toISOString(),
      });
      await executePending();
      return;
    }
    if (result.locked_until) {
      await text(t(lang, "verify_locked", { minutes: minutesUntil(result.locked_until, now) }));
      return;
    }
    if (result.reason) {
      await text(t(lang, "verify_unavailable"));
      return;
    }
    await text(t(lang, "verify_wrong", { attempts: result.attempts_left ?? 0 }));
  };

  // --- Menu and Phase 1 handlers ------------------------------------------

  const handleMenu = async (message: Inbound) => {
    const id: MenuId | null = message.kind === "list" || message.kind === "button"
      ? (message.id as MenuId)
      : message.kind === "text"
      ? classifyIntent(message.text)
      : null;

    switch (id) {
      case "cover":
        await showCover();
        return;
      case "payments":
        await showPayments();
        return;
      case "claims":
        await showClaims();
        return;
      case "privacy":
        await showPrivacy();
        return;
      case "agent":
        await handleHandover(message);
        return;
      case "cows":
        await showCowShop();
        return;
      case "savings":
        await showSavings();
        return;
      case "stokvel":
        await showStokvel();
        return;
      case "language":
        await save({ state: "language", context: ctx });
        await sendLanguage(true);
        return;
      default:
        await sendMenu();
    }
  };

  const handleConsent = async (message: Inbound) => {
    const choice = message.kind === "button"
      ? message.id
      : message.kind === "text"
      ? message.text.trim().toLowerCase()
      : "";

    const accepted = choice === "consent_accept" || ["yes", "yebo", "ngiyavuma", "accept", "i agree"].includes(choice);
    const declined = choice === "consent_decline" || ["no", "cha", "angivumi", "decline"].includes(choice);

    if (accepted) {
      await bot("recordConsent", {
        wa_id: waId,
        accepted: true,
        policy_version: ctx.policy_version ?? null,
      }).catch(() => null);
      try {
        await deps.db.from("wa_links").upsert({ wa_id: waId, opt_in: true }, { onConflict: "wa_id" });
      } catch (error) {
        console.error("wa_link_consent_failed", (error as Error)?.message);
      }
      link = await loadLink(deps.db, waId);
      await text(t(lang, "consent_recorded"));
      await save({ state: "verify", context: ctx });
      await sendVerifyPrompt();
      return;
    }

    if (declined) {
      await bot("recordConsent", {
        wa_id: waId,
        accepted: false,
        policy_version: ctx.policy_version ?? null,
      }).catch(() => null);
      try {
        await deps.db.from("wa_links").update({ opt_in: false }).eq("wa_id", waId);
      } catch (error) {
        console.error("wa_link_decline_failed", (error as Error)?.message);
      }
      await save({ state: "declined", context: ctx });
      await text(t(lang, "consent_declined"));
      return;
    }

    await send({
      type: "buttons",
      body: t(lang, "consent_question"),
      buttons: [
        { id: "consent_accept", title: t(lang, "consent_accept") },
        { id: "consent_decline", title: t(lang, "consent_decline") },
      ],
    });
  };

  const handleVerify = async (message: Inbound) => {
    if (message.kind !== "text") {
      await sendVerifyPrompt();
      return;
    }
    const digits = digitsOnly(message.text);
    if (digits.length !== 4) {
      await text(t(lang, "verify_invalid"));
      return;
    }
    const result = await bot<{
      verified: boolean;
      attempts_left?: number;
      locked_until?: string | null;
      reason?: string;
      member?: { id: string; full_name?: string } | null;
    }>("verifyMember", { wa_id: waId, id_last4: digits }).catch(() => null);

    if (!result) {
      await text(t(lang, "generic_error"));
      return;
    }
    if (result.verified) {
      await bot("linkNumber", { wa_id: waId, language: lang }).catch(() => null);
      link = await loadLink(deps.db, waId);
      const name = result.member?.full_name ?? ctx.member_name ?? "";
      ctx.member_name = name;
      await save({
        state: "menu",
        context: ctx,
        verified_until: new Date(now.getTime() + settings.sessionTtlMinutes * 60_000).toISOString(),
      });
      await text(t(lang, "verify_ok", { name }));
      await sendMenu();
      return;
    }
    if (result.locked_until) {
      await text(t(lang, "verify_locked", { minutes: minutesUntil(result.locked_until, now) }));
      return;
    }
    if (result.reason) {
      await text(t(lang, "verify_unavailable"));
      return;
    }
    await text(t(lang, "verify_wrong", { attempts: result.attempts_left ?? 0 }));
  };

  // -------------------------------------------------------------------------
  // Dispatch
  // -------------------------------------------------------------------------

  const keyword = inbound.kind === "text" ? classifyKeyword(inbound.text) : null;
  if (keyword === "stop") {
    await handleStop();
    return;
  }
  if (keyword === "language") {
    await save({ state: "language", context: ctx });
    await sendLanguage();
    return;
  }

  if (state === "new") {
    await startOnboarding();
    return;
  }

  if (keyword === "help") {
    await text(t(lang, "help"));
    await gate();
    return;
  }
  if (keyword === "agent") {
    await handleHandover(inbound);
    return;
  }
  if (keyword === "menu") {
    await gate();
    return;
  }

  // Member-data states must respect an opt-out and re-verify after the idle TTL.
  if ([
    "menu",
    "payments",
    "cover",
    "privacy",
    "beneficiaries",
    "claims",
    "cows",
    "cow_order_pick",
    "cow_order_confirm",
    "savings",
    "credit_pick",
    "credit_installment",
    "credit_reason",
    "credit_confirm",
    "stokvel",
    "privacy_consent",
    "privacy_prefs",
    "privacy_request",
    "privacy_details",
    "privacy_confirm",
  ].includes(state)) {
    link = await loadLink(deps.db, waId);
    if (link && !link.opt_in) {
      await sendConsent();
      return;
    }
    if (!isVerified()) {
      await save({ state: "verify", context: ctx });
      await sendVerifyPrompt();
      return;
    }
  }

  const mediaStates = ["proof_media", "claim_cert", "claim_id_doc"];
  if (inbound.kind === "media" && !mediaStates.includes(state)) {
    await text(t(lang, "media_not_supported"));
    await gate();
    return;
  }

  switch (state) {
    case "language": {
      const choice = inbound.kind === "button"
        ? (inbound.id === "lang_zu" ? "zu" : inbound.id === "lang_en" ? "en" : null)
        : inbound.kind === "text"
        ? classifyLanguageChoice(inbound.text)
        : null;
      if (!choice) {
        await sendLanguage();
        return;
      }
      await save({ language: choice, context: ctx });
      try {
        await deps.db.from("wa_links").update({ language: choice }).eq("wa_id", waId);
      } catch (error) {
        console.error("wa_link_language_failed", (error as Error)?.message);
      }
      await text(t(choice, "language_set"));
      await gate();
      return;
    }
    case "consent":
      await handleConsent(inbound);
      return;
    case "verify":
      await handleVerify(inbound);
      return;
    case "menu":
      await handleMenu(inbound);
      return;
    case "cover": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "cover_beneficiaries") await showBeneficiaries();
      else await sendMenu();
      return;
    }
    case "cows": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "cow_order") await startCowOrder();
      else if (id === "cow_orders") await showCowOrders();
      else await sendMenu();
      return;
    }
    case "cow_order_pick":
      await handleCowOrderPick(inbound);
      return;
    case "cow_order_confirm": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "cow_order_yes") await executeCowOrder();
      else if (id === "cow_order_no") await sendMenu();
      else await startCowOrder();
      return;
    }
    case "savings": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "sav_credit") await startCreditRequest();
      else if (id === "sav_proof") await showProofStart();
      else await sendMenu();
      return;
    }
    case "credit_pick":
      await handleCreditPick(inbound);
      return;
    case "credit_installment":
      await handleCreditInstallment(inbound);
      return;
    case "credit_reason":
      await handleCreditReason(inbound);
      return;
    case "credit_confirm": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "credit_submit") await executeCreditRequest();
      else if (id === "credit_cancel") {
        await text(t(lang, "credit_cancelled"));
        await sendMenu();
      } else await sendMenu();
      return;
    }
    case "privacy": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "privacy_policy") await showPrivacyPolicy();
      else if (id === "privacy_consent") await showPrivacyConsent();
      else if (id === "privacy_prefs") await showPrivacyPrefs();
      else if (id === "privacy_request") await showPrivacyRequests();
      else await sendMenu();
      return;
    }
    case "privacy_consent":
      await handlePrivacyConsentAction(inbound);
      return;
    case "privacy_prefs":
      await handlePrivacyPrefPick(inbound);
      return;
    case "privacy_request":
      await handlePrivacyRequestPick(inbound);
      return;
    case "privacy_details":
      await handlePrivacyDetails(inbound);
      return;
    case "privacy_confirm": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "privacy_submit") await executePrivacyRequest();
      else if (id === "privacy_cancel") {
        await text(t(lang, "privacy_request_cancelled"));
        await sendMenu();
      } else await sendMenu();
      return;
    }
    case "payments": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "pay_instructions") await showInstructions();
      else if (id === "pay_proof") await showProofStart();
      else await sendMenu();
      return;
    }
    case "proof_type": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "proof_plan") await startProofUpload("monthly");
      else if (id === "proof_cow") await startProofUpload("cow_savings");
      else await showProofStart();
      return;
    }
    case "proof_media": {
      if (inbound.kind !== "media") {
        await text(t(lang, "proof_need_file"));
        return;
      }
      const proof = ctx.proof ?? {};
      const url = await uploadMedia(inbound, "payment-proofs");
      if (!url) {
        await text(t(lang, "media_upload_failed"));
        return;
      }
      const result = await bot("submitPaymentProof", {
        wa_id: waId,
        type: proof.type,
        month: proof.month,
        proof_url: url,
      }).catch((error) => error as Error);
      if (result instanceof Error) {
        const code = (result as { code?: string }).code;
        if (code === "already_verified") {
          await text(t(lang, "proof_already_verified", { month: formatMonth(proof.month) }));
        } else if (code === "cow_savings_not_active") {
          await text(t(lang, "proof_no_cow"));
        } else {
          await text(t(lang, "generic_error"));
        }
        await sendMenu();
        return;
      }
      await text(t(lang, "proof_received", { month: formatMonth(proof.month) }));
      await sendMenu();
      return;
    }
    case "beneficiaries": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "ben_add") await startBeneficiaryAdd();
      else if (id === "ben_remove") await startBeneficiaryRemove();
      else await sendMenu();
      return;
    }
    case "ben_add_name": {
      if (inbound.kind !== "text") {
        await text(t(lang, "ben_add_name"));
        return;
      }
      const name = inbound.text.trim().slice(0, 120);
      if (name.length < 2) {
        await text(t(lang, "ben_invalid_name"));
        return;
      }
      ctx.ben = { ...(ctx.ben ?? {}), full_name: name };
      await sendRelationshipChoices(t(lang, "ben_add_relationship", { name }), "ben_add_relationship");
      return;
    }
    case "ben_add_relationship": {
      const choice = inbound.kind === "text" || inbound.kind === "button" || inbound.kind === "list"
        ? classifyRelationship(inbound.kind === "text" ? inbound.text : inbound.id)
        : null;
      if (!choice) {
        await sendRelationshipChoices(
          t(lang, "ben_add_relationship", { name: ctx.ben?.full_name ?? "" }),
          "ben_add_relationship",
        );
        return;
      }
      ctx.ben = { ...(ctx.ben ?? {}), relationship: choice };
      await save({ state: "ben_add_extended", context: ctx });
      await send({
        type: "buttons",
        body: t(lang, "ben_add_extended", { name: ctx.ben.full_name, fee: money(EXTENDED_FAMILY_FEE) }),
        buttons: [
          { id: "ben_ext_yes", title: t(lang, "ben_yes") },
          { id: "ben_ext_no", title: t(lang, "ben_no") },
        ],
      });
      return;
    }
    case "ben_add_extended": {
      const answer = inbound.kind === "button"
        ? (inbound.id === "ben_ext_yes" ? true : inbound.id === "ben_ext_no" ? false : null)
        : inbound.kind === "text"
        ? (/^(yes|yebo|y)$/i.test(inbound.text.trim()) ? true : /^(no|cha|n)$/i.test(inbound.text.trim()) ? false : null)
        : null;
      if (answer === null) {
        await send({
          type: "buttons",
          body: t(lang, "ben_add_extended", {
            name: ctx.ben?.full_name ?? "",
            fee: money(EXTENDED_FAMILY_FEE),
          }),
          buttons: [
            { id: "ben_ext_yes", title: t(lang, "ben_yes") },
            { id: "ben_ext_no", title: t(lang, "ben_no") },
          ],
        });
        return;
      }
      ctx.ben = { ...(ctx.ben ?? {}), is_extended: answer };
      await text(t(lang, "ben_add_confirm", {
        name: ctx.ben.full_name,
        relationship: relationshipLabel(lang, ctx.ben.relationship),
        extended: answer ? t(lang, "ben_yes") : t(lang, "ben_no"),
      }));
      await askReauth({ action: "beneficiary_add", data: ctx.ben });
      return;
    }
    case "ben_remove_pick": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (!id?.startsWith("ben_del_")) {
        await startBeneficiaryRemove();
        return;
      }
      const beneficiaryId = id.slice("ben_del_".length);
      const target = (ctx.ben_list as { id: string; full_name: string }[] | undefined)
        ?.find((row) => row.id === beneficiaryId);
      if (!target) {
        await startBeneficiaryRemove();
        return;
      }
      await text(t(lang, "ben_remove_confirm", { name: target.full_name }));
      await askReauth({ action: "beneficiary_remove", data: { id: target.id, full_name: target.full_name } });
      return;
    }
    case "reauth":
      await handleReauth(inbound);
      return;
    case "claims": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id === "claim_new") await startClaim();
      else await sendMenu();
      return;
    }
    case "claim_name": {
      if (inbound.kind !== "text") {
        await text(t(lang, "claim_name_prompt"));
        return;
      }
      const name = inbound.text.trim().slice(0, 120);
      if (name.length < 2) {
        await text(t(lang, "claim_name_prompt"));
        return;
      }
      ctx.claim = { ...(ctx.claim ?? {}), deceased_name: name };
      await sendRelationshipChoices(
        t(lang, "claim_relationship_prompt", { name }),
        "claim_relationship",
      );
      return;
    }
    case "claim_relationship": {
      const choice = inbound.kind === "text" || inbound.kind === "button" || inbound.kind === "list"
        ? classifyRelationship(inbound.kind === "text" ? inbound.text : inbound.id)
        : null;
      if (!choice) {
        await sendRelationshipChoices(
          t(lang, "claim_relationship_prompt", { name: ctx.claim?.deceased_name ?? "" }),
          "claim_relationship",
        );
        return;
      }
      ctx.claim = { ...(ctx.claim ?? {}), relationship_to_member: choice };
      await save({ state: "claim_dod", context: ctx });
      await text(t(lang, "claim_dod_prompt"));
      return;
    }
    case "claim_dod": {
      const iso = inbound.kind === "text" ? parseIsoDate(inbound.text, now) : null;
      if (!iso) {
        await text(t(lang, "claim_dod_invalid"));
        return;
      }
      ctx.claim = { ...(ctx.claim ?? {}), date_of_death: iso };
      await save({ state: "claim_cert", context: ctx });
      await text(t(lang, "claim_cert_prompt"));
      return;
    }
    case "claim_cert": {
      if (inbound.kind !== "media") {
        await text(t(lang, "claim_cert_required"));
        return;
      }
      const url = await uploadMedia(inbound, "claim-documents");
      if (!url) {
        await text(t(lang, "media_upload_failed"));
        return;
      }
      ctx.claim = { ...(ctx.claim ?? {}), death_certificate_url: url };
      await save({ state: "claim_id_doc", context: ctx });
      await text(t(lang, "claim_id_prompt"));
      return;
    }
    case "claim_id_doc": {
      if (inbound.kind === "media") {
        const url = await uploadMedia(inbound, "claim-documents");
        if (!url) {
          await text(t(lang, "media_upload_failed"));
          return;
        }
        ctx.claim = { ...(ctx.claim ?? {}), id_document_url: url };
        await askClaimPayout();
        return;
      }
      if (inbound.kind === "text" && /^(skip|yega|cha|no)$/i.test(inbound.text.trim())) {
        ctx.claim = { ...(ctx.claim ?? {}), id_document_url: "" };
        await askClaimPayout();
        return;
      }
      await text(t(lang, "claim_id_prompt"));
      return;
    }
    case "claim_payout": {
      const id = inbound.kind === "button" || inbound.kind === "list" ? inbound.id : null;
      if (id !== "payout_service" && id !== "payout_cash") {
        await askClaimPayout();
        return;
      }
      const preference = id === "payout_cash" ? "monetary" : "service_provider";
      ctx.claim = { ...(ctx.claim ?? {}), payment_preference: preference };
      if (preference === "monetary") await text(t(lang, "claim_cash_warning"));
      const claim = ctx.claim as ClaimDraft;
      if (!claim.death_certificate_url) {
        await save({ state: "claim_cert", context: ctx });
        await text(t(lang, "claim_cert_required"));
        return;
      }
      await text(formatClaimSummary(claim, lang));
      await askReauth({ action: "claim_submit", data: claim });
      return;
    }
    case "welcome":
      await handleWelcome(inbound);
      return;
    case "reg_name":
      await handleRegisterName(inbound);
      return;
    case "reg_id":
      await handleRegisterId(inbound);
      return;
    case "reg_branch":
      await handleRegisterBranch(inbound);
      return;
    case "reg_plan":
      await handleRegisterPlan(inbound);
      return;
    case "reg_grocery":
      await handleRegisterGrocery(inbound);
      return;
    case "reg_goat":
      await handleRegisterGoat(inbound);
      return;
    case "reg_consent":
      await handleRegisterConsent(inbound);
      return;
    case "declined":
    case "not_member":
      await gate();
      return;
    default:
      await gate();
  }
}

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------

async function loadSession(db: DbLike, waId: string, nowIso: string): Promise<SessionRow> {
  try {
    await db.from("wa_sessions").upsert(
      { wa_id: waId, last_inbound_at: nowIso },
      { onConflict: "wa_id", ignoreDuplicates: true },
    );
  } catch (error) {
    console.error("wa_session_upsert_failed", (error as Error)?.message);
  }
  const { data } = await db.from("wa_sessions").select("*").eq("wa_id", waId).maybeSingle();
  return (data as SessionRow) ?? {
    wa_id: waId,
    state: "new",
    context: {},
    language: "en",
    verified_until: null,
    last_inbound_at: nowIso,
  };
}

async function loadLink(db: DbLike, waId: string): Promise<LinkRow | null> {
  const { data } = await db.from("wa_links").select("*").eq("wa_id", waId).maybeSingle();
  return (data as LinkRow) ?? null;
}

async function loadSettings(db: DbLike): Promise<Settings> {
  let rows: { key: string; value: string }[] = [];
  try {
    const { data } = await db.from("wa_settings").select("key,value");
    rows = (data ?? []) as { key: string; value: string }[];
  } catch (error) {
    console.error("wa_settings_load_failed", (error as Error)?.message);
  }
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return {
    sessionTtlMinutes: Number(map.session_ttl_minutes) || 15,
    maxAttempts: Number(map.verification_max_attempts) || 3,
    lockMinutes: Number(map.verification_lock_minutes) || 30,
    officeHours: safeJson(map.handover_hours),
    officePhone: map.office_phone ?? "",
  };
}

function safeJson(value: string | undefined): Record<string, string> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function minutesUntil(iso: string, now: Date): number {
  const target = new Date(iso).getTime();
  return Math.max(1, Math.ceil((target - now.getTime()) / 60_000));
}
