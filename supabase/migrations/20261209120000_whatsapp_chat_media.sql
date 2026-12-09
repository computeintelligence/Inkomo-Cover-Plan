-- WhatsApp channel — chat media.
--
-- Apply with: supabase db push
--
-- Additive only. The admin chat view reads wa_messages, which until now kept a
-- masked "[image]" / "[audio]" preview and threw the file away. These columns
-- point at the original asset stored in the whatsapp-media bucket, so the chat
-- shows the photo, plays the voice note and opens the document.

alter table public.wa_messages
  add column if not exists media_url text,
  add column if not exists media_mime text,
  add column if not exists media_name text;

-- Public read bucket for chat media. Object paths include the sender's wa_id
-- and a random suffix; only the service role writes to it. Existing buckets are
-- left untouched.
insert into storage.buckets (id, name, public)
values ('whatsapp-media', 'whatsapp-media', true)
on conflict (id) do nothing;
