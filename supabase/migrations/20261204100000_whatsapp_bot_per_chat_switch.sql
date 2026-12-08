-- Per-number chatbot switch for the WhatsApp channel.
--
-- Additive only: every existing number keeps the bot on (default true). Staff
-- can pause the bot for one number from Admin -> WhatsApp Channel -> Recent
-- chats without affecting any other chat.
--
-- Staff may read the session row to show the switch state, but they cannot
-- write the table directly (that would let them edit conversation state), so
-- the only write path is the security-definer function below.

alter table public.wa_sessions
  add column if not exists bot_enabled boolean not null default true;

grant select on public.wa_sessions to authenticated;

drop policy if exists wa_sessions_staff_read on public.wa_sessions;
create policy wa_sessions_staff_read on public.wa_sessions
  for select to authenticated using (public.is_staff());

create or replace function public.wa_set_bot_enabled(p_wa_id text, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  insert into public.wa_sessions (wa_id, bot_enabled, updated_at)
  values (p_wa_id, coalesce(p_enabled, true), now())
  on conflict (wa_id) do update
    set bot_enabled = excluded.bot_enabled,
        updated_at = now();

  return coalesce(p_enabled, true);
end;
$$;

revoke all on function public.wa_set_bot_enabled(text, boolean) from public, anon;
grant execute on function public.wa_set_bot_enabled(text, boolean) to authenticated;
