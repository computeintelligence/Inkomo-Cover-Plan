// Plan, add-on and banking definitions used by the Bot API.
//
// SOURCE OF TRUTH: src/lib/plans.js (plans, add-ons, fees) and
// src/components/member/SubmitPaymentTab.jsx (bank details). Supabase Edge
// Functions cannot import from the Vite source tree, so this file mirrors those
// definitions. If a price, benefit or bank account changes in the web app,
// change it here too — the bot must never invent a price.

export interface Plan {
  id: string;
  name: string;
  price: number;
  members: number;
  ageRange: string;
  benefit: string;
  benefitType: "cow" | "grocery" | "goat" | "both";
}

export const PLANS: Record<string, Plan> = {
  plan_1: {
    id: "plan_1",
    name: "Plan 1 – Family Cover",
    price: 240,
    members: 4,
    ageRange: "0–60",
    benefit: "1 Cow Per Member (4 Cows Total)",
    benefitType: "cow",
  },
  plan_2: {
    id: "plan_2",
    name: "Plan 2 – Pensioner Cover",
    price: 140,
    members: 1,
    ageRange: "60–84",
    benefit: "1 Cow Per Member",
    benefitType: "cow",
  },
  plan_3: {
    id: "plan_3",
    name: "Plan 3 – Individual Cover",
    price: 65,
    members: 1,
    ageRange: "0–60",
    benefit: "1 Cow Per Member",
    benefitType: "cow",
  },
  plan_4: {
    id: "plan_4",
    name: "Plan 4 – Grocery Cover",
    price: 45,
    members: 1,
    ageRange: "0–60",
    benefit: "R5,000 Grocery Payout",
    benefitType: "grocery",
  },
  plan_5: {
    id: "plan_5",
    name: "Plan 5 – Goat Benefit",
    price: 35,
    members: 1,
    ageRange: "0–60",
    benefit: "1 Goat or Sheep per Member (worth R3,000)",
    benefitType: "goat",
  },
  pack_pensioner: {
    id: "pack_pensioner",
    name: "Pensioner Pack",
    price: 450,
    members: 1,
    ageRange: "60–84",
    benefit: "1 Cow + Grocery (R5,000) + 1 Goat",
    benefitType: "both",
  },
  pack_family: {
    id: "pack_family",
    name: "Family Plan Pack",
    price: 650,
    members: 10,
    ageRange: "0–60",
    benefit: "1 Cow Per Member (10 Cows Total)",
    benefitType: "cow",
  },
};

export const GROCERY_ADDON_FEE = 45;
export const GOAT_ADDON_FEE = 35;
export const COW_ADDON_FEE = 65;
export const ADMIN_FEE = 50;
export const WAITING_PERIOD_MONTHS = 6;
export const EXTENDED_FAMILY_FEE = 50;

export interface BankDetails {
  bank: string;
  account_name: string;
  account_number: string;
  account_type: string;
  purpose: string;
}

export const BANK: Record<"plan" | "cow", BankDetails> = {
  plan: {
    bank: "FNB",
    account_name: "Tulnat Livestock",
    account_number: "63139202864",
    account_type: "Cheque",
    purpose: "Monthly plan premium",
  },
  cow: {
    bank: "Capitec Business",
    account_name: "Tulnat Livestock",
    account_number: "1054980055",
    account_type: "Cheque",
    purpose: "Cow savings",
  },
};

export interface MemberPlanInput {
  plan?: string | null;
  plans?: string[] | null;
  grocery_addon?: boolean | null;
  grocery_addon_qty?: number | null;
  goat_addon?: boolean | null;
  goat_addon_qty?: number | null;
}

export function memberPlanIds(member: MemberPlanInput): string[] {
  if (!member) return [];
  if (Array.isArray(member.plans) && member.plans.length > 0) return member.plans;
  return member.plan && member.plan !== "none" ? [member.plan] : [];
}

export interface PlanEntry extends Plan {
  quantity: number;
}

/** One entry per distinct plan, with duplicates in `plans` counted as quantity. */
export function planEntries(member: MemberPlanInput): PlanEntry[] {
  const counts = new Map<string, number>();
  for (const id of memberPlanIds(member)) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const entries: PlanEntry[] = [];
  for (const [id, quantity] of counts) {
    const plan = PLANS[id];
    if (plan) entries.push({ ...plan, quantity });
  }
  return entries;
}

export interface AddonEntry {
  id: "grocery_addon" | "goat_addon";
  label: string;
  quantity: number;
  fee: number;
}

export function addonEntries(member: MemberPlanInput): AddonEntry[] {
  const planIds = memberPlanIds(member);
  const groceryQty = Number(member?.grocery_addon_qty) ||
    (member?.grocery_addon && !planIds.includes("plan_4") ? 1 : 0);
  const goatQty = Number(member?.goat_addon_qty) ||
    (member?.goat_addon && !planIds.includes("plan_5") ? 1 : 0);
  const addons: AddonEntry[] = [];
  if (groceryQty > 0) {
    addons.push({ id: "grocery_addon", label: "Grocery Cover", quantity: groceryQty, fee: GROCERY_ADDON_FEE });
  }
  if (goatQty > 0) {
    addons.push({ id: "goat_addon", label: "Goat Benefit", quantity: goatQty, fee: GOAT_ADDON_FEE });
  }
  return addons;
}

/** Total monthly premium, matching getTotalMonthlyPremium() in src/lib/plans.js. */
export function monthlyPremium(member: MemberPlanInput): number {
  const base = planEntries(member).reduce((sum, p) => sum + p.price * p.quantity, 0);
  const addons = addonEntries(member).reduce((sum, a) => sum + a.fee * a.quantity, 0);
  return base + addons;
}
