# WhatsApp member channel — setup (Phase 1 to 5)

Phase 1 gives existing members a WhatsApp channel for: linking a number, choosing
English or isiZulu, POPIA consent, ID verification, My Cover, payment history and
banking details, the privacy policy, and a hand-over to staff.

A number that matches no member profile is not turned away: it gets a welcome
menu (Register / Already a member / Office contact) and can self-register by
replying with a full name, a 13-digit SA ID number and a branch, choosing a plan
and any add-ons, then accepting the POPIA consent. That creates the same pending
profile the member portal's sign-up creates (account number from
`next_account_number`, status `pending`), records the `popia_consents` row with
`channel = 'whatsapp'`, links the number and opens the member menu. The Bot API
action is `registerMember`.

The application shows up straight away on **Admin → Dashboard → Pending
approvals**, badged *WhatsApp*, alongside portal sign-ups from every branch —
no branch filter hides it. **Approve** sets the profile to `active` (and issues
an account number if the profile has none); the member is `active` the next time
they message the bot. The same queue is reachable in **All Members**, which also
carries an approve button on each pending row.

Phase 2 adds transactions: upload proof of payment as a photo or PDF, view/add/
remove beneficiaries, and submit and track a claim with documents and a payout
preference. Every sensitive change (adding or removing a beneficiary, submitting
a claim) asks for the last 4 ID digits again before it is saved.

Phase 3 starts with configuration for the cow shop, savings and stokvel: the
operator switches, lookup indexes and read-only Bot API endpoints that read
prices, balances and contributions from the app's own tables. See
[`phase3.md`](./phase3.md) for the settings, endpoints and next slice.

Phase 4 closes the loop with staff: approved templates are sent when a proof,
claim, order or credit request changes status, a staff reply in the new
**Admin → WhatsApp Channel** screen is delivered to the member's WhatsApp (as
text inside the 24-hour window, as a template outside it), and the screen shows
who is on the channel plus the notification log. See
[`phase4.md`](./phase4.md). Recent chats groups the message log by number:
clicking a member opens that conversation, and the **Bot** switch on each chat
pauses or resumes the bot for that number only — other chats are unaffected and
staff replies still send while the bot is paused.

Phase 5 adds member self-service: ordering from the cow shop and tracking the
order, requesting emergency cow credit with the savings shortfall and monthly
instalment, and a privacy centre (consent withdrawal, communication preferences
and POPIA access/correction/deletion requests). It also adds scheduled premium
and waiting-period messages, generated from the app's own tables by
`wa-reminders`. See [`phase5.md`](./phase5.md).

## Architecture in this repository

The web app talks to **Supabase** directly (`src/api/supabaseClient.js`); the
`base44/entities/*.jsonc` files are the schema mirror. The Bot API therefore runs
as a Supabase Edge Function (`supabase/functions/bot-api`) in the same project as
the app, so it reads and writes the exact tables the web app uses
(`member_profiles`, `payments`, `privacy_policies`, `popia_consents`,
`popia_audit_logs`, `messages`).

Flow:

```
WhatsApp -> Meta Cloud API -> wa-webhook (signature check, dedupe)
         -> bot-api (X-Bot-Secret, service role, POPIA audit)
         -> wa-send (24h window, Meta payload limits, masked log)
         -> Meta Cloud API -> WhatsApp
```

## Files

| Path | Purpose |
|---|---|
| `supabase/migrations/20261203090000_whatsapp_channel_phase1.sql` | `wa_*` tables, settings seed, additive member/message/consent columns |
| `supabase/migrations/20261203120000_whatsapp_channel_phase2.sql` | Lookup indexes and the `payment-proofs` / `claim-documents` storage buckets |
| `supabase/migrations/20261203140000_whatsapp_channel_phase3_config.sql` | Phase 3 settings, lookup indexes and optional `channel` markers on cow orders and credit requests |
| `supabase/migrations/20261203160000_whatsapp_channel_phase4_notifications.sql` | Phase 4 notification switches, queue columns, staff read policies and the inbound rate limit |
| `supabase/migrations/20261209120000_whatsapp_chat_media.sql` | Chat media columns on `wa_messages` and the public `whatsapp-media` bucket |
| `supabase/functions/wa-webhook/` | Meta verification + signed inbound webhook + media download/upload |
| `supabase/functions/wa-send/` | Single outbound sender |
| `supabase/functions/wa-notify/` | Approved template notifications (queue, dedupe, flush) |
| `supabase/functions/wa-admin/` | Staff-only reply, notify and handover actions |
| `supabase/functions/bot-api/` | Member data actions |
| `src/pages/admin/AdminWhatsApp.jsx` | Admin → WhatsApp Channel status screen and handover queue |
| `supabase/functions/_shared/` | i18n, Meta payload builders, media limits, plan/bank catalogue, state machine |
| `supabase/config.toml` | `verify_jwt = false` for the three server-to-server functions |
| `docs/whatsapp/templates.md` | Exact template copy to submit to Meta |
| `docs/whatsapp/test-plan.md` | Seeded test members and the Phase 1 acceptance script |
| `docs/whatsapp/phase3.md` | Phase 3 configuration keys, endpoints and next slice |
| `docs/whatsapp/phase4.md` | Phase 4 notification triggers, handover, admin screen and settings |

## 1. Apply the database migration

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Apply the migrations in order (Phase 1, Phase 2, then Phase 3). They are
additive: every new column on an existing table has a default, so the web app
keeps working before and after they run. Phase 1 enables RLS on the `wa_*`
tables, adds no policies and revokes `anon`/`authenticated`, so only the service
role can read them. Phase 2 adds lookup indexes and makes sure the two public
storage buckets exist; it adds no columns because the claim and payment fields it
needs already exist. Phase 3 seeds the cow-shop, savings and stokvel settings,
adds their lookup indexes, and adds an optional `channel` marker to
`cow_orders` and `cow_credit_requests`. Phase 4 seeds the notification switches,
adds retry columns to `wa_notifications`, gives `messages.id` a default (the
tables came over from the old backend without one, so portal and staff inserts
failed), and lets staff read the bot tables through `is_staff()` policies
(members still have no access).

## 2. Set the Edge Function secrets

Create a local, uncommitted env file (for example `supabase/.env.whatsapp`) and
set the values with the Supabase CLI. Never commit these values.

| Secret | Where to get it |
|---|---|
| `WA_ACCESS_TOKEN` | Meta Business settings → System users → permanent token with `whatsapp_business_messaging` |
| `WA_PHONE_NUMBER_ID` | WhatsApp Manager → Phone numbers |
| `WA_BUSINESS_ACCOUNT_ID` | WhatsApp Manager → Account overview (used for template management) |
| `WA_APP_SECRET` | Meta app → Settings → Basic → App secret |
| `WA_VERIFY_TOKEN` | A random string you choose; enter the same value in Meta's webhook form |
| `BASE44_BOT_API_URL` | `https://<project-ref>.supabase.co/functions/v1/bot-api` |
| `BOT_SHARED_SECRET` | A long random string shared by `wa-webhook`, `wa-send` and `bot-api` |

Optional: `WA_GRAPH_VERSION` (defaults to `v21.0`).

```bash
supabase secrets set --env-file supabase/.env.whatsapp
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically inside
Supabase Edge Functions; do not set them yourself.

These are Supabase secrets, not Base44 app secrets. The Base44 secret store feeds
`/run/base44/app.env` inside the sandbox and never reaches the deployed functions,
so the two Meta values (`WA_APP_SECRET`, `WA_VERIFY_TOKEN`) must be set here with
`supabase secrets set` even if they are also present in the Base44 dashboard.

**Current state:** `WA_VERIFY_TOKEN` (a generated random string) and
`WA_APP_SECRET` are set on the Supabase project, so the GET handshake answers with
the challenge and signed POSTs are verified. The app secret is also kept in the
Base44 secret store and copied across with the Management API
(`POST https://api.supabase.com/v1/projects/<ref>/secrets`, body
`[{"name":"WA_APP_SECRET","value":"…"}]`) — the sandbox env file never reaches the
deployed functions. To rotate either value, update it on Supabase and in Meta's
webhook form; no redeploy is needed for secret changes alone.

## 3. Deploy the functions

```bash
supabase functions deploy wa-webhook
supabase functions deploy wa-send
supabase functions deploy bot-api
supabase functions deploy wa-notify
supabase functions deploy wa-reminders
supabase functions deploy wa-admin
```

`supabase/config.toml` already sets `verify_jwt = false` for the server-to-server
functions (`wa-webhook`, `wa-send`, `bot-api`, `wa-notify`, `wa-reminders`).
They reject calls without the correct `X-Bot-Secret` (`wa-webhook` instead
proves authenticity with Meta's `X-Hub-Signature-256`). `wa-admin` is called
from the admin portal with the staff member's Supabase access token; the
gateway JWT gate is off so the browser's CORS preflight reaches it, and the
function verifies the token itself and re-checks the caller against `app_users`.

Schedule `wa-reminders` once a day (Supabase Cron or any scheduler) with the
`X-Bot-Secret` header — see [`phase5.md`](./phase5.md). Staff can also run the
same job on demand with **Run reminders now**.

## 4. Configure Meta

1. Meta app → WhatsApp → Configuration → Webhook:
   - Callback URL: `https://<project-ref>.supabase.co/functions/v1/wa-webhook`
   - Verify token: the value of `WA_VERIFY_TOKEN`
2. Subscribe to the **messages** field.
3. Send a test message from the registered test number; `wa-webhook` answers the
   GET handshake and then receives the POST.

## 5. Phase 2: files, beneficiaries and claims

Phase 2 writes to the tables the admin screens already use, so nothing new has
to be built on the admin side:

| Member action in chat | What the bot writes | Where staff see it |
|---|---|---|
| Upload proof of payment | `payments.proof_url` / `cow_proof_url`, status `pending_review` (a row is created if the month has none) | Admin → Claims & Payments → payment proofs |
| Add or remove a beneficiary | `family_members` (extra fee `R50` from the catalogue when extended) | Admin → Beneficiaries / member view |
| Submit a claim | `claims` with `death_certificate_url`, `id_document_url`, `payment_preference`, `waiting_period_flag` | Admin → Claims (documents and waiting-period flag) |

Files arrive as WhatsApp images or PDFs. The webhook downloads them from Meta
and uploads them to the same public storage buckets the web app uses:
`payment-proofs` and `claim-documents` (the Phase 2 migration creates them if
they are missing). Limits enforced in `_shared/media.ts`: JPEG/PNG/WebP up to
5 MB, plus PDF up to 10 MB. Anything else is refused with a friendly message.

Every inbound photo, voice note, video, sticker and document is also kept in
the public `whatsapp-media` bucket (16 MB cap) and linked from
`wa_messages.media_url`, so the admin chat view shows the original file instead
of a `[image]` / `[audio]` placeholder.

The Bot API only accepts a file URL that starts with its own project's public
bucket prefix, so a caller cannot attach an arbitrary external link to a payment
or claim.

**Re-verification.** Adding/removing a beneficiary and submitting a claim put the
conversation into a `reauth` state: the member must enter the last 4 ID digits
again before the write happens. The existing attempt counter and lockout apply.

**Payout preference.** The claim flow records the app's existing
`claims.payment_preference` values: `service_provider` (livestock/groceries) or
`monetary`. Choosing cash shows the honest warning that benefits are settled as
livestock, groceries or goats and cash needs admin approval. Staff still decide.

The guided claim chat asks one question at a time (name, relationship, date of
death, death certificate, optional ID document, payout preference, confirmation).
WhatsApp Flows would shorten this to one native form; that is a later
enhancement, and the chat flow is the fallback the plan allows.

### Handover and notifications (Phase 4)

When a member asks for a person, the message lands in **Admin → WhatsApp
Channel → Handover queue**. A staff reply is saved in the member's portal chat
and delivered to WhatsApp: plain text inside the 24-hour customer service
window, the approved `admin_reply_outside_window` template outside it.
`messages.delivered_to_whatsapp` records the delivery result. Branch operators
only see their own branch; admins see all branches.

Status changes notify the member through an approved template: proof verified
or rejected, claim approved or rejected, order ready for collection, credit
request decided. Every send is written to `wa_notifications` first, with a
dedupe key, so a repeated click cannot message the member twice. A member who
is not linked, has replied STOP, or has the template switched off is recorded
as `skipped` and the admin action still succeeds. See
[`phase4.md`](./phase4.md) for the trigger table, the `premium_reminder`
scheduled call and the settings.

## 6. Operator settings

Edit `public.wa_settings` (SQL or the Supabase table editor):

| Key | Default | Meaning |
|---|---|---|
| `session_ttl_minutes` | `15` | Verification validity after inactivity |
| `verification_max_attempts` | `3` | Wrong ID last-4 attempts before lockout |
| `verification_lock_minutes` | `30` | Lockout duration |
| `reminder_days` | `5` | Used from Phase 4 |
| `handover_hours` | `{"days":"Mon-Fri","start":"08:00","end":"16:30","timezone":"Africa/Johannesburg"}` | Shown when a member asks for a person |
| `office_phone` | empty | Shown to numbers that are not linked to a member |
| `cow_shop_enabled` | `1` | Show the cow shop menu and catalogue (Phase 3) |
| `cow_shop_branches` | `[]` | JSON array of cow-shop branch ids; `[]` means all branches |
| `cow_order_max_open` | `3` | Maximum open cow orders per member |
| `savings_enabled` | `1` | Show the savings balance and banking details |
| `savings_credit_enabled` | `1` | Offer the cow-credit request flow |
| `stokvel_enabled` | `1` | Show stokvel groups and contribution history |
| `notifications_enabled` | `1` | Master switch for proactive templates (Phase 4) |
| `payment_reminders_enabled` | `1` | Payment and proof templates |
| `claim_updates_enabled` | `1` | Claim status template |
| `order_updates_enabled` | `1` | Order and credit request templates |
| `admin_reply_delivery_enabled` | `1` | Staff replies outside the 24-hour window |
| `rate_limit_per_hour` | `40` | Inbound messages accepted per number per hour |

## 7. Keep the catalogue in sync

`supabase/functions/_shared/catalogue.ts` mirrors:

- `src/lib/plans.js` — plan prices, benefits, add-on fees and the extended-family fee
- `src/components/member/SubmitPaymentTab.jsx` — FNB and Capitec account details

Supabase Edge Functions cannot import from the Vite source tree, so this file is
a deliberate mirror. **If a price, benefit or bank account changes in the web
app, change it there too.** The bot never invents a price.

## 8. Security notes

- `X-Hub-Signature-256` is verified against the raw body before parsing.
- `X-Bot-Secret` comparisons use a constant-time compare.
- Inbound messages are deduplicated on the unique `wa_messages.wa_message_id`, so
  Meta retries do not produce double replies.
- `wa_messages.preview` is masked: runs of six or more digits keep only the last
  four, so full ID and account numbers are never stored.
- Every member data view/change through the Bot API writes `popia_audit_logs`
  with `device = 'whatsapp'`.
- Outbound non-template messages are refused outside the 24-hour customer
  service window.
- Sensitive changes (beneficiaries, claims) require the last 4 ID digits again
  immediately before the write.
- File URLs accepted by the Bot API must sit in this project's
  `payment-proofs` or `claim-documents` bucket under the calling member's own
  `whatsapp/<wa_id>/` folder; media types and sizes are checked before upload,
  and the WhatsApp media id is never stored.
- Death certificates and claim documents are accepted from Phase 2 onward and
  are stored in the same buckets the admin claim screen already opens.
- `wa-admin` accepts only a staff Supabase access token whose `app_users` row
  has role `admin` or `branch_operator`; branch operators are limited to their
  own branch. It never accepts the bot secret.
- Staff read `wa_links`, `wa_messages`, `wa_notifications` and `wa_settings`
  through `is_staff()` row-level policies only; member sessions are refused.
- Proactive messages only ever use the templates in `templates.md`, only to
  members who opted in, and only while the matching `wa_settings` switch is on.
- A number sending more than `rate_limit_per_hour` messages in an hour is
  logged as `rate_limited` and ignored until the window clears.

## 9. Local checks

```bash
docker run --rm -v "$PWD":/app -w /app denoland/deno:alpine \
  sh -ec "deno check --node-modules-dir=none supabase/functions/wa-webhook/index.ts \
    supabase/functions/wa-send/index.ts supabase/functions/bot-api/index.ts \
    supabase/functions/wa-notify/index.ts supabase/functions/wa-admin/index.ts && \
    deno test --node-modules-dir=none supabase/functions/_shared/"
```

The functions do not run inside the sandbox preview; they are deployed to
Supabase. The web app is unaffected by these phases.

## 10. Rollback

1. Meta → WhatsApp → Configuration: remove the webhook (or clear the callback
   URL) so no new messages arrive.
2. `supabase functions delete wa-webhook`, then `wa-send`, `bot-api`, `wa-notify`, `wa-admin`
3. Remove the secrets: `supabase secrets unset WA_ACCESS_TOKEN WA_PHONE_NUMBER_ID WA_BUSINESS_ACCOUNT_ID WA_APP_SECRET WA_VERIFY_TOKEN BASE44_BOT_API_URL BOT_SHARED_SECRET`
4. Drop the bot tables and the additive columns:

```sql
drop table if exists public.wa_notifications;
drop table if exists public.wa_messages;
drop table if exists public.wa_sessions;
drop table if exists public.wa_links;
drop table if exists public.wa_settings;

alter table public.member_profiles
  drop column if exists whatsapp_linked,
  drop column if exists whatsapp_opt_in,
  drop column if exists whatsapp_language;

alter table public.messages
  drop column if exists channel,
  drop column if exists delivered_to_whatsapp;

alter table public.popia_consents
  drop column if exists channel;
```

Phase 2 added no columns, so dropping the indexes is enough:

```sql
drop index if exists public.family_members_member_idx;
drop index if exists public.claims_member_created_idx;
drop index if exists public.payments_member_month_idx;
```

Phase 3 settings and indexes:

```sql
delete from public.wa_settings where key in (
  'cow_shop_enabled', 'cow_shop_branches', 'cow_order_max_open',
  'savings_enabled', 'savings_credit_enabled', 'stokvel_enabled'
);

drop index if exists public.cows_branch_status_idx;
drop index if exists public.cow_combos_branch_active_idx;
drop index if exists public.cow_orders_member_created_idx;
drop index if exists public.cow_credit_requests_member_created_idx;
drop index if exists public.savings_accounts_member_idx;
drop index if exists public.stokvels_branch_status_idx;
drop index if exists public.stokvelt_members_phone_idx;
drop index if exists public.stokvelt_contributions_member_month_idx;

alter table public.cow_orders drop column if exists channel;
alter table public.cow_credit_requests drop column if exists channel;
```

Phase 4 staff policies, queue columns and settings — see the SQL block in
[`phase4.md`](./phase4.md#rollback). It only touches the WhatsApp tables, so the
web app keeps working.

Leave the `payment-proofs` and `claim-documents` buckets in place: the web app
uses them too. If you want the WhatsApp uploads gone, delete the objects under
the `whatsapp/` prefix in each bucket first.

Dropping the columns removes the WhatsApp flags but leaves every existing member,
payment, claim and consent row untouched. Export `wa_messages` and
`popia_audit_logs` first if you need the audit trail.
