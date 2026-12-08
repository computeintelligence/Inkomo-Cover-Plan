import { brandAsset } from "@/lib/brandAssets";
// Plan images (livestock & grocery)
const IMG_COWS = brandAsset("285d2b463_generated_image.png");
const IMG_GOAT_SHEEP = brandAsset("f2075d596_generated_image.png");
const IMG_GROCERY = brandAsset("6cf36cb93_generated_image.png");

export const PLANS = {
  plan_1: {
    id: "plan_1",
    name: "Plan 1 – Family Cover",
    price: 240,
    members: 4,
    ageRange: "0–60",
    benefit: "1 Cow Per Member (4 Cows Total)",
    benefitType: "cow",
    description: "Family funeral cover for up to 4 members aged 0–60. Each member gets 1 cow benefit.",
    color: "primary",
    image: IMG_COWS,
  },
  plan_2: {
    id: "plan_2",
    name: "Plan 2 – Pensioner Cover",
    price: 140,
    members: 1,
    ageRange: "60–84",
    benefit: "1 Cow Per Member",
    benefitType: "cow",
    description: "Pensioner funeral cover for ages 60–84. Includes 1 cow benefit per member.",
    color: "secondary",
    image: IMG_COWS,
  },
  plan_3: {
    id: "plan_3",
    name: "Plan 3 – Individual Cover",
    price: 65,
    members: 1,
    ageRange: "0–60",
    benefit: "1 Cow Per Member",
    benefitType: "cow",
    description: "Affordable individual funeral cover for ages 0–60. Includes 1 cow benefit.",
    color: "accent",
    image: IMG_COWS,
  },
  plan_4: {
    id: "plan_4",
    name: "Plan 4 – Grocery Cover",
    price: 45,
    members: 1,
    ageRange: "0–60",
    benefit: "R5,000 Grocery Payout",
    benefitType: "grocery",
    description: "Standalone grocery benefit. On a covered event the family receives a R5,000 grocery payout.",
    color: "accent",
    image: IMG_GROCERY,
  },
  plan_5: {
    id: "plan_5",
    name: "Plan 5 – Goat Benefit",
    price: 35,
    members: 1,
    ageRange: "0–60",
    benefit: "1 Goat or Sheep per Member (worth R3,000)",
    benefitType: "goat",
    description: "Standalone goat/sheep benefit. On a covered event the family receives 1 goat or sheep (worth R3,000).",
    color: "secondary",
    image: IMG_GOAT_SHEEP,
  },
  pack_pensioner: {
    id: "pack_pensioner",
    name: "Pensioner Pack",
    price: 450,
    members: 1,
    ageRange: "60–84",
    benefit: "1 Cow + Grocery (R5,000) + 1 Goat",
    benefitType: "both",
    description: "All-in-one pensioner pack: 1 cow, R5,000 grocery payout and 1 goat benefit, for ages 60–84.",
    color: "primary",
    image: IMG_COWS,
    isPack: true,
  },
  pack_family: {
    id: "pack_family",
    name: "Family Plan Pack",
    price: 650,
    members: 10,
    ageRange: "0–60",
    benefit: "1 Cow Per Member (10 Cows Total)",
    benefitType: "cow",
    description: "Extended family pack covering up to 10 members aged 0–60. Each member gets 1 cow benefit.",
    color: "primary",
    image: IMG_COWS,
    isPack: true,
  },
};

export const ADMIN_FEE = 50;
export const WAITING_PERIOD_MONTHS = 6;
export const EXTENDED_FAMILY_FEE = 50;
export const GOAT_ADDON_FEE = 35;
export const GROCERY_ADDON_FEE = 45;
export const COW_ADDON_FEE = 65;
export const GOAT_ADDON_VALUE = 3000;
export const GROCERY_ADDON_VALUE = 5000;
export const COW_ADDON_VALUE = 15000;

/** Packs (bundled combinations) */
export const PACKS = [PLANS.pack_pensioner, PLANS.pack_family];

/** Add-on definitions for display in the UI */
export const ADDONS = [
  {
    id: "cow_addon",
    label: "Cow Benefit",
    description: "Family receives 1 cow on a covered event",
    icon: "Beef",
    fee: COW_ADDON_FEE,
    value: COW_ADDON_VALUE,
  },
  {
    id: "grocery_addon",
    label: "Grocery Cover",
    description: "Family receives R5,000 grocery payout on a covered event",
    icon: "ShoppingCart",
    fee: GROCERY_ADDON_FEE,
    value: GROCERY_ADDON_VALUE,
  },
  {
    id: "goat_addon",
    label: "Goat Benefit",
    description: "Family receives 1 goat (worth R3,000) on a covered event",
    icon: "Beef",
    fee: GOAT_ADDON_FEE,
    value: GOAT_ADDON_VALUE,
  },
];

/** Get all active plans for a member (supports multi-plan) */
export function getMemberPlans(member) {
  if (!member) return [];
  // Use plans array if present, else fall back to single plan
  const arr = Array.isArray(member.plans) && member.plans.length > 0
    ? member.plans
    : member.plan && member.plan !== "none" ? [member.plan] : [];
  return arr.map((id) => PLANS[id]).filter(Boolean);
}

/** Total monthly premium for all selected plans + add-ons (quantities supported).
 *  Plans array supports duplicates (e.g. 2× Plan 1 = ["plan_1","plan_1"]).
 *  Add-ons use grocery_addon_qty / goat_addon_qty (falls back to legacy boolean). */
export function getTotalMonthlyPremium(member) {
  if (!member) return 0;
  const activePlans = getMemberPlans(member);
  const planIds = Array.isArray(member.plans) ? member.plans : (member.plan && member.plan !== "none" ? [member.plan] : []);
  const basePremium = activePlans.reduce((sum, p) => sum + p.price, 0);
  const groceryQty = Number(member.grocery_addon_qty) || (member.grocery_addon && !planIds.includes("plan_4") ? 1 : 0);
  const goatQty = Number(member.goat_addon_qty) || (member.goat_addon && !planIds.includes("plan_5") ? 1 : 0);
  return basePremium + groceryQty * GROCERY_ADDON_FEE + goatQty * GOAT_ADDON_FEE;
}

export function getPlanPrice(plan) {
  const p = PLANS[plan];
  if (!p) return 0;
  return p.price;
}

export function formatCurrency(amount) {
  return `R${Number(amount).toLocaleString("en-ZA")}`;
}

/** Compute age from SA ID number (13 digits) or date of birth */
export function getAgeFromIdOrDob(idNumber, dob) {
  const today = new Date();
  if (idNumber && /^\d{13}$/.test(String(idNumber).trim())) {
    const id = String(idNumber).trim();
    let year = parseInt(id.substring(0, 2), 10);
    const month = parseInt(id.substring(2, 4), 10);
    const day = parseInt(id.substring(4, 6), 10);
    year = year <= today.getFullYear() % 100 ? 2000 + year : 1900 + year;
    const birth = new Date(year, month - 1, day);
    if (isNaN(birth)) return null;
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  }
  if (dob) {
    const birth = new Date(dob);
    if (!isNaN(birth)) {
      let age = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
      return age;
    }
  }
  return null;
}

/** Parse age range string like "0–60" or "60-84" into [min, max] */
function parseAgeRange(range) {
  const match = String(range).match(/(\d+)\s*[–-]\s*(\d+)/);
  if (!match) return [0, 999];
  return [parseInt(match[1], 10), parseInt(match[2], 10)];
}

/**
 * Determine the effective plan for a beneficiary based on age rules.
 * If the beneficiary's age exceeds the assigned plan's age range,
 * they are reallocated to the appropriate plan (pensioner or individual).
 */
export function getEffectivePlan(beneficiary) {
  const assignedPlan = PLANS[beneficiary.plan];
  if (!assignedPlan || beneficiary.plan === "none") return null;
  const age = getAgeFromIdOrDob(beneficiary.id_number, beneficiary.date_of_birth);
  if (age === null) return assignedPlan;
  const [minAge, maxAge] = parseAgeRange(assignedPlan.ageRange);
  if (age > maxAge) {
    if (age >= 60 && age <= 84) return PLANS.plan_2; // pensioner
    return PLANS.plan_3; // individual
  }
  return assignedPlan;
}

/**
 * Calculate total beneficiaries premium with group-plan and age-aware rules.
 *
 * - Group plans (members > 1, e.g. Plan 1 Family Cover) are charged ONCE
 *   per group of up to N members, not per beneficiary.
 * - If a group plan exceeds its member limit, overflow beneficiaries are
 *   priced at the individual plan rate (Plan 3).
 * - Individual plans are charged per beneficiary.
 * - Add-ons (cow, grocery, goat) and extended family fees are per-beneficiary.
 */
export function calculateBeneficiariesPremium(beneficiaries) {
  if (!beneficiaries || beneficiaries.length === 0) return 0;

  // Determine effective plan for each beneficiary (age-based reallocation)
  const effectivePlans = beneficiaries.map((b) => getEffectivePlan(b));

  // Group by effective plan
  const groups = {};
  effectivePlans.forEach((plan, i) => {
    const planId = plan ? plan.id : "none";
    if (!groups[planId]) groups[planId] = [];
    groups[planId].push(i);
  });

  let total = 0;
  Object.entries(groups).forEach(([planId, indices]) => {
    if (planId === "none") return;
    const plan = PLANS[planId];
    if (!plan) return;

    if (plan.members > 1) {
      // Group/family plan: one price covers up to `plan.members` people
      if (indices.length <= plan.members) {
        total += plan.price;
      } else {
        // First group + overflow at individual rate
        total += plan.price;
        const overflow = indices.length - plan.members;
        total += overflow * PLANS.plan_3.price;
      }
    } else {
      // Individual plan: charge per beneficiary
      total += plan.price * indices.length;
    }
  });

  // Add-ons and extended fee — per beneficiary
  beneficiaries.forEach((b) => {
    if (b.cow_addon) total += COW_ADDON_FEE;
    if (b.grocery_addon) total += GROCERY_ADDON_FEE;
    if (b.goat_addon) total += GOAT_ADDON_FEE;
    if (b.is_extended) total += EXTENDED_FAMILY_FEE;
  });

  return total;
}