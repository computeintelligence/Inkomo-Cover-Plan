-- WhatsApp member channel — Phase 2 transactions.
--
-- Apply with: supabase db push
--
-- Additive only. Phase 2 needs no new columns: the app already stores the
-- claim payout preference in claims.payment_preference ('service_provider' or
-- 'monetary') and the proof files in payments.proof_url / cow_proof_url, so
-- WhatsApp writes exactly what the admin screens already read.
--
-- This migration adds the lookup indexes the Bot API uses and makes sure the
-- two public storage buckets the web app uploads to exist. Existing buckets are
-- left untouched.

create index if not exists family_members_member_idx
  on public.family_members (member_profile_id);

create index if not exists claims_member_created_idx
  on public.claims (member_profile_id, created_date desc);

create index if not exists payments_member_month_idx
  on public.payments (member_profile_id, month desc);

insert into storage.buckets (id, name, public)
values
  ('payment-proofs', 'payment-proofs', true),
  ('claim-documents', 'claim-documents', true)
on conflict (id) do nothing;
