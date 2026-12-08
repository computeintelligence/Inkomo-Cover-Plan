-- WhatsApp member channel — Phase 5 self-service.
--
-- Apply with: supabase db push
--
-- Additive only. This migration seeds the operator settings the self-service
-- flows and the scheduled reminders need, and adds the lookup indexes the Bot
-- API and the reminder job use. No existing column or row is changed.

-- ---------------------------------------------------------------------------
-- Operator settings
-- ---------------------------------------------------------------------------

insert into public.wa_settings (key, value) values
  ('cow_credit_max_open', '1'),
  ('premium_reminder_day', '25'),
  ('waiting_period_alerts_enabled', '1'),
  ('popia_requests_enabled', '1')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Lookup indexes
-- ---------------------------------------------------------------------------

create index if not exists cow_orders_member_created_idx
  on public.cow_orders (member_profile_id, created_date desc);

create index if not exists cow_credit_requests_member_created_idx
  on public.cow_credit_requests (member_profile_id, created_date desc);

create index if not exists popia_requests_member_requested_idx
  on public.popia_requests (member_profile_id, requested_at desc);

create index if not exists popia_communication_preferences_member_idx
  on public.popia_communication_preferences (member_profile_id);
