import {
  branchAllowed,
  channelEnabled,
  DEFAULT_CHANNEL_CONFIG,
  parseChannelConfig,
} from "./channelConfig.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

Deno.test("missing settings fall back to the documented defaults", () => {
  assertEquals(parseChannelConfig([]), DEFAULT_CHANNEL_CONFIG);
  assertEquals(parseChannelConfig(null), DEFAULT_CHANNEL_CONFIG);
});

Deno.test("flags accept 1/true/yes/on and 0/false/no/off", () => {
  const config = parseChannelConfig([
    { key: "cow_shop_enabled", value: "0" },
    { key: "savings_enabled", value: "yes" },
    { key: "savings_credit_enabled", value: "off" },
    { key: "stokvel_enabled", value: "true" },
  ]);
  assertEquals(config.cowShopEnabled, false);
  assertEquals(config.savingsEnabled, true);
  assertEquals(config.savingsCreditEnabled, false);
  assertEquals(config.stokvelEnabled, true);
});

Deno.test("unknown flag values keep the default instead of flipping the channel", () => {
  const config = parseChannelConfig([
    { key: "cow_shop_enabled", value: "maybe" },
    { key: "savings_enabled", value: "" },
  ]);
  assertEquals(config.cowShopEnabled, DEFAULT_CHANNEL_CONFIG.cowShopEnabled);
  assertEquals(config.savingsEnabled, DEFAULT_CHANNEL_CONFIG.savingsEnabled);
});

Deno.test("branch allowlist is a clean lower-case list", () => {
  const config = parseChannelConfig([
    { key: "cow_shop_branches", value: '["Ladysmith", "durban", "durban", ""]' },
  ]);
  assertEquals(config.cowShopBranches, ["ladysmith", "durban"]);
  assert(branchAllowed(config, "DURBAN"), "branch match should ignore case");
  assert(!branchAllowed(config, "nongoma"), "unlisted branch must be refused");
  assert(!branchAllowed(config, null), "a missing branch is not allowed by a list");
});

Deno.test("empty or malformed branch settings allow every branch", () => {
  assertEquals(parseChannelConfig([{ key: "cow_shop_branches", value: "[]" }]).cowShopBranches, []);
  assertEquals(parseChannelConfig([{ key: "cow_shop_branches", value: "not json" }]).cowShopBranches, []);
  assert(branchAllowed(DEFAULT_CHANNEL_CONFIG, "ladysmith"), "default should allow all branches");
});

Deno.test("open-order limit must be a positive integer", () => {
  assertEquals(parseChannelConfig([{ key: "cow_order_max_open", value: "5" }]).cowOrderMaxOpen, 5);
  assertEquals(parseChannelConfig([{ key: "cow_order_max_open", value: "0" }]).cowOrderMaxOpen, 3);
  assertEquals(parseChannelConfig([{ key: "cow_order_max_open", value: "2.5" }]).cowOrderMaxOpen, 3);
  assertEquals(parseChannelConfig([{ key: "cow_order_max_open", value: "many" }]).cowOrderMaxOpen, 3);
});

Deno.test("channelEnabled reads the matching flag", () => {
  const config = parseChannelConfig([
    { key: "cow_shop_enabled", value: "0" },
    { key: "savings_enabled", value: "1" },
    { key: "stokvel_enabled", value: "0" },
  ]);
  assert(!channelEnabled(config, "cows"), "cow shop should be off");
  assert(channelEnabled(config, "savings"), "savings should be on");
  assert(!channelEnabled(config, "stokvel"), "stokvel should be off");
});
