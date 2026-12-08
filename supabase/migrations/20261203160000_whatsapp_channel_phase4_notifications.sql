-- WhatsApp member channel — Phase 4 notifications, handover and admin view.
--
-- Apply with: supabase db push
--
-- Additive only. This migration seeds the notification switches, adds the
-- retry/bookkeeping columns the notification sender needs, and lets staff read
-- the bot's own tables for the admin WhatsApp status screen. Members still have
-- no access: every staff policy is gated on public.is_staff(), and the service
-- role keeps full access for the Edge Functions.

-- ---------------------------------------------------------------------------
-- Operator settings
-- ---------------------------------------------------------------------------

insert into public.wa_settings (key, value) values
  ('notifications_enabled', '1'),
  ('payment_reminders_enabled', '1'),
  ('claim_updates_enabled', '1'),
  ('order_updates_enabled', '1'),
  ('admin_reply_delivery_enabled', '1'),
  ('rate_limit_per_hour', '40')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Notification bookkeeping
-- ---------------------------------------------------------------------------

alter table public.wa_notifications
  add column if not exists attempts integer not null default 0,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists wa_notifications_member_created_idx
  on public.wa_notifications (member_profile_id, created_at desc);

create index if not exists wa_notifications_template_created_idx
  on public.wa_notifications (template_name, created_at desc);

-- The app tables were migrated from the old backend without an id default, so
-- an insert that omits the id fails. The handover is written from both sides
-- (bot, staff reply, member portal chat); a default keeps all three writable
-- without changing any existing row.
alter table public.messages
  alter column id set default encode(gen_random_bytes(12), 'hex');

-- ---------------------------------------------------------------------------
-- Staff read access for the admin WhatsApp status view
-- ---------------------------------------------------------------------------

grant select on public.wa_links to authenticated;
grant select on public.wa_messages to authenticated;
grant select on public.wa_notifications to authenticated;
grant select on public.wa_settings to authenticated;

drop policy if exists wa_links_staff_read on public.wa_links;
create policy wa_links_staff_read on public.wa_links
  for select to authenticated using (public.is_staff());

drop policy if exists wa_messages_staff_read on public.wa_messages;
create policy wa_messages_staff_read on public.wa_messages
  for select to authenticated using (public.is_staff());

drop policy if exists wa_notifications_staff_read on public.wa_notifications;
create policy wa_notifications_staff_read on public.wa_notifications
  for select to authenticated using (public.is_staff());

drop policy if exists wa_settings_staff_read on public.wa_settings;
create policy wa_settings_staff_read on public.wa_settings
  for select to authenticated using (public.is_staff());
