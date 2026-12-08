// Phase 3 channel configuration: cow shop, savings and stokvel.
//
// Operators edit these rows in public.wa_settings. Parsing is deliberately
// forgiving: a missing or malformed row falls back to the documented default so
// a bad setting can never break the conversation.
//
// Prices, balances and contribution amounts are NOT configured here. The bot
// reads those from the app's own tables (cows, cow_combos, savings_accounts,
// stokvels, stokvelt_contributions) so the chat and the web app always agree.

export interface ChannelConfig {
  /** Show the cow shop menu and catalogue. */
  cowShopEnabled: boolean;
  /** Branch ids allowed in the cow shop; empty means every branch. */
  cowShopBranches: string[];
  /** Maximum open cow orders a member may have before the bot asks them to wait. */
  cowOrderMaxOpen: number;
  /** Show the savings balance and banking details. */
  savingsEnabled: boolean;
  /** Offer the cow-credit request flow. */
  savingsCreditEnabled: boolean;
  /** Show stokvel groups and contribution history. */
  stokvelEnabled: boolean;
}

export const DEFAULT_CHANNEL_CONFIG: ChannelConfig = {
  cowShopEnabled: true,
  cowShopBranches: [],
  cowOrderMaxOpen: 3,
  savingsEnabled: true,
  savingsCreditEnabled: true,
  stokvelEnabled: true,
};

export type Channel = "cows" | "savings" | "stokvel";

type SettingRow = { key: string; value: string };

const TRUTHY = new Set(["1", "true", "yes", "on"]);
const FALSY = new Set(["0", "false", "no", "off"]);

export function parseChannelConfig(rows: SettingRow[] | null | undefined): ChannelConfig {
  const map = new Map<string, string>();
  for (const row of rows ?? []) map.set(row.key, String(row.value ?? ""));

  return {
    cowShopEnabled: parseFlag(map.get("cow_shop_enabled"), DEFAULT_CHANNEL_CONFIG.cowShopEnabled),
    cowShopBranches: parseBranches(map.get("cow_shop_branches")),
    cowOrderMaxOpen: parsePositiveInt(
      map.get("cow_order_max_open"),
      DEFAULT_CHANNEL_CONFIG.cowOrderMaxOpen,
    ),
    savingsEnabled: parseFlag(map.get("savings_enabled"), DEFAULT_CHANNEL_CONFIG.savingsEnabled),
    savingsCreditEnabled: parseFlag(
      map.get("savings_credit_enabled"),
      DEFAULT_CHANNEL_CONFIG.savingsCreditEnabled,
    ),
    stokvelEnabled: parseFlag(map.get("stokvel_enabled"), DEFAULT_CHANNEL_CONFIG.stokvelEnabled),
  };
}

export function channelEnabled(config: ChannelConfig, channel: Channel): boolean {
  switch (channel) {
    case "cows":
      return config.cowShopEnabled;
    case "savings":
      return config.savingsEnabled;
    case "stokvel":
      return config.stokvelEnabled;
  }
}

/** True when the branch may appear in the cow shop. An empty allowlist allows all. */
export function branchAllowed(
  config: ChannelConfig,
  branch: string | null | undefined,
): boolean {
  if (!config.cowShopBranches.length) return true;
  if (!branch) return false;
  return config.cowShopBranches.includes(String(branch).trim().toLowerCase());
}

function parseFlag(raw: string | undefined, fallback: boolean): boolean {
  const value = String(raw ?? "").trim().toLowerCase();
  if (TRUTHY.has(value)) return true;
  if (FALSY.has(value)) return false;
  return fallback;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(String(raw ?? "").trim());
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

function parseBranches(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(
        parsed
          .map((value) => String(value).trim().toLowerCase())
          .filter(Boolean),
      ),
    ];
  } catch {
    return [];
  }
}
