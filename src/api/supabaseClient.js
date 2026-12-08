import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set");
}

// Two separate sessions because the member portal (anonymous phone sign-in) and the
// staff portal (email + password) can be open in the same browser without evicting
// each other's tokens.
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "inkomo-member-auth" },
});

export const supabaseStaff = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "inkomo-staff-auth" },
});

let staffSignedIn = false;
supabaseStaff.auth.getSession().then(({ data }) => {
  staffSignedIn = !!data.session;
});
supabaseStaff.auth.onAuthStateChange((_event, session) => {
  staffSignedIn = !!session;
});

// Staff queries run with the staff session (row level security grants them the
// admin/branch operator policies); everything else runs with the member session.
const client = () => (staffSignedIn ? supabaseStaff : supabase);

const TABLES = {
  User: "app_users",
  MemberProfile: "member_profiles",
  FamilyMember: "family_members",
  Branch: "branches",
  Agent: "agents",
  Cow: "cows",
  CowCombo: "cow_combos",
  CowOrder: "cow_orders",
  CowCreditRequest: "cow_credit_requests",
  Claim: "claims",
  Payment: "payments",
  PremiumRemittance: "premium_remittances",
  Sale: "sales",
  SavingsAccount: "savings_accounts",
  Stokvel: "stokvels",
  StokveltContribution: "stokvelt_contributions",
  StokveltMember: "stokvelt_members",
  Message: "messages",
  PrivacyPolicy: "privacy_policies",
  PopiaAuditLog: "popia_audit_logs",
  PopiaCommunicationPreference: "popia_communication_preferences",
  PopiaConsent: "popia_consents",
  PopiaDataBreach: "popia_data_breaches",
  PopiaDataProcessingRegister: "popia_data_processing_registers",
  PopiaRequest: "popia_requests",
  PopiaThirdPartyShare: "popia_third_party_shares",
  NotificationLog: "notification_logs",
  WaLink: "wa_links",
  WaMessage: "wa_messages",
  WaSession: "wa_sessions",
  WaNotification: "wa_notifications",
  WaSetting: "wa_settings",
};

const PAGE = 1000;

function fail(error) {
  const err = new Error(error.message || "Database request failed");
  err.status = error.code === "42501" || error.code === "PGRST301" ? 403 : 500;
  err.details = error;
  throw err;
}

async function run(query, single = false) {
  const { data, error } = single ? await query.maybeSingle() : await query;
  if (error) fail(error);
  return data;
}

function sortColumn(sort) {
  if (!sort) return null;
  const desc = String(sort).startsWith("-");
  return { column: String(sort).replace(/^-/, ""), ascending: !desc };
}

function applyFilters(query, criteria = {}) {
  for (const [key, value] of Object.entries(criteria)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) query = query.in(key, value);
    else if (value === null) query = query.is(key, null);
    else query = query.eq(key, value);
  }
  return query;
}

function table(name) {
  const t = TABLES[name];
  if (!t) throw new Error(`Unknown collection: ${name}`);
  return t;
}

function clean(data) {
  const out = { ...data };
  delete out.created_by;
  delete out.updated_by;
  return out;
}

async function selectRows(name, criteria, sort, limit) {
  const order = sortColumn(sort);
  const wanted = limit || PAGE;
  const rows = [];
  while (rows.length < wanted) {
    const from = rows.length;
    const to = Math.min(from + PAGE, wanted) - 1;
    let query = applyFilters(client().from(table(name)).select("*"), criteria);
    if (order) query = query.order(order.column, { ascending: order.ascending });
    query = query.range(from, to);
    const page = await run(query);
    rows.push(...page);
    if (page.length < to - from + 1) break;
  }
  return rows;
}

function entity(name) {
  return {
    list: (sort, limit) => selectRows(name, {}, sort, limit),
    filter: (criteria, sort, limit) => selectRows(name, criteria || {}, sort, limit),
    get: (id) => run(client().from(table(name)).select("*").eq("id", id), true),
    create: async (data) => {
      const [row] = await run(client().from(table(name)).insert(clean(data)).select());
      return row;
    },
    bulkCreate: async (rows) => run(client().from(table(name)).insert(rows.map(clean)).select()),
    update: async (id, data) => {
      const patch = clean(data);
      delete patch.id;
      return run(client().from(table(name)).update(patch).eq("id", id).select(), true);
    },
    delete: async (id) => {
      const { error } = await client().from(table(name)).delete().eq("id", id);
      if (error) fail(error);
      return true;
    },
  };
}

// ---------------------------------------------------------------------------
// Staff session (email + password from the portal password gate)
// ---------------------------------------------------------------------------
async function signInStaff(email, password) {
  const { data, error } = await supabaseStaff.auth.signInWithPassword({ email, password });
  if (error) throw error;
  staffSignedIn = true;
  return data.user;
}

async function staffUser() {
  const { data } = await supabaseStaff.auth.getSession();
  if (!data.session) return null;
  const rows = await run(
    supabaseStaff.from("app_users").select("*").eq("auth_user_id", data.session.user.id)
  );
  return rows[0] || null;
}

/** Access token for staff-only Edge Functions (wa-admin). */
async function staffAccessToken() {
  const { data } = await supabaseStaff.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Pause or resume the chatbot for one WhatsApp number (staff only). */
async function setWaBotEnabled(waId, enabled) {
  const { data, error } = await client().rpc("wa_set_bot_enabled", {
    p_wa_id: waId,
    p_enabled: !!enabled,
  });
  if (error) fail(error);
  return data;
}

async function ensureMemberSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const { data: created, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return created.session;
}

async function memberPhoneExists(phone) {
  const { data, error } = await supabase.rpc("member_phone_exists", { p_phone: phone });
  if (error) fail(error);
  return !!data;
}

async function loginMemberByPhone(phone) {
  await ensureMemberSession();
  const { data, error } = await supabase.rpc("member_login", { p_phone: phone });
  if (error) fail(error);
  return data || null;
}

async function registerMember(data) {
  await ensureMemberSession();
  const [row] = await run(supabase.from("member_profiles").insert(clean(data)).select());
  await supabase.rpc("member_login", { p_phone: row.phone });
  return row;
}

async function deleteMemberAccount() {
  const { error } = await supabase.rpc("member_delete_account");
  if (error) fail(error);
  await supabase.auth.signOut();
}

async function logoutMember() {
  await supabase.rpc("member_logout");
  await supabase.auth.signOut();
}

// ---------------------------------------------------------------------------
// File uploads
// ---------------------------------------------------------------------------
function safeFileName(file) {
  const name = (file.name || "upload").replace(/[^A-Za-z0-9._-]/g, "_").slice(-80);
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${name}`;
}

async function uploadFile({ file, bucket = "member-documents", path }) {
  const target = path || safeFileName(file);
  const { error } = await client()
    .storage.from(bucket)
    .upload(target, file, { upsert: false, contentType: file.type || undefined });
  if (error) fail(error);
  const { data } = client().storage.from(bucket).getPublicUrl(target);
  return { file_url: data.publicUrl };
}

// ---------------------------------------------------------------------------
// Server-side helpers that used to be Base44 backend functions
// ---------------------------------------------------------------------------
async function claimNotification({ claim_id, status, admin_notes }) {
  const claim = await entity("Claim").get(claim_id);
  const member = claim ? await entity("MemberProfile").get(claim.member_profile_id) : null;
  const summary = `Claim ${status}: ${claim?.deceased_name || claim_id}`;
  await entity("NotificationLog").create({
    kind: "claim_notification",
    channel: "sms",
    recipient: member?.phone || null,
    subject: summary,
    body: admin_notes || summary,
    related_entity: "Claim",
    related_id: claim_id,
    status: "queued",
  });
  if (member) {
    await entity("Message").create({
      member_profile_id: member.id,
      sender_role: "admin",
      content: `Your claim for ${claim.deceased_name} has been ${status === "approved" ? "approved" : status}.${admin_notes ? ` ${admin_notes}` : ""}`,
      is_read: false,
    });
  }
  return { data: { success: true, claim_id, status } };
}

async function getMemberBeneficiaries({ memberId }) {
  if (!memberId) throw new Error("memberId is required");
  const rows = await entity("FamilyMember").filter({ member_profile_id: memberId });
  return { data: { beneficiaries: rows } };
}

const FUNCTIONS = { claimNotification, getMemberBeneficiaries };

export const db = {
  entities: new Proxy(
    {},
    { get: (_target, name) => (typeof name === "string" ? entity(name) : undefined) }
  ),
  auth: {
    me: staffUser,
    isAuthenticated: async () => !!(await staffUser()),
    signIn: signInStaff,
    logout: async (redirectUrl) => {
      await supabaseStaff.auth.signOut();
      staffSignedIn = false;
      if (typeof redirectUrl === "string" && redirectUrl) window.location.href = redirectUrl;
    },
    redirectToLogin: (path) => {
      window.location.href = path || "/";
    },
  },
  integrations: { Core: { UploadFile: uploadFile } },
  functions: {
    invoke: async (name, body) => {
      const fn = FUNCTIONS[name];
      if (!fn) throw new Error(`Unknown function: ${name}`);
      return fn(body || {});
    },
  },
  member: {
    ensureSession: ensureMemberSession,
    phoneExists: memberPhoneExists,
    loginByPhone: loginMemberByPhone,
    register: registerMember,
    deleteAccount: deleteMemberAccount,
    logout: logoutMember,
  },
};

export {
  ensureMemberSession,
  loginMemberByPhone,
  memberPhoneExists,
  registerMember,
  logoutMember,
  staffAccessToken,
  setWaBotEnabled,
};
