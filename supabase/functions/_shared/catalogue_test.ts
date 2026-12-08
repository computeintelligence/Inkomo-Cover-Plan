import { addonEntries, monthlyPremium, planEntries } from "./catalogue.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}

Deno.test("planEntries counts duplicate plan ids as quantity", () => {
  const entries = planEntries({ plans: ["plan_1", "plan_1", "plan_3"] });
  assertEquals(entries.map((p) => [p.id, p.quantity]), [["plan_1", 2], ["plan_3", 1]]);
});

Deno.test("planEntries falls back to the legacy single plan field", () => {
  const entries = planEntries({ plan: "plan_2", plans: [] });
  assertEquals(entries.map((p) => [p.id, p.quantity]), [["plan_2", 1]]);
});

Deno.test("monthlyPremium matches the app's calculation", () => {
  assertEquals(monthlyPremium({ plans: ["plan_1"] }), 240);
  assertEquals(monthlyPremium({ plans: ["plan_1", "plan_1"] }), 480);
  assertEquals(monthlyPremium({ plans: ["plan_1"], grocery_addon_qty: 2, goat_addon_qty: 1 }), 240 + 90 + 35);
  assertEquals(monthlyPremium({ plan: "none" }), 0);
});

Deno.test("addonEntries ignores the legacy grocery flag when plan_4 already includes it", () => {
  assertEquals(addonEntries({ plans: ["plan_4"], grocery_addon: true }), []);
  assertEquals(addonEntries({ plans: ["plan_5"], goat_addon: true }), []);
});

Deno.test("addonEntries keeps quantities", () => {
  const addons = addonEntries({ plans: ["plan_1"], grocery_addon_qty: 2, goat_addon_qty: 3 });
  assertEquals(addons.map((a) => [a.id, a.quantity, a.fee]), [
    ["grocery_addon", 2, 45],
    ["goat_addon", 3, 35],
  ]);
});
