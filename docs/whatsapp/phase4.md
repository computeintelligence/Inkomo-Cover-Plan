# Phase 4 — notifications, handover and the admin WhatsApp view

Phase 4 closes the loop between the WhatsApp chat and the staff portal. Staff
can see who is on the channel, answer a member who asked for a human, and every
status change the member cares about sends an approved template.

## What was added

| Piece | Where |
|---|---|
| Notification switches and queue columns | `supabase/migrations/20261203160000_whatsapp_channel_phase4_notifications.sql` |
| Template registry (names + parameter order) | `supabase/functions/_shared/templates.ts` |
| Queue + sender | `supabase/functions/_shared/notify.ts`, `supabase/functions/wa-notify/` |
| Staff actions (reply, notify, mark read, flush) | `supabase/functions/wa-admin/` |
| Admin screen | `src/pages/admin/AdminWhatsApp.jsx` (`/admin/whatsapp`) |
| Staff-only read access to the bot tables | Same migration: `is_staff()` policies on `wa_links`, `wa_messages`, `wa_notifications`, `wa_settings` |

## Notification triggers

Every proactive message is a Meta-approved template from
[`templates.md`](./templates.md). The registry refuses a name that is not on
that list, and fills the placeholders in the documented order.

| Staff action | Template | Where it fires |
|---|---|---|
| Payment proof verified | `proof_verified` | Claims & Payments → proof review, and the POP review card |
| Payment proof rejected | `proof_rejected` | Same |
| Claim approved or rejected | `claim_status_update` | Claims → review dialog |
| Order marked ready for collection | `order_ready` | Cattle Inventory → Cow orders |
| Cow credit request approved or rejected | `credit_request_update` | Savings & Credit → review dialog |

Each trigger uses a dedupe key (`proof:<id>:verified`, `claim:<id>:approved`,
`order:<id>:ready`, `credit:<id>:approved`), so pressing a button twice or
retrying a failed request cannot message the member twice.

The send never blocks the admin action: `notifyMemberWhatsApp` in
`src/lib/whatsappNotify.js` is fire-and-forget. If the member is not linked, has
opted out (STOP) or the template's switch is off, the notification row is
recorded as `skipped` with the reason and the admin action still succeeds.

`premium_reminder` and `waiting_period_ended` are lifecycle messages. This app
has no scheduler, so send them from a scheduled job that calls `wa-notify`:

```bash
curl -X POST "https://<project-ref>.supabase.co/functions/v1/wa-notify" \
  -H "x-bot-secret: $BOT_SHARED_SECRET" \
  -H "content-type: application/json" \
  -d '{"action":"send","member_profile_id":"<id>","template":"premium_reminder",
       "params":{"amount":"250","month":"December 2026","reference":"INK-1042"},
       "dedupe_key":"premium:<id>:2026-12"}'
```

`{"action":"process"}` flushes every queued row whose `scheduled_for` has passed;
use it as the same scheduled job's second call. A duplicate `dedupe_key` is
reported as `skipped: duplicate`.

## Handover

1. A member types **AGENT** (or asks for a person). The bot writes the message
   into `messages` with `channel = 'whatsapp'` and tells the member the office
   hours.
2. The message appears in **Admin → WhatsApp Channel → Handover queue**.
3. Staff reply in the queue. The reply is saved as a staff message in the
   member's portal chat and delivered to WhatsApp:
   - inside the 24-hour customer service window it is sent as plain text;
   - outside it, the approved `admin_reply_outside_window` template is used, so
     the member still gets the reply.
   - `messages.delivered_to_whatsapp` records whether delivery succeeded.
4. Replying clears the handover item (`markRead`).

Branch operators only see and message members of their own branch; admins see
every branch. Both are checked inside `wa-admin` against `app_users`, not just
in the UI.

## Operator settings

| Key | Default | Meaning |
|---|---|---|
| `notifications_enabled` | `1` | Master switch for every proactive template |
| `payment_reminders_enabled` | `1` | `premium_reminder`, `proof_received`, `proof_verified`, `proof_rejected`, `waiting_period_ended` |
| `claim_updates_enabled` | `1` | `claim_status_update` |
| `order_updates_enabled` | `1` | `order_ready`, `credit_request_update` |
| `admin_reply_delivery_enabled` | `1` | Staff replies outside the 24-hour window |
| `rate_limit_per_hour` | `40` | Inbound messages accepted per number per hour (Phase 5) |

All rows live in `public.wa_settings` and are read at send time, so a switch
change needs no redeploy.

## The admin screen

`/admin/whatsapp` shows:

- linked members, opt-ins, opt-outs and the isiZulu share;
- the handover queue with a reply box that sends to WhatsApp;
- the channel switches (read-only — edit them in `wa_settings`);
- the notification log with status and error per template;
- recent inbound/outbound messages with masked previews.

Staff read the bot tables through `is_staff()` row-level policies, so a member
session can never read another number's log.

## Deploy

```bash
supabase db push
supabase functions deploy wa-notify
supabase functions deploy wa-admin
supabase secrets set --env-file supabase/.env.whatsapp   # includes BOT_SHARED_SECRET
```

`wa-notify` runs with `verify_jwt = false` and the `X-Bot-Secret` check, like
`bot-api`. `wa-admin` keeps the JWT gate on and re-checks the caller against
`app_users`.

## Rollback

```sql
drop policy if exists wa_links_staff_read on public.wa_links;
drop policy if exists wa_messages_staff_read on public.wa_messages;
drop policy if exists wa_notifications_staff_read on public.wa_notifications;
drop policy if exists wa_settings_staff_read on public.wa_settings;

revoke select on public.wa_links, public.wa_messages,
  public.wa_notifications, public.wa_settings from authenticated;

alter table public.wa_notifications
  drop column if exists attempts,
  drop column if exists updated_at;

delete from public.wa_settings where key in (
  'notifications_enabled', 'payment_reminders_enabled', 'claim_updates_enabled',
  'order_updates_enabled', 'admin_reply_delivery_enabled', 'rate_limit_per_hour'
);
```

Then delete the `wa-notify` and `wa-admin` functions. Nothing outside the
WhatsApp tables changes, so the web app keeps working.
