-- WhatsApp member channel — Phase 1 foundations.
--
-- Apply with: supabase db push
--
-- Additive only: every column added to an existing table is nullable or has a
-- safe default, so the web app keeps working unchanged before and after this
-- migration. The wa_* tables are bot-owned and are only reachable with the
-- service role (RLS is enabled with no policies and anon/authenticated grants
-- are revoked).

-- ---------------------------------------------------------------------------
-- Bot-owned tables
-- ---------------------------------------------------------------------------

create table if not exists public.wa_links (
  id uuid primary key default gen_random_uuid(),
  wa_id text not null unique,
  member_profile_id text,
  language text not null default 'en',
  opt_in boolean not null default false,
  verified_at timestamptz,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.wa_links is 'WhatsApp number <-> member link, opt-in and verification lockout state.';

create index if not exists wa_links_member_idx on public.wa_links (member_profile_id);

create table if not exists public.wa_sessions (
  wa_id text primary key,
  state text not null default 'new',
  context jsonb not null default '{}'::jsonb,
  language text not null default 'en',
  verified_until timestamptz,
  last_inbound_at timestamptz,
  updated_at timestamptz not null default now()
);

comment on table public.wa_sessions is 'Conversation state machine position per WhatsApp number.';

create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  wa_id text not null,
  direction text not null check (direction in ('in', 'out')),
  wa_message_id text unique,
  type text,
  preview text,
  status text,
  created_at timestamptz not null default now()
);

comment on table public.wa_messages is 'Masked message log. Never stores full ID, bank or document contents.';

create index if not exists wa_messages_wa_id_created_idx
  on public.wa_messages (wa_id, created_at desc);

create table if not exists public.wa_notifications (
  id uuid primary key default gen_random_uuid(),
  member_profile_id text,
  wa_id text,
  template_name text not null,
  params jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  status text not null default 'queued'
    check (status in ('queued', 'sent', 'failed', 'skipped')),
  scheduled_for timestamptz,
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists wa_notifications_status_idx
  on public.wa_notifications (status, scheduled_for);

create table if not exists public.wa_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

comment on table public.wa_settings is 'Operator-editable bot settings (session TTL, handover hours, office phone).';

insert into public.wa_settings (key, value) values
  ('session_ttl_minutes', '15'),
  ('verification_max_attempts', '3'),
  ('verification_lock_minutes', '30'),
  ('reminder_days', '5'),
  ('handover_hours', '{"days":"Mon-Fri","start":"08:00","end":"16:30","timezone":"Africa/Johannesburg"}'),
  ('office_phone', '')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Additive columns on the app's own tables
-- ---------------------------------------------------------------------------

alter table public.member_profiles
  add column if not exists whatsapp_linked boolean not null default false,
  add column if not exists whatsapp_opt_in boolean not null default false,
  add column if not exists whatsapp_language text not null default 'en';

alter table public.messages
  add column if not exists channel text not null default 'app',
  add column if not exists delivered_to_whatsapp boolean not null default false;

alter table public.popia_consents
  add column if not exists channel text not null default 'app';

create index if not exists member_profiles_phone_idx on public.member_profiles (phone);

-- ---------------------------------------------------------------------------
-- Lock the bot tables down: service role only
-- ---------------------------------------------------------------------------

alter table public.wa_links enable row level security;
alter table public.wa_sessions enable row level security;
alter table public.wa_messages enable row level security;
alter table public.wa_notifications enable row level security;
alter table public.wa_settings enable row level security;

revoke all on public.wa_links from anon, authenticated;
revoke all on public.wa_sessions from anon, authenticated;
revoke all on public.wa_messages from anon, authenticated;
revoke all on public.wa_notifications from anon, authenticated;
revoke all on public.wa_settings from anon, authenticated;

grant all on public.wa_links to service_role;
grant all on public.wa_sessions to service_role;
grant all on public.wa_messages to service_role;
grant all on public.wa_notifications to service_role;
grant all on public.wa_settings to service_role;
