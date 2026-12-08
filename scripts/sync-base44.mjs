#!/usr/bin/env node
// Pull the latest records from the Base44 app (the live production app) into the
// Supabase database this repository's app reads from.
//
//   node scripts/sync-base44.mjs               # sync every mapped collection
//   node scripts/sync-base44.mjs --dry-run     # report only, write nothing
//   node scripts/sync-base44.mjs --only=Payment,MemberProfile
//
// Records are matched on `id` (the Base44 id is preserved in Supabase) and only
// columns that exist in the Supabase table are written, so Supabase-only columns
// (the whatsapp_* fields on member_profiles, auth_user_id on app_users) survive.
// Nothing is ever deleted: rows that exist only in Supabase are left alone.
//
// Writes go through the Supabase management SQL endpoint because the member-write
// guards on payments, claims and member_profiles reject non-staff updates; each
// collection is written in one transaction with those guards paused, so a failed
// run leaves them enabled.

const BASE44_URL = "https://app.base44.com";

const ENTITIES = {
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
};

// The triggers that stop members from writing verification fields.
const MEMBER_GUARDS = {
  payments: "payments_guard_member",
  claims: "claims_guard_member",
  member_profiles: "member_profiles_guard_member",
};

const PAGE = 1000;
const WRITE_CHUNK = 500;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const onlyArg = args.find((a) => a.startsWith("--only="));
const only = onlyArg
  ? new Set(onlyArg.slice("--only=".length).split(",").map((s) => s.trim()))
  : null;

const appId = process.env.BASE44_APP_ID;
const adminToken = process.env.BASE44_ADMIN_TOKEN;
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const accessToken = process.env.SUPABASE_ACCESS_TOKEN;

for (const [name, value] of Object.entries({
  BASE44_APP_ID: appId,
  BASE44_ADMIN_TOKEN: adminToken,
  VITE_SUPABASE_URL: supabaseUrl,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  SUPABASE_ACCESS_TOKEN: accessToken,
})) {
  if (!value) {
    console.error(`Missing ${name} in the environment.`);
    process.exit(1);
  }
}

const projectRef = new URL(supabaseUrl).host.split(".")[0];

const supabaseHeaders = {
  apikey: serviceKey,
  authorization: `Bearer ${serviceKey}`,
  "content-type": "application/json",
};

async function jsonFetch(url, init = {}) {
  const response = await fetch(url, init);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${text.slice(0, 400)}`);
  }
  return text ? JSON.parse(text) : null;
}

function runSql(query) {
  return jsonFetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
}

async function tableColumns() {
  const definitions = await jsonFetch(`${supabaseUrl}/rest/v1/`, { headers: supabaseHeaders });
  return new Map(
    Object.entries(definitions.definitions ?? {}).map(([table, def]) => [
      table,
      def.properties ?? {},
    ]),
  );
}

async function base44Records(entity) {
  const rows = [];
  for (let skip = 0; ; skip += PAGE) {
    const page = await jsonFetch(
      `${BASE44_URL}/api/apps/${appId}/entities/${entity}?limit=${PAGE}&skip=${skip}`,
      { headers: { authorization: `Bearer ${adminToken}` } },
    );
    const batch = Array.isArray(page) ? page : [];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

async function existingIds(table) {
  const ids = new Set();
  for (let offset = 0; ; offset += PAGE) {
    const page = await jsonFetch(
      `${supabaseUrl}/rest/v1/${table}?select=id&order=id.asc&limit=${PAGE}&offset=${offset}`,
      { headers: supabaseHeaders },
    );
    const batch = Array.isArray(page) ? page : [];
    for (const row of batch) ids.add(row.id);
    if (batch.length < PAGE) return ids;
  }
}

// Base44 stores blanks as "" where Supabase uses null, and calls plain accounts
// "user" where Supabase's role check expects "member".
const VALUE_MAPS = {
  app_users: { role: { user: "member" } },
};

function toRow(record, columns, table) {
  const maps = VALUE_MAPS[table] ?? {};
  const row = {};
  for (const [key, value] of Object.entries(record)) {
    const column = columns[key];
    if (!column) continue;
    const blank = value === "";
    row[key] = blank ? null : (maps[key]?.[value] ?? value);
  }
  return row;
}

function chunkSql(table, rows) {
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const cols = keys.map((key) => `"${key}"`).join(", ");
  const updates = keys
    .filter((key) => key !== "id")
    .map((key) => `"${key}" = excluded."${key}"`)
    .join(", ");
  const tag = "$sync$";
  const guard = MEMBER_GUARDS[table];

  return [
    "begin;",
    guard ? `alter table public."${table}" disable trigger "${guard}";` : null,
    `insert into public."${table}" (${cols})`,
    `select ${cols} from jsonb_populate_recordset(null::public."${table}", ${tag}${JSON.stringify(rows)}${tag}::jsonb)`,
    updates
      ? `on conflict ("id") do update set ${updates};`
      : `on conflict ("id") do nothing;`,
    guard ? `alter table public."${table}" enable trigger "${guard}";` : null,
    "commit;",
  ]
    .filter(Boolean)
    .join("\n");
}

async function syncEntity(entity, table, columns) {
  const known = columns.get(table);
  if (!known) {
    console.log(`${entity.padEnd(30)} -> ${table.padEnd(34)} skipped (no such table)`);
    return;
  }

  const records = await base44Records(entity);
  const rows = records.filter((record) => record?.id).map((record) => toRow(record, known, table));
  const skipped = records.length - rows.length;
  const current = rows.length ? await existingIds(table) : new Set();
  const inserted = rows.filter((row) => !current.has(row.id)).length;
  const updated = rows.length - inserted;

  if (!dryRun) {
    for (let i = 0; i < rows.length; i += WRITE_CHUNK) {
      await runSql(chunkSql(table, rows.slice(i, i + WRITE_CHUNK)));
    }
  }

  const bits = [
    `${String(records.length).padStart(5)} in Base44`,
    `${String(inserted).padStart(4)} new`,
    `${String(updated).padStart(4)} updated`,
  ];
  if (skipped) bits.push(`${skipped} skipped (no id)`);
  if (dryRun) bits.push("dry run");
  console.log(`${entity.padEnd(30)} -> ${table.padEnd(34)} ${bits.join(" · ")}`);
}

const columns = await tableColumns();
let failures = 0;

for (const [entity, table] of Object.entries(ENTITIES)) {
  if (only && !only.has(entity)) continue;
  try {
    await syncEntity(entity, table, columns);
  } catch (error) {
    failures += 1;
    console.error(`${entity.padEnd(30)} -> ${table.padEnd(34)} FAILED: ${error.message}`);
  }
}

if (failures) {
  console.error(`\n${failures} collection(s) failed.`);
  process.exit(1);
}
