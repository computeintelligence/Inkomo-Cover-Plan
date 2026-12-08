// Bot API — the only door between the WhatsApp channel and member data.
//
// This app's live data lives in Supabase (the web app talks to these tables
// directly), so the Bot API runs as a Supabase Edge Function in the same
// project and reads the same tables with the service role. It is server-to-
// server only: every call must carry X-Bot-Secret, compared in constant time.
//
// Rules:
//  - minimal responses; ID numbers are never returned (last 4 only)
//  - bank account numbers are masked before they are logged
//  - every member data view/change writes a PopiaAuditLog row

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import {
  ADMIN_FEE,
  addonEntries,
  BANK,
  EXTENDED_FAMILY_FEE,
  monthlyPremium,
  PLANS,
  planEntries,
  WAITING_PERIOD_MONTHS,
} from "../_shared/catalogue.ts";
import { MEMBER_BRANCHES, normaliseLang } from "../_shared/i18n.ts";
import {
  branchAllowed,
  type ChannelConfig,
  parseChannelConfig,
} from "../_shared/channelConfig.ts";
import {
  canonicalPhone,
  digitsOnly,
  idLast4,
  json,
  maskPreview,
  newId,
  normaliseWaId,
  phoneVariants,
  requireEnv,
  timingSafeEqual,
} from "../_shared/util.ts";

const db = createClient(
  requireEnv("SUPABASE_URL"),
  requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false } },
);

class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

type Handler = (payload: Record<string, any>) => Promise<unknown>;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const secret = Deno.env.get("BOT_SHARED_SECRET") ?? "";
  if (!secret) return json({ ok: false, error: "bot_api_not_configured" }, 500);
  if (!timingSafeEqual(req.headers.get("x-bot-secret") ?? "", secret)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let payload: Record<string, any>;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const action = String(payload?.action ?? "");
  const handler = ACTIONS[action];
  if (!handler) return json({ ok: false, error: "unknown_action" }, 400);

  try {
    const data = await handler(payload);
    return json({ ok: true, data });
  } catch (error) {
    if (error instanceof ApiError) {
      return json({ ok: false, error: error.code }, error.status);
    }
    console.error("bot_api_error", action, (error as Error)?.message);
    return json({ ok: false, error: "internal_error" }, 500);
  }
});

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

const findMemberByPhone: Handler = async (payload) => {
  const waId = normaliseWaId(payload.wa_id ?? "");
  if (!waId) throw new ApiError("wa_id_required");

  let member = await lookupMemberByPhone(waId);
  if (!member) member = await scanMemberByPhone(waId);

  await audit("find_member", member, { found: !!member, wa_id: maskPreview(waId) });
  return {
    member: member ? { id: member.id, full_name: member.full_name ?? "" } : null,
  };
};

const verifyMember: Handler = async (payload) => {
  const waId = normaliseWaId(payload.wa_id ?? "");
  const last4 = digitsOnly(payload.id_last4 ?? "").slice(-4);
  if (!waId) throw new ApiError("wa_id_required");
  if (last4.length !== 4) throw new ApiError("id_last4_invalid");

  const now = new Date();
  const link = await getLink(waId);
  if (link?.locked_until && new Date(link.locked_until) > now) {
    return { verified: false, attempts_left: 0, locked_until: link.locked_until };
  }

  const member = link?.member_profile_id
    ? await getMemberById(link.member_profile_id)
    : await lookupMemberByPhone(waId) ?? await scanMemberByPhone(waId);

  if (!member) {
    await audit("verify_member", null, { verified: false, reason: "member_not_found" });
    return { verified: false, attempts_left: 0, reason: "member_not_found" };
  }

  const expected = idLast4(member.id_number);
  if (!expected) {
    await audit("verify_member", member, { verified: false, reason: "no_id_on_profile" });
    return { verified: false, attempts_left: 0, reason: "no_id" };
  }

  if (timingSafeEqual(last4, expected)) {
    await upsertLink(waId, {
      member_profile_id: member.id,
      verified_at: now.toISOString(),
      failed_attempts: 0,
      locked_until: null,
    });
    await audit("verify_member", member, { verified: true });
    return { verified: true, member: { id: member.id, full_name: member.full_name ?? "" } };
  }

  const maxAttempts = Number(await setting("verification_max_attempts")) || 3;
  const lockMinutes = Number(await setting("verification_lock_minutes")) || 30;
  const attempts = (Number(link?.failed_attempts) || 0) + 1;
  const locked = attempts >= maxAttempts;
  const lockedUntil = locked
    ? new Date(now.getTime() + lockMinutes * 60_000).toISOString()
    : null;

  await upsertLink(waId, {
    member_profile_id: member.id,
    // Reset the counter when locking so a fresh set of attempts is available
    // once the lock expires.
    failed_attempts: locked ? 0 : attempts,
    locked_until: lockedUntil,
  });
  await audit("verify_member", member, { verified: false, attempts_left: Math.max(0, maxAttempts - attempts) });

  return {
    verified: false,
    attempts_left: Math.max(0, maxAttempts - attempts),
    locked_until: lockedUntil,
  };
};

const linkNumber: Handler = async (payload) => {
  const waId = normaliseWaId(payload.wa_id ?? "");
  const { member, link } = await requireMember(waId);
  const language = normaliseLang(payload.language ?? link.language);

  await upsertLink(waId, {
    member_profile_id: member.id,
    verified_at: new Date().toISOString(),
    language,
    failed_attempts: 0,
    locked_until: null,
  });
  await updateMember(member.id, {
    whatsapp_linked: true,
    whatsapp_language: language,
  });
  await audit("link_number", member, { language });
  return { linked: true, language };
};

const unlinkNumber: Handler = async (payload) => {
  const waId = normaliseWaId(payload.wa_id ?? "");
  const link = await getLink(waId);
  if (link?.member_profile_id) {
    await updateMember(link.member_profile_id, {
      whatsapp_linked: false,
      whatsapp_opt_in: false,
    });
    await audit("unlink_number", { id: link.member_profile_id }, { unlinked: true });
  }
  await upsertLink(waId, {
    member_profile_id: null,
    verified_at: null,
    opt_in: false,
    failed_attempts: 0,
    locked_until: null,
  });
  return { linked: false };
};

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

// Creates the same pending profile the member portal's sign-up creates: name,
// phone (the WhatsApp number), SA ID number, branch, POPIA consent row and an
// account number from the app's own sequence.
const registerMember: Handler = async (payload) => {
  const waId = normaliseWaId(payload.wa_id ?? "");
  if (!waId) throw new ApiError("wa_id_required");

  const fullName = String(payload.full_name ?? "").trim().replace(/\s+/g, " ");
  const idNumber = digitsOnly(payload.id_number ?? "");
  const branch = String(payload.branch ?? "").trim();
  const language = normaliseLang(payload.language);

  if (fullName.length < 3 || fullName.length > 80) throw new ApiError("full_name_invalid");
  if (idNumber.length !== 13) throw new ApiError("id_number_invalid");
  if (!MEMBER_BRANCHES.some((entry) => entry.id === branch)) throw new ApiError("branch_invalid");

  // The plan and add-ons are chosen in chat; anything unknown falls back to
  // "decide later" so staff can complete the cover.
  const requestedPlan = String(payload.plan ?? "none");
  const planId = Object.prototype.hasOwnProperty.call(PLANS, requestedPlan) ? requestedPlan : "none";
  const plan = PLANS[planId];
  const includedGrocery = planId === "plan_4" || planId === "pack_pensioner";
  const includedGoat = planId === "plan_5" || planId === "pack_pensioner";
  const groceryQty = includedGrocery ? 0 : Math.min(Math.max(Number(payload.grocery_addon_qty) || 0, 0), 5);
  const goatQty = includedGoat ? 0 : Math.min(Math.max(Number(payload.goat_addon_qty) || 0, 0), 5);

  const existing = await lookupMemberByPhone(waId) ?? await scanMemberByPhone(waId);
  if (existing) {
    await audit("register_member", existing, { already_registered: true });
    return { already_registered: true, member: { id: existing.id, full_name: existing.full_name ?? "" } };
  }

  const { data: idTaken } = await db.from("member_profiles").select("id").eq("id_number", idNumber).limit(1);
  if (idTaken?.length) {
    await audit("register_member", null, { reason: "id_number_registered" });
    throw new ApiError("id_number_registered", 409);
  }

  const today = new Date().toISOString().slice(0, 10);
  const { data: accountNumber, error: accountError } = await db.rpc("next_account_number", {
    p_join_date: today,
  });
  if (accountError) console.error("account_number_failed", accountError.message);

  const now = new Date().toISOString();
  const memberId = newId();

  const { error } = await db.from("member_profiles").insert({
    id: memberId,
    full_name: fullName,
    phone: waId,
    id_number: idNumber,
    branch,
    status: "pending",
    plan: planId,
    plans: planId === "none" ? [] : [planId],
    grocery_addon: groceryQty > 0,
    grocery_addon_qty: groceryQty,
    goat_addon: goatQty > 0,
    goat_addon_qty: goatQty,
    join_date: today,
    waiting_period_end: waitingPeriodEnd(today),
    account_number: accountNumber ?? null,
    whatsapp_linked: true,
    whatsapp_language: language,
    whatsapp_opt_in: true,
    created_date: now,
    updated_date: now,
  });
  if (error) {
    console.error("member_register_failed", error.code, error.message);
    throw new ApiError("member_create_failed", 500);
  }

  // POPIA consent, recorded the same way the member portal does it.
  try {
    await db.from("popia_consents").insert({
      id: newId(),
      member_profile_id: memberId,
      member_name: fullName,
      member_phone: waId,
      branch,
      channel: "whatsapp",
      read_privacy_policy: true,
      consent_processing: true,
      consent_communication: true,
      accepted_at: now,
      ip_address: "whatsapp",
      device: "whatsapp",
      policy_version: payload.policy_version ?? null,
      status: "active",
      created_date: now,
      updated_date: now,
    });
  } catch (consentError) {
    console.error("member_register_consent_failed", (consentError as Error)?.message);
  }

  await upsertLink(waId, {
    member_profile_id: memberId,
    verified_at: now,
    opt_in: true,
    language,
    failed_attempts: 0,
    locked_until: null,
  });

  await audit("register_member", { id: memberId, full_name: fullName, phone: waId }, {
    branch,
    channel: "whatsapp",
    plan: planId,
    grocery_addon_qty: groceryQty,
    goat_addon_qty: goatQty,
  });

  return {
    member_id: memberId,
    account_number: accountNumber ?? null,
    full_name: fullName,
    branch,
    plan: planId,
    plan_name: plan?.name ?? null,
    monthly_total: monthlyPremium({
      plan: planId,
      plans: planId === "none" ? [] : [planId],
      grocery_addon_qty: groceryQty,
      goat_addon_qty: goatQty,
    }),
  };
};

/** Six months after the join date, in the same YYYY-MM-DD shape the app uses. */
function waitingPeriodEnd(joinDate: string): string {
  const date = new Date(`${joinDate}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + WAITING_PERIOD_MONTHS);
  return date.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Cover
// ---------------------------------------------------------------------------

const getCover: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const branch = member.branch ? await getBranch(member.branch) : null;

  const plans = planEntries(member).map((plan) => ({
    id: plan.id,
    name: plan.name,
    price: plan.price,
    benefit: plan.benefit,
    benefit_type: plan.benefitType,
    quantity: plan.quantity,
  }));
  const addons = addonEntries(member);
  const total = monthlyPremium(member);

  await audit("get_cover", member, { plans: plans.length, addons: addons.length, monthly_total: total });

  return {
    member: {
      full_name: member.full_name ?? "",
      account_number: member.account_number ?? null,
      status: member.status ?? null,
      waiting_period_end: member.waiting_period_end ?? null,
      branch: branch
        ? { id: branch.name, display_name: branch.display_name }
        : member.branch
        ? { id: member.branch, display_name: titleCase(member.branch) }
        : null,
      agent_name: member.agent_name ?? null,
      agent_phone: member.agent_phone ?? null,
    },
    plans,
    addons,
    monthly_total: total,
  };
};

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

const getPaymentHistory: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const limit = Math.min(Math.max(Number(payload.limit) || 12, 1), 24);

  const { data, error } = await db.from("payments")
    .select("month,type,amount,status,proof_status,cow_proof_status,created_date")
    .eq("member_profile_id", member.id)
    .order("created_date", { ascending: false })
    .limit(limit);
  if (error) throw new ApiError("payment_history_failed", 500);

  await audit("get_payment_history", member, { count: data?.length ?? 0 });
  return data ?? [];
};

const getPaymentInstructions: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const kind = payload.kind ? String(payload.kind) : null;
  const reference = member.account_number || member.full_name || "";

  const plan = {
    ...BANK.plan,
    reference,
    amount: kind === "admin_fee" ? ADMIN_FEE : monthlyPremium(member),
    purpose: kind === "admin_fee" ? "Admin fee" : BANK.plan.purpose,
  };
  const cow = member.cow_savings
    ? {
      ...BANK.cow,
      reference,
      amount: Number(member.cow_savings_amount) || 0,
    }
    : null;

  await audit("get_payment_instructions", member, {
    kind: kind ?? "all",
    reference: maskPreview(reference),
  });

  if (kind === "cow") return cow ? { cow } : {};
  if (kind === "plan" || kind === "admin_fee") return { plan };
  return { plan, ...(cow ? { cow } : {}) };
};

// ---------------------------------------------------------------------------
// Privacy
// ---------------------------------------------------------------------------

const getPrivacyPolicy: Handler = async () => {
  const { data, error } = await db.from("privacy_policies")
    .select("version,content,effective_date,is_active")
    .eq("is_active", true)
    .order("effective_date", { ascending: false })
    .limit(1);
  if (error) throw new ApiError("privacy_policy_failed", 500);
  if (data?.[0]) return data[0];

  const { data: latest } = await db.from("privacy_policies")
    .select("version,content,effective_date,is_active")
    .order("effective_date", { ascending: false })
    .limit(1);
  return latest?.[0] ?? null;
};

const getConsent: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const { data } = await db.from("popia_consents")
    .select("status,accepted_at,withdrawn_at,policy_version,channel")
    .eq("member_profile_id", member.id)
    .order("accepted_at", { ascending: false })
    .limit(1);
  await audit("get_consent", member, { has_record: !!data?.[0] });
  return data?.[0] ?? null;
};

const recordConsent: Handler = async (payload) => {
  const { member, link } = await requireMember(payload.wa_id);
  const accepted = payload.accepted === true;
  const policyVersion = payload.policy_version ? String(payload.policy_version) : null;
  const now = new Date().toISOString();

  const { error } = await db.from("popia_consents").insert({
    id: newId(),
    member_profile_id: member.id,
    member_name: member.full_name ?? null,
    member_phone: member.phone ?? null,
    branch: member.branch ?? null,
    read_privacy_policy: true,
    consent_processing: accepted,
    consent_communication: accepted,
    accepted_at: accepted ? now : null,
    device: "whatsapp",
    policy_version: policyVersion,
    status: accepted ? "active" : "withdrawn",
    withdrawn_at: accepted ? null : now,
    channel: "whatsapp",
  });
  if (error) throw new ApiError("consent_write_failed", 500);

  await updateMember(member.id, {
    whatsapp_linked: true,
    whatsapp_opt_in: accepted,
    whatsapp_language: normaliseLang(link.language),
  });
  await upsertLink(payload.wa_id, { opt_in: accepted });
  await audit("record_consent", member, { accepted, policy_version: policyVersion });

  return { accepted };
};

const withdrawConsent: Handler = async (payload) => {
  const { member, link } = await requireMember(payload.wa_id);
  const now = new Date().toISOString();

  const { error } = await db.from("popia_consents").insert({
    id: newId(),
    member_profile_id: member.id,
    member_name: member.full_name ?? null,
    member_phone: member.phone ?? null,
    branch: member.branch ?? null,
    read_privacy_policy: true,
    consent_processing: false,
    consent_communication: false,
    accepted_at: null,
    device: "whatsapp",
    policy_version: null,
    status: "withdrawn",
    withdrawn_at: now,
    channel: "whatsapp",
  });
  if (error) throw new ApiError("consent_write_failed", 500);

  await updateMember(member.id, { whatsapp_opt_in: false });
  await upsertLink(payload.wa_id, { opt_in: false });
  await audit("withdraw_consent", member, { reason: String(payload.reason ?? "member_request") });
  return { withdrawn: true, language: normaliseLang(link.language) };
};

// ---------------------------------------------------------------------------
// Messaging
// ---------------------------------------------------------------------------

const sendMessageToAdmin: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const content = String(payload.content ?? "").trim().slice(0, 4000);
  if (!content) throw new ApiError("content_required");

  const { data: created, error } = await db.from("messages").insert({
    id: newId(),
    member_profile_id: member.id,
    sender_role: "member",
    content,
    is_read: false,
    channel: "whatsapp",
    delivered_to_whatsapp: false,
  }).select("id").single();
  if (error) throw new ApiError("message_write_failed", 500);

  const branch = member.branch ? await getBranch(member.branch) : null;
  await audit("message_to_admin", member, { message_id: created?.id ?? null });

  return {
    message_id: created?.id ?? null,
    office_hours: safeJson(await setting("handover_hours")),
    branch: branch
      ? { display_name: branch.display_name, phone: branch.phone ?? "" }
      : null,
  };
};

// ---------------------------------------------------------------------------
// Beneficiaries (Phase 2)
// ---------------------------------------------------------------------------

const RELATIONSHIPS = ["spouse", "child", "parent", "sibling", "extended"];
const MAX_BENEFICIARIES = 20;

const getBeneficiaries: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const { data, error } = await db.from("family_members")
    .select("id,full_name,relationship,plan,is_extended,extra_fee")
    .eq("member_profile_id", member.id)
    .order("created_date", { ascending: true })
    .limit(MAX_BENEFICIARIES);
  if (error) throw new ApiError("beneficiaries_failed", 500);

  await audit("get_beneficiaries", member, { count: data?.length ?? 0 });
  return data ?? [];
};

const addBeneficiary: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const fullName = String(payload.full_name ?? "").trim().slice(0, 120);
  if (fullName.length < 2) throw new ApiError("beneficiary_name_invalid");
  const relationship = String(payload.relationship ?? "");
  if (!RELATIONSHIPS.includes(relationship)) throw new ApiError("beneficiary_relationship_invalid");
  const isExtended = payload.is_extended === true;

  const { data: existing, error: countError } = await db.from("family_members")
    .select("id")
    .eq("member_profile_id", member.id)
    .limit(MAX_BENEFICIARIES);
  if (countError) throw new ApiError("beneficiaries_failed", 500);
  if ((existing?.length ?? 0) >= MAX_BENEFICIARIES) throw new ApiError("beneficiary_limit_reached", 409);

  // The extra fee comes from the app's own catalogue, never from the chat.
  const { data, error } = await db.from("family_members").insert({
    id: newId(),
    member_profile_id: member.id,
    full_name: fullName,
    relationship,
    is_extended: isExtended,
    extra_fee: isExtended ? EXTENDED_FAMILY_FEE : 0,
    plan: "none",
    cow_addon: false,
    grocery_addon: false,
    goat_addon: false,
  }).select("id,full_name,relationship,is_extended,extra_fee").single();
  if (error) throw new ApiError("beneficiary_write_failed", 500);

  await audit("add_beneficiary", member, {
    beneficiary_id: data?.id ?? null,
    relationship,
    is_extended: isExtended,
  });
  return data;
};

const removeBeneficiary: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const id = String(payload.beneficiary_id ?? "");
  if (!id) throw new ApiError("beneficiary_id_required");

  // The member_profile_id filter stops one member deleting another's rows.
  const { data, error } = await db.from("family_members")
    .delete()
    .eq("id", id)
    .eq("member_profile_id", member.id)
    .select("id,full_name")
    .maybeSingle();
  if (error) throw new ApiError("beneficiary_delete_failed", 500);
  if (!data) throw new ApiError("beneficiary_not_found", 404);

  await audit("remove_beneficiary", member, { beneficiary_id: id });
  return { removed: true, full_name: data.full_name ?? "" };
};

// ---------------------------------------------------------------------------
// Proof of payment (Phase 2)
// ---------------------------------------------------------------------------

const getProofContext: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const month = new Date().toISOString().slice(0, 7);
  const planAmount = monthlyPremium(member);
  const cowAmount = Number(member.cow_savings_amount) || 0;
  const cowEnabled = !!member.cow_savings && cowAmount > 0;
  const reference = member.account_number || member.full_name || "";

  await audit("get_proof_context", member, { month, cow_enabled: cowEnabled });
  return { month, reference, plan_amount: planAmount, cow_enabled: cowEnabled, cow_amount: cowAmount };
};

const submitPaymentProof: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const waId = normaliseWaId(String(payload.wa_id ?? ""));
  const type = payload.type === "cow_savings" ? "cow_savings" : payload.type === "monthly" ? "monthly" : null;
  if (!type) throw new ApiError("payment_type_invalid");

  const month = /^\d{4}-\d{2}$/.test(String(payload.month ?? ""))
    ? String(payload.month)
    : new Date().toISOString().slice(0, 7);

  // Only files this bot stored in this member's folder are accepted.
  const proofUrl = assertOwnedMedia(payload.proof_url, "payment-proofs", waId);

  const amount = type === "monthly" ? monthlyPremium(member) : Number(member.cow_savings_amount) || 0;
  if (type === "cow_savings" && (!member.cow_savings || amount <= 0)) {
    throw new ApiError("cow_savings_not_active");
  }

  const { data: existing, error: readError } = await db.from("payments")
    .select("id,proof_status,cow_proof_status")
    .eq("member_profile_id", member.id)
    .eq("month", month)
    .eq("type", type)
    .order("created_date", { ascending: false })
    .limit(1);
  if (readError) throw new ApiError("payment_lookup_failed", 500);

  const current = existing?.[0] ?? null;
  const currentStatus = type === "monthly" ? current?.proof_status : current?.cow_proof_status;
  if (current && currentStatus === "verified") throw new ApiError("already_verified", 409);

  const patch = type === "monthly"
    ? { proof_url: proofUrl, proof_status: "pending_review" }
    : { cow_proof_url: proofUrl, cow_proof_status: "pending_review" };

  if (current) {
    const { error } = await db.from("payments").update(patch).eq("id", current.id);
    if (error) throw new ApiError("payment_write_failed", 500);
  } else {
    const { error } = await db.from("payments").insert({
      id: newId(),
      member_profile_id: member.id,
      month,
      amount,
      type,
      status: "pending",
      reference: member.account_number || member.full_name || "",
      proof_url: type === "monthly" ? proofUrl : "",
      proof_status: type === "monthly" ? "pending_review" : "not_submitted",
      cow_proof_url: type === "cow_savings" ? proofUrl : "",
      cow_proof_status: type === "cow_savings" ? "pending_review" : "not_submitted",
    });
    if (error) throw new ApiError("payment_write_failed", 500);
  }

  await audit("submit_payment_proof", member, {
    type,
    month,
    amount,
    payment_id: current?.id ?? null,
  });
  return { type, month, amount, status: "pending_review" };
};

// ---------------------------------------------------------------------------
// Claims (Phase 2)
// ---------------------------------------------------------------------------

const PAYOUT_PREFERENCES = ["service_provider", "monetary"];

const getClaims: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const { data, error } = await db.from("claims")
    .select("id,deceased_name,relationship_to_member,date_of_death,status,waiting_period_flag,payment_preference,created_date")
    .eq("member_profile_id", member.id)
    .order("created_date", { ascending: false })
    .limit(10);
  if (error) throw new ApiError("claims_failed", 500);

  const waitingEnd = member.waiting_period_end ?? null;
  const inWaiting = !!waitingEnd && new Date(waitingEnd).getTime() > Date.now();
  await audit("get_claims", member, { count: data?.length ?? 0 });
  return { claims: data ?? [], waiting_period_end: waitingEnd, in_waiting_period: inWaiting };
};

const submitClaim: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const waId = normaliseWaId(String(payload.wa_id ?? ""));
  const name = String(payload.deceased_name ?? "").trim().slice(0, 120);
  if (name.length < 2) throw new ApiError("deceased_name_invalid");

  const rawDate = String(payload.date_of_death ?? "");
  const dateOfDeath = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;
  const parsed = dateOfDeath ? new Date(`${dateOfDeath}T00:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.getTime() > Date.now()) {
    throw new ApiError("date_of_death_invalid");
  }

  const relationship = String(payload.relationship_to_member ?? "").trim().slice(0, 40) || null;
  const preference = PAYOUT_PREFERENCES.includes(String(payload.payment_preference ?? ""))
    ? String(payload.payment_preference)
    : "service_provider";

  // Only files this bot stored in this member's folder are accepted.
  const certificate = assertOwnedMedia(payload.death_certificate_url, "claim-documents", waId);
  const rawIdDoc = String(payload.id_document_url ?? "");
  const idDocument = rawIdDoc ? assertOwnedMedia(rawIdDoc, "claim-documents", waId) : "";

  // FSCA: flag claims submitted inside the 6-month waiting period.
  const waitingEnd = member.waiting_period_end ?? null;
  const waiting = !!waitingEnd && new Date(waitingEnd).getTime() > Date.now();

  const { data, error } = await db.from("claims").insert({
    id: newId(),
    member_profile_id: member.id,
    deceased_name: name,
    date_of_death: dateOfDeath,
    relationship_to_member: relationship,
    death_certificate_url: certificate,
    id_document_url: idDocument,
    additional_docs_urls: [],
    status: "submitted",
    payment_preference: preference,
    waiting_period_flag: waiting,
  }).select("id,status,waiting_period_flag").single();
  if (error) throw new ApiError("claim_write_failed", 500);

  await audit("submit_claim", member, {
    claim_id: data?.id ?? null,
    waiting_period_flag: waiting,
    payment_preference: preference,
  });
  return { claim_id: data?.id, status: data?.status, waiting_period_flag: waiting };
};

// ---------------------------------------------------------------------------
// Phase 3 configuration: cow shop, savings and stokvel
// ---------------------------------------------------------------------------

const CHANNEL_SETTING_KEYS = [
  "cow_shop_enabled",
  "cow_shop_branches",
  "cow_order_max_open",
  "savings_enabled",
  "savings_credit_enabled",
  "stokvel_enabled",
];

const getChannelConfig: Handler = async () => loadChannelConfig();

const getCowShopCatalogue: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const config = await loadChannelConfig();
  if (!config.cowShopEnabled) throw new ApiError("cow_shop_disabled", 409);

  let cowsQuery = db.from("cows")
    .select("id,tag_number,breed,age_years,weight_kg,price,branch,description,image_url")
    .eq("status", "available")
    .order("price", { ascending: true })
    .limit(40);
  if (config.cowShopBranches.length) cowsQuery = cowsQuery.in("branch", config.cowShopBranches);
  const { data: cows, error: cowError } = await cowsQuery;
  if (cowError) throw new ApiError("cow_catalogue_failed", 500);

  let combosQuery = db.from("cow_combos")
    .select("id,name,description,combo_price,branch,image_url")
    .eq("is_active", true)
    .order("combo_price", { ascending: true })
    .limit(40);
  if (config.cowShopBranches.length) combosQuery = combosQuery.in("branch", config.cowShopBranches);
  const { data: combos, error: comboError } = await combosQuery;
  if (comboError) throw new ApiError("cow_catalogue_failed", 500);

  const items = [
    ...(cows ?? []).map((cow: any) => ({
      kind: "cow" as const,
      id: cow.id,
      name: [cow.breed, cow.tag_number].filter(Boolean).join(" · ") || "Cow",
      price: Number(cow.price) || 0,
      branch: cow.branch ?? null,
      branch_label: cow.branch ? titleCase(cow.branch) : null,
      description: cow.description ?? "",
      image_url: cow.image_url ?? null,
    })),
    ...(combos ?? []).map((combo: any) => ({
      kind: "combo" as const,
      id: combo.id,
      name: combo.name ?? "Combo",
      price: Number(combo.combo_price) || 0,
      branch: combo.branch ?? null,
      branch_label: combo.branch ? titleCase(combo.branch) : null,
      description: combo.description ?? "",
      image_url: combo.image_url ?? null,
    })),
  ]
    .filter((item) => item.price > 0)
    .filter((item) => branchAllowed(config, item.branch))
    .sort((a, b) => a.price - b.price);

  await audit("get_cow_shop_catalogue", member, {
    cows: cows?.length ?? 0,
    combos: combos?.length ?? 0,
    branches: config.cowShopBranches.length ? config.cowShopBranches : "all",
  });
  return { enabled: true, items, max_open_orders: config.cowOrderMaxOpen };
};

const getSavingsSummary: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const config = await loadChannelConfig();
  if (!config.savingsEnabled) throw new ApiError("savings_disabled", 409);

  const { data: accounts, error } = await db.from("savings_accounts")
    .select("id,account_number,balance,status")
    .eq("member_profile_id", member.id)
    .limit(1);
  if (error) throw new ApiError("savings_lookup_failed", 500);
  const account = accounts?.[0] ?? null;

  const { data: recentRequests } = await db.from("cow_credit_requests")
    .select("id,item_name,item_price,shortfall,monthly_installment,status,created_date")
    .eq("member_profile_id", member.id)
    .order("created_date", { ascending: false })
    .limit(6);
  const openRequests = (recentRequests ?? []).filter((request: any) =>
    ["pending", "approved"].includes(request.status)
  );
  const creditMaxOpen = Math.max(1, Number(await setting("cow_credit_max_open")) || 1);

  await audit("get_savings_summary", member, {
    has_account: !!account,
    open_requests: openRequests.length,
  });

  return {
    enabled: true,
    account: account
      ? {
        id: account.id,
        account_number: account.account_number ?? null,
        balance: Number(account.balance) || 0,
        status: account.status ?? "active",
      }
      : null,
    monthly_amount: member.cow_savings ? Number(member.cow_savings_amount) || 0 : 0,
    credit_enabled: config.savingsCreditEnabled,
    bank: {
      bank: BANK.cow.bank,
      account_name: BANK.cow.account_name,
      account_number: BANK.cow.account_number,
    },
    open_requests: openRequests.map((request: any) => mapCreditRequest(request)),
    recent_requests: (recentRequests ?? []).map((request: any) => mapCreditRequest(request)),
    credit_max_open: creditMaxOpen,
  };
};

function mapCreditRequest(request: any) {
  return {
    id: request.id,
    item_name: request.item_name ?? "",
    item_price: Number(request.item_price) || 0,
    shortfall: Number(request.shortfall) || 0,
    monthly_installment: Number(request.monthly_installment) || 0,
    status: request.status ?? "pending",
    created_date: request.created_date ?? null,
  };
}

const getStokvelSummary: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const config = await loadChannelConfig();
  if (!config.stokvelEnabled) throw new ApiError("stokvel_disabled", 409);

  const waId = normaliseWaId(String(payload.wa_id ?? ""));
  const rows = await findStokvelMembers(waId);
  if (!rows.length) {
    await audit("get_stokvel_summary", member, { groups: 0 });
    return { enabled: true, groups: [] };
  }

  const stokvelIds = [...new Set(rows.map((row: any) => row.stokvel_id).filter(Boolean))];
  const { data: groups, error: groupError } = await db.from("stokvels")
    .select("id,name,branch,combo_name,combo_price,monthly_contribution,start_date,status")
    .in("id", stokvelIds)
    .eq("status", "active");
  if (groupError) throw new ApiError("stokvel_lookup_failed", 500);

  const { data: contributions } = await db.from("stokvelt_contributions")
    .select("stokvel_member_id,month,amount,status,payment_date")
    .in("stokvel_member_id", rows.map((row: any) => row.id))
    .order("month", { ascending: false })
    .limit(120);

  const byMember = new Map<string, any[]>();
  for (const contribution of contributions ?? []) {
    const list = byMember.get(contribution.stokvel_member_id) ?? [];
    list.push(contribution);
    byMember.set(contribution.stokvel_member_id, list);
  }
  const groupById = new Map((groups ?? []).map((group: any) => [group.id, group]));

  const result = rows
    .filter((row: any) => groupById.has(row.stokvel_id))
    .map((row: any) => {
      const group: any = groupById.get(row.stokvel_id);
      const mine = (byMember.get(row.id) ?? []).slice(0, 12);
      const paid = mine.filter((entry) => entry.status === "paid");
      return {
        id: group.id,
        name: group.name ?? "",
        branch: group.branch ?? null,
        branch_label: group.branch ? titleCase(group.branch) : null,
        combo_name: group.combo_name ?? null,
        combo_price: Number(group.combo_price) || 0,
        monthly_contribution: Number(group.monthly_contribution) || 0,
        start_date: group.start_date ?? null,
        is_main_member: !!row.is_main_member,
        join_date: row.join_date ?? null,
        paid_total: paid.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0),
        paid_months: paid.length,
        contributions: mine,
      };
    });

  await audit("get_stokvel_summary", member, { groups: result.length });
  return { enabled: true, groups: result };
};

// ---------------------------------------------------------------------------
// Phase 5 — cow shop orders
// ---------------------------------------------------------------------------

const getCowOrders: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const { data, error } = await db.from("cow_orders")
    .select("id,item_name,amount,status,branch,created_date")
    .eq("member_profile_id", member.id)
    .order("created_date", { ascending: false })
    .limit(6);
  if (error) throw new ApiError("order_history_failed", 500);

  await audit("get_cow_orders", member, { count: data?.length ?? 0 });
  return (data ?? []).map((row: any) => ({
    id: row.id,
    item_name: row.item_name ?? "",
    amount: Number(row.amount) || 0,
    status: row.status ?? "pending",
    branch_label: row.branch ? titleCase(row.branch) : null,
    created_date: row.created_date ?? null,
  }));
};

const createCowOrder: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const config = await loadChannelConfig();
  if (!config.cowShopEnabled) throw new ApiError("cow_shop_disabled", 409);

  const item = await loadShopItem(payload.item_kind, payload.item_id);
  if (!branchAllowed(config, item.branch)) throw new ApiError("item_unavailable", 409);

  const { data: openOrders } = await db.from("cow_orders")
    .select("id")
    .eq("member_profile_id", member.id)
    .in("status", ["pending", "confirmed", "ready_for_collection"]);
  if ((openOrders?.length ?? 0) >= config.cowOrderMaxOpen) {
    throw new ApiError("order_limit_reached", 409);
  }

  const now = new Date().toISOString();
  const orderId = newId();
  const { error } = await db.from("cow_orders").insert({
    id: orderId,
    member_profile_id: member.id,
    order_type: item.kind === "combo" ? "combo" : "single",
    cow_id: item.kind === "cow" ? item.id : null,
    combo_id: item.kind === "combo" ? item.id : null,
    item_name: item.name,
    amount: item.price,
    branch: item.branch ?? member.branch ?? null,
    member_name: member.full_name ?? null,
    member_phone: member.phone ?? null,
    status: "pending",
    channel: "whatsapp",
    notes: "Placed from WhatsApp",
    created_date: now,
    updated_date: now,
  });
  if (error) {
    console.error("cow_order_create_failed", error.code, error.message);
    throw new ApiError("order_create_failed", 500);
  }

  await audit("create_cow_order", member, {
    order_id: orderId,
    item_name: item.name,
    amount: item.price,
    channel: "whatsapp",
  });

  return {
    order_id: orderId,
    item_name: item.name,
    amount: item.price,
    status: "pending",
    branch_label: item.branch ? titleCase(item.branch) : null,
    reference: shortReference("ORD", orderId),
  };
};

// ---------------------------------------------------------------------------
// Phase 5 — emergency cow credit
// ---------------------------------------------------------------------------

const createCowCreditRequest: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const config = await loadChannelConfig();
  if (!config.savingsEnabled) throw new ApiError("savings_disabled", 409);
  if (!config.savingsCreditEnabled) throw new ApiError("credit_disabled", 409);

  const item = await loadShopItem(payload.item_kind, payload.item_id);
  if (!branchAllowed(config, item.branch)) throw new ApiError("item_unavailable", 409);

  const { data: accounts } = await db.from("savings_accounts")
    .select("id,balance")
    .eq("member_profile_id", member.id)
    .limit(1);
  const account = accounts?.[0] ?? null;
  if (!account) throw new ApiError("savings_account_required", 409);

  const balance = Number(account.balance) || 0;
  const shortfall = Math.max(0, item.price - balance);
  const installment = Math.max(0, Number(payload.monthly_installment) || 0);
  if (shortfall > 0 && installment <= 0) throw new ApiError("installment_required");

  const reason = String(payload.reason ?? "").trim().slice(0, 500);
  if (reason.length < 3) throw new ApiError("reason_required");

  const maxOpen = Math.max(1, Number(await setting("cow_credit_max_open")) || 1);
  const { data: open } = await db.from("cow_credit_requests")
    .select("id")
    .eq("member_profile_id", member.id)
    .in("status", ["pending", "approved"]);
  if ((open?.length ?? 0) >= maxOpen) throw new ApiError("credit_limit_reached", 409);

  const now = new Date().toISOString();
  const requestId = newId();
  const { error } = await db.from("cow_credit_requests").insert({
    id: requestId,
    member_profile_id: member.id,
    savings_account_id: account.id,
    member_name: member.full_name ?? null,
    member_phone: member.phone ?? null,
    cow_id: item.kind === "cow" ? item.id : null,
    combo_id: item.kind === "combo" ? item.id : null,
    item_name: item.name,
    item_price: item.price,
    savings_balance_at_request: balance,
    shortfall,
    monthly_installment: shortfall > 0 ? installment : 0,
    reason,
    status: "pending",
    branch: member.branch ?? null,
    channel: "whatsapp",
    created_date: now,
    updated_date: now,
  });
  if (error) {
    console.error("cow_credit_create_failed", error.code, error.message);
    throw new ApiError("credit_create_failed", 500);
  }

  await audit("create_cow_credit_request", member, {
    request_id: requestId,
    item_name: item.name,
    item_price: item.price,
    shortfall,
    channel: "whatsapp",
  });

  return {
    request_id: requestId,
    item_name: item.name,
    item_price: item.price,
    savings_balance: balance,
    shortfall,
    monthly_installment: shortfall > 0 ? installment : 0,
    status: "pending",
    reference: shortReference("CR", requestId),
  };
};

// ---------------------------------------------------------------------------
// Phase 5 — privacy self-service
// ---------------------------------------------------------------------------

const PREFERENCE_CHANNELS = ["sms", "whatsapp", "email", "telephone", "no_marketing"];

const getCommunicationPreferences: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const { data } = await db.from("popia_communication_preferences")
    .select("id,sms,whatsapp,email,telephone,no_marketing")
    .eq("member_profile_id", member.id)
    .limit(1);
  const row = data?.[0] ?? null;

  await audit("get_communication_preferences", member, { has_record: !!row });
  return row ?? {
    id: null,
    sms: true,
    whatsapp: true,
    email: true,
    telephone: true,
    no_marketing: false,
  };
};

const updateCommunicationPreferences: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  const channel = String(payload.channel ?? "");
  if (!PREFERENCE_CHANNELS.includes(channel)) throw new ApiError("channel_invalid");
  const enabled = payload.enabled === true;

  const { data } = await db.from("popia_communication_preferences")
    .select("id")
    .eq("member_profile_id", member.id)
    .limit(1);
  const existing = data?.[0] ?? null;

  if (existing?.id) {
    const { error } = await db.from("popia_communication_preferences")
      .update({ [channel]: enabled })
      .eq("id", existing.id);
    if (error) throw new ApiError("preference_write_failed", 500);
  } else {
    const { error } = await db.from("popia_communication_preferences").insert({
      id: newId(),
      member_profile_id: member.id,
      sms: true,
      whatsapp: true,
      email: true,
      telephone: true,
      no_marketing: false,
      [channel]: enabled,
    });
    if (error) throw new ApiError("preference_write_failed", 500);
  }

  await audit("update_communication_preferences", member, { channel, enabled });
  return { channel, enabled };
};

const POPIA_REQUEST_TYPES = ["access", "correction", "deletion"];

const createPopiaRequest: Handler = async (payload) => {
  const { member } = await requireMember(payload.wa_id);
  if (!isEnabled(await setting("popia_requests_enabled"))) {
    throw new ApiError("popia_requests_disabled", 409);
  }

  const type = String(payload.type ?? "");
  if (!POPIA_REQUEST_TYPES.includes(type)) throw new ApiError("request_type_invalid");
  const details = String(payload.details ?? "").trim().slice(0, 2000);
  if (type !== "access" && details.length < 3) throw new ApiError("details_required");

  const now = new Date().toISOString();
  const requestId = newId();
  const { error } = await db.from("popia_requests").insert({
    id: requestId,
    type,
    member_profile_id: member.id,
    member_name: member.full_name ?? null,
    member_phone: member.phone ?? null,
    branch: member.branch ?? null,
    details: details || "Member requested a copy of their personal information via WhatsApp.",
    status: "submitted",
    requested_at: now,
    created_date: now,
    updated_date: now,
  });
  if (error) {
    console.error("popia_request_create_failed", error.code, error.message);
    throw new ApiError("request_create_failed", 500);
  }

  await audit("create_popia_request", member, { request_id: requestId, type });
  return {
    request_id: requestId,
    type,
    status: "submitted",
    reference: shortReference("PR", requestId),
  };
};

// ---------------------------------------------------------------------------
// Data helpers
// ---------------------------------------------------------------------------

/** Load one cow or combo for an order/credit request and normalise its shape. */
async function loadShopItem(
  kindInput: unknown,
  idInput: unknown,
): Promise<{ kind: "cow" | "combo"; id: string; name: string; price: number; branch: string | null }> {
  const kind = kindInput === "combo" ? "combo" : "cow";
  const id = String(idInput ?? "");
  if (!id) throw new ApiError("item_required");

  if (kind === "cow") {
    const { data } = await db.from("cows")
      .select("id,breed,tag_number,price,branch,status")
      .eq("id", id)
      .maybeSingle();
    if (!data || data.status !== "available") throw new ApiError("item_unavailable", 409);
    const price = Number(data.price) || 0;
    if (price <= 0) throw new ApiError("item_unavailable", 409);
    return {
      kind,
      id: data.id,
      name: [data.breed, data.tag_number].filter(Boolean).join(" · ") || "Cow",
      price,
      branch: data.branch ?? null,
    };
  }

  const { data } = await db.from("cow_combos")
    .select("id,name,combo_price,branch,is_active")
    .eq("id", id)
    .maybeSingle();
  if (!data || data.is_active === false) throw new ApiError("item_unavailable", 409);
  const price = Number(data.combo_price) || 0;
  if (price <= 0) throw new ApiError("item_unavailable", 409);
  return {
    kind,
    id: data.id,
    name: data.name ?? "Combo",
    price,
    branch: data.branch ?? null,
  };
}

function shortReference(prefix: string, id: string): string {
  return `${prefix}-${String(id).replace(/-/g, "").slice(-6).toUpperCase()}`;
}

function isEnabled(value: string | null | undefined): boolean {
  if (value === null || value === undefined || value === "") return true;
  return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
}

const ACTIONS: Record<string, Handler> = {
  findMemberByPhone,
  verifyMember,
  registerMember,
  linkNumber,
  unlinkNumber,
  getCover,
  getPaymentHistory,
  getPaymentInstructions,
  getPrivacyPolicy,
  getConsent,
  recordConsent,
  withdrawConsent,
  sendMessageToAdmin,
  getBeneficiaries,
  addBeneficiary,
  removeBeneficiary,
  getProofContext,
  submitPaymentProof,
  getClaims,
  submitClaim,
  getChannelConfig,
  getCowShopCatalogue,
  getSavingsSummary,
  getStokvelSummary,
  getCowOrders,
  createCowOrder,
  createCowCreditRequest,
  getCommunicationPreferences,
  updateCommunicationPreferences,
  createPopiaRequest,
};

async function requireMember(waIdInput: unknown): Promise<{ member: any; link: any }> {
  const waId = normaliseWaId(String(waIdInput ?? ""));
  if (!waId) throw new ApiError("wa_id_required");
  const link = await getLink(waId);
  if (!link?.member_profile_id) throw new ApiError("not_linked", 401);
  const member = await getMemberById(link.member_profile_id);
  if (!member) throw new ApiError("member_not_found", 404);
  return { member, link };
}

async function getLink(waId: string): Promise<any | null> {
  const { data } = await db.from("wa_links").select("*").eq("wa_id", waId).maybeSingle();
  return data ?? null;
}

async function upsertLink(waIdInput: unknown, patch: Record<string, unknown>): Promise<void> {
  const waId = normaliseWaId(String(waIdInput ?? ""));
  if (!waId) throw new ApiError("wa_id_required");
  const { error } = await db.from("wa_links").upsert({ wa_id: waId, ...patch }, { onConflict: "wa_id" });
  if (error) throw new ApiError("link_write_failed", 500);
}

async function getMemberById(id: string): Promise<any | null> {
  const { data } = await db.from("member_profiles").select("*").eq("id", id).maybeSingle();
  return data ?? null;
}

async function lookupMemberByPhone(waId: string): Promise<any | null> {
  const variants = phoneVariants(waId);
  const { data } = await db.from("member_profiles").select("*").in("phone", variants).limit(1);
  return data?.[0] ?? null;
}

/** Fallback for numbers stored with spaces/dashes that no exact variant matched. */
async function scanMemberByPhone(waId: string): Promise<any | null> {
  const canonical = canonicalPhone(waId);
  if (!canonical) return null;
  const { data } = await db.from("member_profiles").select("*").limit(2000);
  return (data ?? []).find((member: any) => member.phone && canonicalPhone(member.phone) === canonical) ?? null;
}

async function updateMember(id: string, patch: Record<string, unknown>): Promise<void> {
  const { error } = await db.from("member_profiles").update(patch).eq("id", id);
  if (error) {
    // A missing optional column must not break linking or consent recording.
    console.error("member_update_failed", error.code, error.message);
  }
}

async function getBranch(name: string): Promise<any | null> {
  const { data } = await db.from("branches")
    .select("name,display_name,phone")
    .eq("name", name)
    .maybeSingle();
  return data ?? null;
}

async function setting(key: string): Promise<string | null> {
  const { data } = await db.from("wa_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}

async function loadChannelConfig(): Promise<ChannelConfig> {
  const { data, error } = await db.from("wa_settings")
    .select("key,value")
    .in("key", CHANNEL_SETTING_KEYS);
  if (error) {
    console.error("channel_config_load_failed", error.message);
    return parseChannelConfig([]);
  }
  return parseChannelConfig((data ?? []) as { key: string; value: string }[]);
}

/** Stokvel membership is stored per group, keyed by the phone captured in the portal. */
async function findStokvelMembers(waId: string): Promise<any[]> {
  const variants = phoneVariants(waId);
  const { data: exact } = await db.from("stokvelt_members")
    .select("id,stokvel_id,full_name,surname,phone,join_date,is_main_member,status")
    .in("phone", variants)
    .eq("status", "active");
  if (exact?.length) return exact;

  const canonical = canonicalPhone(waId);
  if (!canonical) return [];
  const { data: all } = await db.from("stokvelt_members")
    .select("id,stokvel_id,full_name,surname,phone,join_date,is_main_member,status")
    .eq("status", "active")
    .limit(2000);
  return (all ?? []).filter((row: any) => row.phone && canonicalPhone(row.phone) === canonical);
}

/** Public URL prefix for a storage bucket, used to reject foreign file URLs. */
function storagePrefix(bucket: string): string {
  return `${requireEnv("SUPABASE_URL").replace(/\/$/, "")}/storage/v1/object/public/${bucket}/`;
}

/**
 * Accept a media URL only when it points into this bucket under this member's
 * own whatsapp/<wa_id>/ folder, so one member cannot attach another's file.
 */
function assertOwnedMedia(value: unknown, bucket: string, waId: string): string {
  const url = String(value ?? "");
  if (!waId || !url.startsWith(`${storagePrefix(bucket)}whatsapp/${waId}/`)) {
    throw new ApiError("media_url_invalid");
  }
  return url;
}

async function audit(action: string, member: any, summary: Record<string, unknown>): Promise<void> {
  try {
    await db.from("popia_audit_logs").insert({
      id: newId(),
      action: `whatsapp_${action}`,
      entity_type: "MemberProfile",
      entity_id: member?.id ?? null,
      user_email: member?.user_email || member?.phone || null,
      user_role: "member",
      device: "whatsapp",
      new_value: JSON.stringify(summary).slice(0, 4000),
    });
  } catch (error) {
    console.error("bot_audit_failed", (error as Error)?.message);
  }
}

function safeJson(value: string | null): Record<string, string> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function titleCase(value: string): string {
  return String(value)
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
