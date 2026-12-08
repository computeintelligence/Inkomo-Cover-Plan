-- WhatsApp member channel — Phase 3 configuration (cow shop, savings, stokvel).
--
-- Apply with: supabase db push
--
-- Additive only. This migration seeds the operator settings that switch each
-- Phase 3 channel on, plus the cow-shop branch allowlist and open-order limit.
-- It also adds the lookup indexes the Bot API uses and an optional `channel`
-- marker on the two tables the chat will write to, so staff can tell a
-- WhatsApp-originated order or credit request from one captured in the portal.
--
-- The bot never stores prices or contribution amounts here. It reads them from
-- the app's own tables (cows.price, cow_combos.combo_price,
-- savings_accounts.balance, stokvels.monthly_contribution,
-- stokvelt_contributions.amount) so the chat and the web app agree.

-- ---------------------------------------------------------------------------
-- Operator settings
-- ---------------------------------------------------------------------------

insert into public.wa_settings (key, value) values
  ('cow_shop_enabled', '1'),
  ('cow_shop_branches', '[]'),
  ('cow_order_max_open', '3'),
  ('savings_enabled', '1'),
  ('savings_credit_enabled', '1'),
  ('stokvel_enabled', '1')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Lookup indexes for the Bot API
-- ---------------------------------------------------------------------------

create index if not exists cows_branch_status_idx
  on public.cows (branch, status);

create index if not exists cow_combos_branch_active_idx
  on public.cow_combos (branch, is_active);

create index if not exists cow_orders_member_created_idx
  on public.cow_orders (member_profile_id, created_date desc);

create index if not exists cow_credit_requests_member_created_idx
  on public.cow_credit_requests (member_profile_id, created_date desc);

create index if not exists savings_accounts_member_idx
  on public.savings_accounts (member_profile_id);

create index if not exists stokvels_branch_status_idx
  on public.stokvels (branch, status);

create index if not exists stokvelt_members_phone_idx
  on public.stokvelt_members (phone);

create index if not exists stokvelt_contributions_member_month_idx
  on public.stokvelt_contributions (stokvel_member_id, month desc);

-- ---------------------------------------------------------------------------
-- Additive origin markers on the app's own tables
-- ---------------------------------------------------------------------------

alter table public.cow_orders
  add column if not exists channel text not null default 'app';

alter table public.cow_credit_requests
  add column if not exists channel text not null default 'app';
