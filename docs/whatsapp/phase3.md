# Phase 3 — cow shop, savings and stokvel: configuration

This phase starts with configuration, not new transactions. It adds the
operator switches, lookup indexes and read-only Bot API endpoints the cow shop,
savings and stokvel conversations need. The chat now shows live catalogue,
balance and group information; ordering, credit requests and stokvel changes
stay with staff (reply **AGENT**) until the next slice.

## What is configured

All values live in `public.wa_settings`, the same operator-editable table Phase
1 introduced. Apply `supabase/migrations/20261203140000_whatsapp_channel_phase3_config.sql`
with `supabase db push`; it seeds these rows and leaves existing values alone
(`on conflict do nothing`).

| Key | Default | Meaning |
|---|---|---|
| `cow_shop_enabled` | `1` | Show the cow shop menu and catalogue |
| `cow_shop_branches` | `[]` | JSON array of branch ids allowed in the cow shop; `[]` means every branch |
| `cow_order_max_open` | `3` | Maximum open cow orders a member may have before the bot asks them to wait |
| `savings_enabled` | `1` | Show the savings balance and banking details |
| `savings_credit_enabled` | `1` | Offer the cow-credit request flow |
| `stokvel_enabled` | `1` | Show stokvel groups and contribution history |

Flags accept `1`/`true`/`yes`/`on` and `0`/`false`/`no`/`off`. A missing or
malformed value falls back to the default in `_shared/channelConfig.ts`, so a bad
setting never breaks the conversation.

Example — cow shop only for Ladysmith and Durban, limit two open orders:

```sql
update public.wa_settings set value = '["ladysmith","durban"]' where key = 'cow_shop_branches';
update public.wa_settings set value = '2' where key = 'cow_order_max_open';
```

## Where the numbers come from

The bot does not hardcode prices or contribution amounts. The Bot API reads the
app's own tables:

| Channel | Source table | Fields used |
|---|---|---|
| Cow shop | `cows` | `price`, `breed`, `tag_number`, `branch`, `status = 'available'` |
| Cow shop | `cow_combos` | `combo_price`, `name`, `branch`, `is_active = true` |
| Savings | `savings_accounts` | `balance`, `account_number`, `status` |
| Savings | `member_profiles` | `cow_savings`, `cow_savings_amount` |
| Savings | `cow_credit_requests` | open requests (`pending`, `approved`) |
| Stokvel | `stokvels` | `name`, `branch`, `combo_name`, `combo_price`, `monthly_contribution` |
| Stokvel | `stokvelt_members` | membership matched by the member's phone |
| Stokvel | `stokvelt_contributions` | last 12 months, paid total and paid months |

Bank details come from `_shared/catalogue.ts` (`BANK.cow`), the same mirror the
payment instructions use. If the account changes in the web app, update the
mirror too (see `setup.md` section 7).

## Bot API endpoints

All four are server-to-server (`X-Bot-Secret`) and the member-specific three
require a linked, verified WhatsApp number.

| Action | Member required | Returns |
|---|---|---|
| `getChannelConfig` | No | The parsed Phase 3 switches and limits |
| `getCowShopCatalogue` | Yes | Available cows and active combos, filtered by the branch allowlist, sorted by price |
| `getSavingsSummary` | Yes | Savings balance, account number, status, monthly cow-savings amount, open credit requests and the savings bank details |
| `getStokvelSummary` | Yes | Active groups the member belongs to, with target combo, monthly contribution and paid total |

Each member-specific call writes a `popia_audit_logs` row with
`device = 'whatsapp'` and `user_role = 'member'`.

## What the member sees

- **Cow Shop** — up to ten available animals and combos with price and branch,
  plus a note to reply **AGENT** to order.
- **Savings & Credit** — balance, status, monthly cow-savings amount, whether
  credit requests are open, any open requests, and the Capitec savings account.
- **Stokvel** — each active group, its target combo and price, the monthly
  contribution and how much the member has paid.

A channel switched off in `wa_settings` shows a short "not available right now"
message and points the member to **AGENT**.

## Schema additions

The migration also adds lookup indexes for the queries above and an optional
`channel` marker (`text not null default 'app'`) on `cow_orders` and
`cow_credit_requests`, so staff can later tell a WhatsApp order or credit
request from one captured in the portal. Existing rows keep `'app'`.

## Next slice

1. Cow shop ordering (create `cow_orders`, enforce `cow_order_max_open`, proof
   of payment, admin confirmation).
2. Cow-credit requests from savings (`cow_credit_requests`, staff approval).
3. Stokvel join/leave and contribution proof, writing the same
   `stokvelt_contributions` rows staff review.

## Local checks

```bash
docker run --rm -v "$PWD":/app -w /app denoland/deno:alpine \
  sh -ec "deno check --node-modules-dir=none supabase/functions/bot-api/index.ts \
    supabase/functions/wa-webhook/index.ts supabase/functions/wa-send/index.ts && \
    deno test --node-modules-dir=none supabase/functions/_shared/"
```
