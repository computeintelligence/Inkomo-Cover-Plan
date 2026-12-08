import {
  claimReference,
  classifyIntent,
  classifyKeyword,
  classifyLanguageChoice,
  classifyRelationship,
  formatBeneficiaries,
  formatClaims,
  formatCover,
  formatCowOrders,
  formatCowShop,
  formatInstructions,
  formatMonth,
  formatPrivacyPrefs,
  formatSavings,
  formatStokvel,
  classifyPlan,
  money,
  handleInbound,
  parseIsoDate,
  parseYesNo,
  truncate,
} from "./conversation.ts";
import type { Outbound } from "./meta.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

// --- tiny in-memory Supabase stand-in ---------------------------------------

type Row = Record<string, any>;

class FakeDb {
  tables: Record<string, Row[]>;
  constructor(seed: Record<string, Row[]> = {}) {
    this.tables = { wa_sessions: [], wa_links: [], wa_settings: [], ...seed };
  }
  from(table: string) {
    this.tables[table] ??= [];
    return new FakeQuery(this, table);
  }
}

class FakeQuery {
  private op: "select" | "update" | "upsert" = "select";
  private filters: [string, any][] = [];
  private patch: Row | null = null;
  private row: Row | null = null;
  private single = false;

  constructor(private db: FakeDb, private table: string) {}

  select() {
    return this;
  }
  update(patch: Row) {
    this.op = "update";
    this.patch = patch;
    return this;
  }
  upsert(row: Row) {
    this.op = "upsert";
    this.row = row;
    return this;
  }
  eq(column: string, value: any) {
    this.filters.push([column, value]);
    return this;
  }
  order() {
    return this;
  }
  limit() {
    return this;
  }
  maybeSingle() {
    this.single = true;
    return this;
  }
  then(resolve: (value: any) => void, reject: (reason: any) => void) {
    try {
      resolve(this.run());
    } catch (error) {
      reject(error);
    }
  }

  private matches(row: Row) {
    return this.filters.every(([column, value]) => row[column] === value);
  }

  private run() {
    const rows = this.db.tables[this.table];
    if (this.op === "upsert") {
      const key = this.row?.wa_id ?? this.row?.key;
      const existing = rows.find((row) => (row.wa_id ?? row.key) === key);
      if (existing) Object.assign(existing, this.row);
      else rows.push({ ...this.row });
      return { data: null, error: null };
    }
    if (this.op === "update") {
      for (const row of rows) if (this.matches(row)) Object.assign(row, this.patch);
      return { data: null, error: null };
    }
    const found = rows.filter((row) => this.matches(row));
    return { data: this.single ? found[0] ?? null : found, error: null };
  }
}

// --- flow test --------------------------------------------------------------

Deno.test("Phase 1 flow: link, language, consent, verify, cover, opt-out, TTL", async () => {
  const waId = "27820000001";
  const db = new FakeDb({
    wa_settings: [{ key: "session_ttl_minutes", value: "15" }],
  });

  const sent: Outbound[] = [];
  const calls: string[] = [];
  const bot = (async (action: string) => {
    calls.push(action);
    switch (action) {
      case "findMemberByPhone":
        return { member: { id: "m1", full_name: "Test Member" } };
      case "getPrivacyPolicy":
        return { version: "1.0", content: "We process your information to provide cover." };
      case "recordConsent":
        return { accepted: true };
      case "verifyMember":
        return { verified: true, member: { id: "m1", full_name: "Test Member" } };
      case "linkNumber":
        return { linked: true };
      case "getCover":
        return {
          member: {
            full_name: "Test Member",
            account_number: "2026050339",
            status: "active",
            waiting_period_end: "2099-01-01",
            branch: { id: "ladysmith", display_name: "Ladysmith" },
            agent_name: "Agent A",
            agent_phone: "0821112222",
          },
          plans: [{ name: "Plan 1 – Family Cover", price: 240, benefit: "1 Cow Per Member", quantity: 1 }],
          addons: [],
          monthly_total: 240,
        };
      case "withdrawConsent":
        return { withdrawn: true };
      default:
        return {};
    }
  }) as any;

  const base = new Date("2026-12-03T10:00:00Z");
  const run = (message: any, now: Date) =>
    handleInbound(waId, message, {
      db: db as any,
      bot,
      send: async (_to, outbound) => {
        sent.push(outbound);
      },
      now: () => now,
    });

  // 1: first contact -> greeting + language buttons
  await run({ kind: "text", text: "Hi", waMessageId: "1" }, base);
  let session = db.tables.wa_sessions[0];
  let link = db.tables.wa_links[0];
  assertEquals(session.state, "language");
  assertEquals(link.member_profile_id, "m1");
  assert(sent[0].type === "buttons", "expected language buttons");

  // 2: choose English -> consent intro, policy, accept/decline
  await run({ kind: "button", id: "lang_en", title: "English", waMessageId: "2" }, base);
  session = db.tables.wa_sessions[0];
  assertEquals(session.state, "consent");
  const last = sent[sent.length - 1];
  assert(last.type === "buttons" && last.buttons[0].id === "consent_accept", "expected consent buttons");

  // 3: accept -> consent recorded + verification prompt
  await run({ kind: "button", id: "consent_accept", title: "Accept", waMessageId: "3" }, base);
  session = db.tables.wa_sessions[0];
  link = db.tables.wa_links[0];
  assertEquals(session.state, "verify");
  assertEquals(link.opt_in, true);
  assert(calls.includes("recordConsent"), "recordConsent should be called");

  // 4: correct last 4 -> verified + menu
  await run({ kind: "text", text: "9087", waMessageId: "4" }, base);
  session = db.tables.wa_sessions[0];
  assertEquals(session.state, "menu");
  assert(!!session.verified_until, "verified_until should be set");
  const menu = sent[sent.length - 1];
  assert(
    menu.type === "list" && menu.rows.length === 9 && menu.rows.some((row) => row.id === "language"),
    "expected the 9-item menu with a language option",
  );

  // 5: My Cover -> cover summary then menu
  await run({ kind: "list", id: "cover", title: "My Cover", waMessageId: "5" }, base);
  assert(
    sent.some((message) => message.type === "text" && message.body.includes("Your cover")),
    "expected cover summary",
  );
  assert(
    sent.some((message) => message.type === "text" && message.body.includes("R240")),
    "expected the monthly premium from the plan catalogue",
  );

  // 6: after the 15 minute TTL a member action must re-verify
  const later = new Date(base.getTime() + 16 * 60_000);
  await run({ kind: "text", text: "cover", waMessageId: "6" }, later);
  session = db.tables.wa_sessions[0];
  assertEquals(session.state, "verify");

  // 7: STOP -> opt out recorded
  await run({ kind: "text", text: "STOP", waMessageId: "7" }, later);
  session = db.tables.wa_sessions[0];
  link = db.tables.wa_links[0];
  assertEquals(session.state, "declined");
  assertEquals(link.opt_in, false);
  assert(calls.includes("withdrawConsent"), "withdrawConsent should be called");
});

Deno.test("keywords and intents route predictably", () => {
  assertEquals(classifyKeyword("MENU"), "menu");
  assertEquals(classifyKeyword("Stop"), "stop");
  assertEquals(classifyKeyword("I need help"), null);
  assertEquals(classifyKeyword("HELP"), "help");
  assertEquals(classifyKeyword("agent"), "agent");
  assertEquals(classifyKeyword("Ulimi"), "language");
  assertEquals(classifyKeyword("hello"), null);

  assertEquals(classifyIntent("I want to pay my premium"), "payments");
  assertEquals(classifyIntent("show my cover"), "cover");
  assertEquals(classifyIntent("how do I claim"), "claims");
  assertEquals(classifyIntent("ngifuna ukonga imali"), "savings");
  assertEquals(classifyIntent("isitokofela sami"), "stokvel");
  assertEquals(classifyIntent("popia"), "privacy");
  assertEquals(classifyIntent("banana"), null);
});

Deno.test("language choice accepts buttons and typed words", () => {
  assertEquals(classifyLanguageChoice("English"), "en");
  assertEquals(classifyLanguageChoice("isiZulu"), "zu");
  assertEquals(classifyLanguageChoice("2"), "zu");
  assertEquals(classifyLanguageChoice("Afrikaans"), null);
});

Deno.test("member can change language from the menu at any time", async () => {
  const waId = "27820000009";
  const db = new FakeDb({
    wa_sessions: [{
      wa_id: waId,
      state: "menu",
      context: {},
      language: "en",
      verified_until: "2099-01-01T00:00:00.000Z",
    }],
    wa_links: [{ wa_id: waId, member_profile_id: "m1", opt_in: true, language: "en" }],
  });

  const sent: Outbound[] = [];
  const run = (message: any) =>
    handleInbound(waId, message, {
      db: db as any,
      bot: (async () => ({})) as any,
      send: async (_to, outbound) => {
        sent.push(outbound);
      },
      now: () => new Date("2026-12-03T10:00:00Z"),
    });

  // The menu offers a Language row.
  await run({ kind: "text", text: "menu", waMessageId: "1" });
  const menu = sent[sent.length - 1];
  assert(menu.type === "list", "expected the menu as a list");
  if (menu.type !== "list") return;
  assert(
    menu.rows.some((row) => row.id === "language" && row.title === "Language"),
    "expected a Language row in the menu",
  );

  // Tapping it shows the language buttons.
  await run({ kind: "list", id: "language", title: "Language", waMessageId: "2" });
  const picker = sent[sent.length - 1];
  assert(picker.type === "buttons", "expected language buttons");
  if (picker.type !== "buttons") return;
  assert(picker.body === "Please choose your language.", "expected a mid-session language prompt");
  assertEquals(db.tables.wa_sessions[0].state, "language");

  // Choosing isiZulu switches the language and returns the isiZulu menu.
  await run({ kind: "button", id: "lang_zu", title: "isiZulu", waMessageId: "4" });
  assert(
    sent.some((message) => message.type === "text" && message.body === "Kukhethwe isiZulu."),
    "expected the isiZulu confirmation",
  );
  const zuMenu = sent[sent.length - 1];
  assert(
    zuMenu.type === "list" && zuMenu.rows.some((row) => row.title === "Ulimi"),
    "expected the isiZulu menu with the Ulimi row",
  );
  assertEquals(db.tables.wa_sessions[0].language, "zu");
  assertEquals(db.tables.wa_links[0].language, "zu");
});

Deno.test("formatCover and formatInstructions stay readable", () => {
  const cover = formatCover({
    member: {
      status: "active",
      waiting_period_end: "2099-01-01",
      branch: { display_name: "Ladysmith" },
      account_number: "2026050339",
    },
    plans: [{ name: "Plan 1 – Family Cover", price: 240, benefit: "1 Cow Per Member", quantity: 2 }],
    addons: [{ label: "Grocery Cover", quantity: 1, fee: 45 }],
    monthly_total: 525,
  }, "en");
  assert(cover.includes("Plan 1 – Family Cover"), "plan name missing");
  assert(cover.includes("R525"), "total missing");
  assert(cover.includes("Ladysmith"), "branch missing");

  const instructions = formatInstructions({
    plan: {
      bank: "FNB",
      account_name: "Tulat Livestock",
      account_number: "63139202864",
      reference: "2026050339",
      amount: 240,
      purpose: "Monthly plan premium",
    },
  }, "en");
  assert(instructions.includes("FNB"), "bank missing");
  assert(instructions.includes("2026050339"), "reference missing");
});

Deno.test("formatting helpers", () => {
  assert(formatMonth("2026-11").includes("2026"), "month formatting");
  assertEquals(formatMonth("not-a-month"), "not-a-month");
  assertEquals(truncate("abcdef", 4), "abc…");
  assertEquals(truncate("abc", 4), "abc");
});

Deno.test("relationships and dates are validated before a write", () => {
  assertEquals(classifyRelationship("rel_child"), "child");
  assertEquals(classifyRelationship("my wife"), "spouse");
  assertEquals(classifyRelationship("umama"), "parent");
  assertEquals(classifyRelationship("cousin"), "extended");
  assertEquals(classifyRelationship("banana"), null);

  assertEquals(parseIsoDate("2026-11-30", new Date("2026-12-03T00:00:00Z")), "2026-11-30");
  assertEquals(parseIsoDate("2026-02-30", new Date("2026-12-03T00:00:00Z")), null);
  assertEquals(parseIsoDate("2099-01-01", new Date("2026-12-03T00:00:00Z")), null);
  assertEquals(parseIsoDate("30/11/2026", new Date("2026-12-03T00:00:00Z")), null);

  const beneficiaries = formatBeneficiaries([
    { id: "b1", full_name: "Thabo", relationship: "child", extra_fee: 0 },
    { id: "b2", full_name: "Mama", relationship: "extended", extra_fee: 50 },
  ], "en");
  assert(beneficiaries.includes("Thabo — Child"), "beneficiary line");
  assert(beneficiaries.includes("+R50/mo"), "extended fee line");

  const claims = formatClaims([
    {
      id: "c1",
      deceased_name: "Sipho",
      date_of_death: "2026-11-30",
      status: "submitted",
      waiting_period_flag: true,
    },
  ], "en");
  assert(claims.includes("Sipho — Submitted"), "claim status line");
  assertEquals(claimReference("11111111-2222-3333-4444-555555555555"), "WC-555555");
});

Deno.test("Phase 2 flow: beneficiaries, proof upload and claim submission", async () => {
  const waId = "27820000002";
  const db = new FakeDb({
    wa_settings: [{ key: "session_ttl_minutes", value: "15" }],
    wa_links: [{
      wa_id: waId,
      member_profile_id: "m2",
      language: "en",
      opt_in: true,
      verified_at: "2026-12-01T00:00:00.000Z",
      failed_attempts: 0,
      locked_until: null,
    }],
    wa_sessions: [{
      wa_id: waId,
      state: "menu",
      context: {},
      language: "en",
      verified_until: "2099-01-01T00:00:00.000Z",
      last_inbound_at: null,
    }],
  });

  const sent: Outbound[] = [];
  const calls: { action: string; payload: Record<string, any> }[] = [];
  const beneficiaries: any[] = [];

  const bot = (async (action: string, payload: Record<string, any> = {}) => {
    calls.push({ action, payload });
    switch (action) {
      case "getCover":
        return { member: { status: "active" }, plans: [], addons: [], monthly_total: 0 };
      case "getBeneficiaries":
        return [...beneficiaries];
      case "addBeneficiary": {
        const row = {
          id: "b1",
          full_name: payload.full_name,
          relationship: payload.relationship,
          is_extended: payload.is_extended,
          extra_fee: payload.is_extended ? 50 : 0,
        };
        beneficiaries.push(row);
        return row;
      }
      case "removeBeneficiary": {
        const index = beneficiaries.findIndex((row) => row.id === payload.beneficiary_id);
        if (index >= 0) beneficiaries.splice(index, 1);
        return { removed: true };
      }
      case "getProofContext":
        return { month: "2026-12", reference: "202600002", plan_amount: 240, cow_enabled: false, cow_amount: 0 };
      case "submitPaymentProof":
        return { type: payload.type, month: payload.month, amount: 240, status: "pending_review" };
      case "verifyMember":
        return payload.id_last4 === "9082"
          ? { verified: true, member: { id: "m2", full_name: "Test Two" } }
          : { verified: false, attempts_left: 2 };
      case "getClaims":
        return { claims: [], waiting_period_end: "2027-06-01", in_waiting_period: true };
      case "submitClaim":
        return {
          claim_id: "11111111-2222-3333-4444-555555555555",
          status: "submitted",
          waiting_period_flag: true,
        };
      default:
        return {};
    }
  }) as any;

  const run = (message: any) =>
    handleInbound(waId, message, {
      db: db as any,
      bot,
      send: async (_to, outbound) => {
        sent.push(outbound);
      },
      saveMedia: async (media) =>
        `https://project.supabase.co/storage/v1/object/public/${media.folder}/whatsapp/${media.waId}/file.jpg`,
      now: () => new Date("2026-12-03T10:00:00Z"),
    });

  const lastText = () => {
    const message = [...sent].reverse().find((item) => item.type === "text");
    return message && message.type === "text" ? message.body : "";
  };

  // 1: My Cover -> beneficiaries -> add a child
  await run({ kind: "list", id: "cover", title: "My Cover", waMessageId: "1" });
  await run({ kind: "button", id: "cover_beneficiaries", title: "Beneficiaries", waMessageId: "2" });
  assertEquals(db.tables.wa_sessions[0].state, "beneficiaries");
  await run({ kind: "button", id: "ben_add", title: "Add", waMessageId: "3" });
  await run({ kind: "text", text: "Thabo Ndlovu", waMessageId: "4" });
  await run({ kind: "list", id: "rel_child", title: "Child", waMessageId: "5" });
  await run({ kind: "button", id: "ben_ext_no", title: "No", waMessageId: "6" });
  assertEquals(db.tables.wa_sessions[0].state, "reauth");
  assert(lastText().includes("last 4 digits"), "expected re-verification prompt");

  // 2: a wrong ID does not save anything
  await run({ kind: "text", text: "0000", waMessageId: "7" });
  assertEquals(db.tables.wa_sessions[0].state, "reauth");
  assertEquals(beneficiaries.length, 0);

  // 3: the right ID saves the beneficiary and returns to the menu
  await run({ kind: "text", text: "9082", waMessageId: "8" });
  assertEquals(db.tables.wa_sessions[0].state, "menu");
  const added = calls.find((call) => call.action === "addBeneficiary");
  assert(!!added, "addBeneficiary should be called");
  assertEquals(added?.payload.relationship, "child");
  assertEquals(added?.payload.is_extended, false);

  // 4: proof of payment upload
  await run({ kind: "list", id: "payments", title: "Payments", waMessageId: "9" });
  await run({ kind: "button", id: "pay_proof", title: "Upload proof", waMessageId: "10" });
  assertEquals(db.tables.wa_sessions[0].state, "proof_type");
  await run({ kind: "button", id: "proof_plan", title: "Plan premium", waMessageId: "11" });
  assertEquals(db.tables.wa_sessions[0].state, "proof_media");
  await run({
    kind: "media",
    mediaType: "document",
    mediaId: "mid-1",
    mimeType: "application/pdf",
    waMessageId: "12",
  });
  const proof = calls.find((call) => call.action === "submitPaymentProof");
  assert(!!proof, "submitPaymentProof should be called");
  assertEquals(proof?.payload.type, "monthly");
  assert(String(proof?.payload.proof_url).includes("/payment-proofs/"), "proof stored in payment-proofs");
  assertEquals(db.tables.wa_sessions[0].state, "menu");

  // 5: claim from start to submit
  await run({ kind: "list", id: "claims", title: "Claims", waMessageId: "13" });
  assertEquals(db.tables.wa_sessions[0].state, "claims");
  assert(lastText().includes("waiting period") || sent.some((m) => m.type === "buttons" && m.body.includes("waiting period")), "waiting-period warning shown");
  await run({ kind: "button", id: "claim_new", title: "New claim", waMessageId: "14" });
  await run({ kind: "text", text: "Sipho Ndlovu", waMessageId: "15" });
  await run({ kind: "list", id: "rel_sibling", title: "Sibling", waMessageId: "16" });
  await run({ kind: "text", text: "2026-11-30", waMessageId: "17" });
  await run({ kind: "text", text: "not a file", waMessageId: "18" });
  assertEquals(db.tables.wa_sessions[0].state, "claim_cert");
  await run({
    kind: "media",
    mediaType: "image",
    mediaId: "mid-2",
    mimeType: "image/jpeg",
    waMessageId: "19",
  });
  await run({ kind: "text", text: "SKIP", waMessageId: "20" });
  assertEquals(db.tables.wa_sessions[0].state, "claim_payout");
  await run({ kind: "button", id: "payout_cash", title: "Cash", waMessageId: "21" });
  assertEquals(db.tables.wa_sessions[0].state, "reauth");
  await run({ kind: "text", text: "9082", waMessageId: "22" });

  const claim = calls.find((call) => call.action === "submitClaim");
  assert(!!claim, "submitClaim should be called");
  assertEquals(claim?.payload.payment_preference, "monetary");
  assertEquals(claim?.payload.deceased_name, "Sipho Ndlovu");
  assertEquals(claim?.payload.date_of_death, "2026-11-30");
  assert(String(claim?.payload.death_certificate_url).includes("/claim-documents/"), "certificate stored");
  assertEquals(db.tables.wa_sessions[0].state, "menu");
  assert(sent.some((m) => m.type === "text" && m.body.includes("WC-555555")), "claim reference shown");
});

Deno.test("Phase 3 read-only views show live amounts and handle empty data", () => {
  const cows = formatCowShop({
    enabled: true,
    max_open_orders: 3,
    items: [
      { kind: "cow", id: "c1", name: "Nguni · T-100", price: 8500, branch: "ladysmith", branch_label: "Ladysmith" },
      { kind: "combo", id: "k1", name: "Starter Pack", price: 15000, branch: null, branch_label: null },
    ],
  }, "en");
  assert(cows.includes("Nguni · T-100"), "cow name missing");
  assert(cows.includes(money(8500)), "cow price missing");
  assert(cows.includes("Ladysmith"), "branch missing");
  assert(cows.includes("Starter Pack"), "combo missing");
  assert(cows.includes("Reply AGENT to order"), "order note missing");
  assert(formatCowShop({ enabled: true, max_open_orders: 3, items: [] }, "en").includes("No animals"), "empty catalogue message missing");

  const savings = formatSavings({
    enabled: true,
    account: { id: "s1", account_number: "SAV123", balance: 1250.5, status: "active" },
    monthly_amount: 500,
    credit_enabled: true,
    bank: { bank: "Capitec Business", account_name: "Tulnat Livestock", account_number: "1054980055" },
    open_requests: [{ id: "r1", item_name: "Nguni Bull", item_price: 9000, shortfall: 7749.5, monthly_installment: 500, status: "pending" }],
  }, "en");
  assert(savings.includes(money(1250.5)), "balance missing");
  assert(savings.includes("SAV123"), "account number missing");
  assert(savings.includes(`Monthly cow savings: ${money(500)}`), "monthly amount missing");
  assert(savings.includes("Nguni Bull"), "open credit request missing");
  assert(savings.includes("Capitec Business"), "bank missing");

  const stokvel = formatStokvel({
    enabled: true,
    groups: [{
      id: "g1",
      name: "Ladysmith Ladies",
      branch: "ladysmith",
      branch_label: "Ladysmith",
      combo_name: "Starter Pack",
      combo_price: 15000,
      monthly_contribution: 500,
      is_main_member: false,
      paid_total: 3000,
      paid_months: 6,
    }],
  }, "en");
  assert(stokvel.includes("Ladysmith Ladies"), "group name missing");
  assert(stokvel.includes(money(15000)), "combo target missing");
  assert(stokvel.includes(money(3000)), "paid total missing");
  assert(stokvel.includes("6 month"), "paid months missing");
  assert(formatStokvel({ enabled: true, groups: [] }, "en").includes("not in a stokvel"), "empty stokvel message missing");
});

// --- new-member registration ------------------------------------------------

Deno.test("Registration: unknown number gets options and a profile is created", async () => {
  const waId = "27820000009";
  const db = new FakeDb({ wa_settings: [{ key: "session_ttl_minutes", value: "15" }] });

  const sent: Outbound[] = [];
  const calls: { action: string; payload: any }[] = [];
  const bot = (async (action: string, payload: any) => {
    calls.push({ action, payload });
    switch (action) {
      case "findMemberByPhone":
        return { member: null };
      case "getPrivacyPolicy":
        return { version: "1.0", content: "We process your information to provide cover." };
      case "registerMember":
        return {
          member_id: "m9",
          account_number: "2026120302",
          full_name: payload.full_name,
          branch: payload.branch,
        };
      default:
        return {};
    }
  }) as any;

  const now = new Date("2026-12-03T10:00:00Z");
  const run = (message: any) =>
    handleInbound(waId, message, {
      db: db as any,
      bot,
      send: async (_to, outbound) => {
        sent.push(outbound);
      },
      now: () => now,
    });

  const lastText = () => {
    const texts = sent.filter((message) => message.type === "text");
    return texts.length ? String(texts[texts.length - 1].body ?? "") : "";
  };

  // 1: first contact from a number that is not on file -> options, not a dead end
  await run({ kind: "text", text: "Hi", waMessageId: "r1" });
  assertEquals(db.tables.wa_sessions[0].state, "welcome");
  const welcome = sent[0] as any;
  assertEquals(welcome.type, "buttons");
  assertEquals(welcome.buttons.map((button: any) => button.id), ["reg_start", "reg_existing", "reg_contact"]);

  // 2: register -> asks for the full name
  await run({ kind: "button", id: "reg_start" });
  assertEquals(db.tables.wa_sessions[0].state, "reg_name");
  assert(lastText().includes("full name"), "name prompt missing");

  // 3: name accepted, then an invalid ID is rejected
  await run({ kind: "text", text: "  Thabo   Mokoena " });
  assertEquals(db.tables.wa_sessions[0].state, "reg_id");
  await run({ kind: "text", text: "12345" });
  assertEquals(db.tables.wa_sessions[0].state, "reg_id");
  assert(lastText().includes("13-digit"), "invalid ID copy missing");

  // 4: valid ID -> branch list
  await run({ kind: "text", text: "900101 5800 083" });
  assertEquals(db.tables.wa_sessions[0].state, "reg_branch");
  const branches = sent[sent.length - 1] as any;
  assertEquals(branches.type, "list");
  assertEquals(branches.rows.map((row: any) => row.id), [
    "br_ladysmith",
    "br_port_shepstone",
    "br_nongoma",
    "br_durban",
  ]);

  // 5: branch chosen -> plan list from the app's own plan definitions
  await run({ kind: "list", id: "br_durban" });
  assertEquals(db.tables.wa_sessions[0].state, "reg_plan");
  const plans = sent[sent.length - 1] as any;
  assertEquals(plans.type, "list");
  assert(plans.rows.length >= 8, "expected every plan plus decide later");
  assert(plans.rows.some((row: any) => row.id === "pl_plan_1"), "plan 1 missing");

  // 6: plan chosen -> grocery add-on question
  await run({ kind: "list", id: "pl_plan_3" });
  assertEquals(db.tables.wa_sessions[0].state, "reg_grocery");
  await run({ kind: "button", id: "addon_no" });
  assertEquals(db.tables.wa_sessions[0].state, "reg_goat");
  await run({ kind: "button", id: "addon_yes" });
  assertEquals(db.tables.wa_sessions[0].state, "reg_consent");
  const consent = sent[sent.length - 1] as any;
  assertEquals(consent.type, "buttons");

  // 7: consent accepted -> profile created and the member menu follows
  await run({ kind: "button", id: "consent_accept" });
  const register = calls.find((call) => call.action === "registerMember");
  assert(!!register, "registerMember was not called");
  assertEquals(register!.payload.full_name, "Thabo Mokoena");
  assertEquals(register!.payload.id_number, "9001015800083");
  assertEquals(register!.payload.branch, "durban");
  assertEquals(register!.payload.language, "en");
  assertEquals(register!.payload.policy_version, "1.0");
  assertEquals(register!.payload.plan, "plan_3");
  assertEquals(register!.payload.grocery_addon_qty, 0);
  assertEquals(register!.payload.goat_addon_qty, 1);

  assertEquals(db.tables.wa_sessions[0].state, "menu");
  assertEquals(db.tables.wa_sessions[0].context.member_profile_id, "m9");
  const done = sent.filter((message) => message.type === "text").map((message) => String(message.body));
  assert(done.some((body) => body.includes("2026120302")), "account number missing from confirmation");
  assert(done.some((body) => body.includes("Durban")), "branch label missing from confirmation");
  const menu = sent[sent.length - 1] as any;
  assertEquals(menu.type, "list");
});

Deno.test("Registration: declining POPIA consent does not create a profile", async () => {
  const waId = "27820000010";
  const db = new FakeDb({ wa_settings: [{ key: "session_ttl_minutes", value: "15" }] });
  const sent: Outbound[] = [];
  const calls: string[] = [];
  const bot = (async (action: string) => {
    calls.push(action);
    if (action === "findMemberByPhone") return { member: null };
    if (action === "getPrivacyPolicy") return { version: "1.0", content: "Policy text." };
    return {};
  }) as any;
  const now = new Date("2026-12-03T10:00:00Z");
  const run = (message: any) =>
    handleInbound(waId, message, {
      db: db as any,
      bot,
      send: async (_to, outbound) => {
        sent.push(outbound);
      },
      now: () => now,
    });

  await run({ kind: "text", text: "Hi", waMessageId: "d1" });
  await run({ kind: "button", id: "reg_start" });
  await run({ kind: "text", text: "Thabo Mokoena" });
  await run({ kind: "text", text: "9001015800083" });
  await run({ kind: "list", id: "br_nongoma" });
  await run({ kind: "list", id: "pl_none" });
  assertEquals(db.tables.wa_sessions[0].state, "reg_consent");
  await run({ kind: "button", id: "consent_decline" });

  assert(!calls.includes("registerMember"), "registerMember must not run without consent");
  assertEquals(db.tables.wa_sessions[0].state, "welcome");
  const last = sent[sent.length - 1] as any;
  assert(String(last.body).includes("POPIA"), "decline copy missing");
});

Deno.test("Phase 5 helpers: plans, yes/no, orders and preferences", () => {
  assertEquals(classifyPlan("pl_plan_2"), "plan_2");
  assertEquals(classifyPlan("plan 5"), "plan_5");
  assertEquals(classifyPlan("Decide later"), "none");
  assertEquals(classifyPlan("banana"), null);

  assertEquals(parseYesNo({ kind: "button", id: "addon_yes", title: "Yes", waMessageId: "1" }), true);
  assertEquals(parseYesNo({ kind: "text", text: "yebo", waMessageId: "1" }), true);
  assertEquals(parseYesNo({ kind: "text", text: "maybe", waMessageId: "1" }), null);

  const orders = formatCowOrders(
    [{ id: "o1", item_name: "Nguni", amount: 8000, status: "ready_for_collection" }],
    "en",
  );
  assert(orders.includes("Nguni"), "order item missing");
  assert(orders.includes("Ready for collection"), "order status missing");
  assert(formatCowOrders([], "en").includes("no orders"), "empty order copy missing");

  const prefs = formatPrivacyPrefs(
    { sms: true, whatsapp: false, email: true, telephone: true, no_marketing: true },
    "en",
  );
  assert(prefs.includes("WhatsApp: off"), "WhatsApp preference missing");
  assert(prefs.includes("Marketing messages: off"), "marketing preference missing");
});

Deno.test("Phase 5 flow: order a cow, request credit and change privacy", async () => {
  const waId = "27820000011";
  const now = new Date("2026-12-03T10:00:00Z");
  const db = new FakeDb({
    wa_settings: [{ key: "session_ttl_minutes", value: "15" }],
    wa_sessions: [{
      wa_id: waId,
      state: "menu",
      context: {},
      language: "en",
      verified_until: new Date(now.getTime() + 10 * 60_000).toISOString(),
      last_inbound_at: null,
    }],
    wa_links: [{
      wa_id: waId,
      member_profile_id: "m1",
      language: "en",
      opt_in: true,
      verified_at: "2026-01-01T00:00:00Z",
      failed_attempts: 0,
      locked_until: null,
    }],
  });

  const sent: Outbound[] = [];
  const calls: { action: string; payload: any }[] = [];
  const item = { kind: "cow", id: "c1", name: "Nguni", price: 8000, branch: "ladysmith", branch_label: "Ladysmith" };
  const bot = (async (action: string, payload: any) => {
    calls.push({ action, payload });
    switch (action) {
      case "getCowShopCatalogue":
        return { enabled: true, items: [item], max_open_orders: 3 };
      case "getCowOrders":
        return [{ id: "o1", item_name: "Nguni", amount: 8000, status: "pending", branch_label: "Ladysmith" }];
      case "createCowOrder":
        return { order_id: "o1", item_name: "Nguni", amount: 8000, branch_label: "Ladysmith", reference: "ORD-ABC123" };
      case "getSavingsSummary":
        return {
          enabled: true,
          account: { id: "s1", account_number: "SA1", balance: 3000, status: "active" },
          monthly_amount: 0,
          credit_enabled: true,
          bank: { bank: "Capitec", account_name: "Tulnat", account_number: "1054980055" },
          open_requests: [],
          recent_requests: [],
        };
      case "createCowCreditRequest":
        return { request_id: "r1", item_name: "Nguni", item_price: 8000, shortfall: 5000, monthly_installment: 500, reference: "CR-ABC123" };
      case "getCommunicationPreferences":
        return { sms: true, whatsapp: true, email: true, telephone: true, no_marketing: false };
      case "updateCommunicationPreferences":
        return { channel: payload.channel, enabled: payload.enabled };
      case "getConsent":
        return { status: "active", accepted_at: "2026-01-01T00:00:00Z" };
      case "getPrivacyPolicy":
        return { version: "1.0", content: "We process your information to provide cover." };
      case "createPopiaRequest":
        return { request_id: "p1", type: payload.type, status: "submitted", reference: "PR-ABC123" };
      default:
        return {};
    }
  }) as any;

  const run = (message: any) =>
    handleInbound(waId, message, {
      db: db as any,
      bot,
      send: async (_to, outbound) => {
        sent.push(outbound);
      },
      now: () => now,
    });
  const lastText = () => {
    const texts = sent.filter((message) => message.type === "text");
    return texts.length ? String(texts[texts.length - 1].body ?? "") : "";
  };

  // 1: cow shop -> order -> confirm
  await run({ kind: "list", id: "cows", title: "Cow Shop" });
  assertEquals(db.tables.wa_sessions[0].state, "cows");
  const shopButtons = sent[sent.length - 1] as any;
  assert(shopButtons.buttons.some((button: any) => button.id === "cow_order"), "order button missing");

  await run({ kind: "button", id: "cow_order" });
  assertEquals(db.tables.wa_sessions[0].state, "cow_order_pick");
  await run({ kind: "list", id: "ord_cow_c1" });
  assertEquals(db.tables.wa_sessions[0].state, "cow_order_confirm");
  await run({ kind: "button", id: "cow_order_yes" });
  const order = calls.find((call) => call.action === "createCowOrder");
  assert(!!order, "createCowOrder was not called");
  assertEquals(order!.payload.item_kind, "cow");
  assertEquals(order!.payload.item_id, "c1");
  assert(lastText().includes("ORD-ABC123"), "order reference missing");
  assertEquals(db.tables.wa_sessions[0].state, "menu");

  // 2: savings -> credit request with savings applied
  await run({ kind: "list", id: "savings", title: "Savings" });
  assertEquals(db.tables.wa_sessions[0].state, "savings");
  await run({ kind: "button", id: "sav_credit" });
  assertEquals(db.tables.wa_sessions[0].state, "credit_pick");
  await run({ kind: "list", id: "cr_cow_c1" });
  assertEquals(db.tables.wa_sessions[0].state, "credit_installment");
  assert(
    sent.some((message) => message.type === "text" && String(message.body).includes(money(5000))),
    "shortfall summary missing",
  );
  await run({ kind: "text", text: "500" });
  assertEquals(db.tables.wa_sessions[0].state, "credit_reason");
  await run({ kind: "text", text: "Funeral transport" });
  assertEquals(db.tables.wa_sessions[0].state, "credit_confirm");
  await run({ kind: "button", id: "credit_submit" });
  const credit = calls.find((call) => call.action === "createCowCreditRequest");
  assert(!!credit, "createCowCreditRequest was not called");
  assertEquals(credit!.payload.item_kind, "cow");
  assertEquals(credit!.payload.monthly_installment, 500);
  assertEquals(credit!.payload.reason, "Funeral transport");
  assert(lastText().includes("CR-ABC123"), "credit reference missing");

  // 5: privacy -> communication preference
  await run({ kind: "list", id: "privacy", title: "Privacy" });
  assertEquals(db.tables.wa_sessions[0].state, "privacy");
  await run({ kind: "list", id: "privacy_prefs" });
  assertEquals(db.tables.wa_sessions[0].state, "privacy_prefs");
  await run({ kind: "list", id: "pref_whatsapp" });
  const pref = calls.find((call) => call.action === "updateCommunicationPreferences");
  assert(!!pref, "updateCommunicationPreferences was not called");
  assertEquals(pref!.payload.channel, "whatsapp");
  assertEquals(pref!.payload.enabled, false);
  assertEquals(db.tables.wa_sessions[0].state, "privacy_prefs");

  // 2: data access request (back to the menu, then Privacy -> Data request)
  await run({ kind: "list", id: "menu" });
  await run({ kind: "list", id: "privacy" });
  await run({ kind: "list", id: "privacy_request" });
  assertEquals(db.tables.wa_sessions[0].state, "privacy_request");
  await run({ kind: "list", id: "popia_access" });
  assertEquals(db.tables.wa_sessions[0].state, "privacy_confirm");
  await run({ kind: "button", id: "privacy_submit" });
  const popia = calls.find((call) => call.action === "createPopiaRequest");
  assert(!!popia, "createPopiaRequest was not called");
  assertEquals(popia!.payload.type, "access");
  assert(lastText().includes("PR-ABC123"), "privacy request reference missing");
  assertEquals(db.tables.wa_sessions[0].state, "menu");
});
