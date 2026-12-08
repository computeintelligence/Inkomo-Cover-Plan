# Phase 5 — self-service ordering, credit, privacy and scheduled alerts

Phase 5 completes the feature map in the plan: a member can now order from the
cow shop, ask for emergency cow credit, and manage their own privacy from the
chat. It also adds the two scheduled messages the plan lists — a premium
reminder and a waiting-period-ended alert — generated from the app's own tables.

Everything is additive. Existing screens, entities and flows keep working.

## What was added

| Piece | Where |
|---|---|
| Settings and lookup indexes | `supabase/migrations/20261203180000_whatsapp_channel_phase5_selfservice.sql` |
| Cow-shop ordering and tracking | Bot API `createCowOrder`, `getCowOrders`; chat states `cows` → `cow_order_pick` → `cow_order_confirm` |
| Emergency cow credit | Bot API `createCowCreditRequest`; chat states `savings` → `credit_pick` → `credit_installment` → `credit_reason` → `credit_confirm` |
| Privacy self-service | Bot API `getCommunicationPreferences`, `updateCommunicationPreferences`, `createPopiaRequest`; chat states `privacy`, `privacy_consent`, `privacy_prefs`, `privacy_request`, `privacy_details`, `privacy_confirm` |
| Plan and add-on choice at registration | Chat states `reg_plan`, `reg_grocery`, `reg_goat`; `registerMember` now accepts `plan`, `grocery_addon_qty`, `goat_addon_qty` |
| Premium and waiting-period reminders | `_shared/reminders.ts`, `wa-reminders`, staff `runReminders` action in `wa-admin` |
| Staff "Run reminders now" button | Admin → WhatsApp Channel → Notification log |

## Ordering a cow

1. **Cow Shop** shows the live catalogue from `cows` / `cow_combos`.
2. **Order** lists up to ten items; the member picks one.
3. A confirmation button creates the same `cow_orders` row the portal creates:
   `status = 'pending'`, `channel = 'whatsapp'`, price read from the item.
4. **My orders** shows the last six orders and their status, so the member can
   follow the order through to collection.
5. `cow_order_max_open` (default 3) caps open orders; the Bot API refuses a new
   order with `order_limit_reached` and the chat explains why.

Staff keep working in Admin → Cattle Inventory → Cow orders. Marking an order
ready already sends the `order_ready` template from Phase 4.

## Emergency cow credit

1. **Savings & Credit** shows the balance and any recent requests, then offers
   **Request credit** when `savings_credit_enabled` is on.
2. The member picks a cow or combo from the catalogue.
3. The bot shows the price, the savings applied and the shortfall. If savings
   cover the price, no instalment is asked; otherwise the member replies with a
   monthly amount.
4. A short reason is required, then a confirmation button creates
   `cow_credit_requests` with `savings_balance_at_request`, `shortfall`,
   `monthly_installment`, `reason`, `status = 'pending'` and `channel = 'whatsapp'`.
5. `cow_credit_max_open` (default 1) stops a member stacking requests.
6. The decision is tracked in the same chat (recent requests show pending,
   approved, rejected, collected or completed), and staff approval sends the
   `credit_request_update` template from Phase 4.

## Privacy centre

The **Privacy** menu now offers:

| Choice | What happens |
|---|---|
| Privacy policy | Sends the active policy text from `privacy_policies` |
| My consent | Shows the latest `popia_consents` status; the member can withdraw or give consent |
| Communication preferences | Reads/writes `popia_communication_preferences`; WhatsApp, SMS, email, phone and marketing can each be switched |
| Data request | Creates a `popia_requests` row for access, correction or deletion |

Correction and deletion ask for a short description first; access is created
straight away. Every action writes a `popia_audit_logs` row with
`device = 'whatsapp'` and `user_role = 'member'`. The privacy centre's WhatsApp
switch is also honoured by the notification sender: a member who turns it off
gets no proactive template messages even while their POPIA consent is active.

`popia_requests_enabled` (default 1) switches the data-request flow on or off.

## Plan and add-ons at registration

A new member now chooses a plan from the app's own `PLANS` definitions, then is
asked only about add-ons that plan does not include (Grocery Cover and Goat
Cover). `registerMember` stores `plan`, `plans`, `grocery_addon_qty`,
`goat_addon_qty` and the six-month `waiting_period_end`, then returns the plan
name and monthly total so the confirmation message matches the portal.

Choosing **Decide later** keeps the previous behaviour: the profile is created
with `plan = 'none'` for staff to complete.

## Scheduled alerts

`wa-reminders` is a server-to-server function (`X-Bot-Secret`, `verify_jwt = false`)
that runs two jobs from the app's tables:

| Job | Rule | Dedupe key |
|---|---|---|
| Premium reminder | Active members with a plan and no paid/verified/pending proof for the current month; only from `premium_reminder_day` (default 25) unless `force` is set | `premium:<member>:<YYYY-MM>` |
| Waiting period ended | Active members whose `waiting_period_end` fell in the last 30 days | `waiting:<member>:<YYYY-MM-DD>` |

Both use the approved `premium_reminder` and `waiting_period_ended` templates and
the Phase 4 notification queue, so the switches, opt-out and dedupe rules apply.

Run it daily with Supabase Cron (or any scheduler) against:

```
POST https://<project-ref>.supabase.co/functions/v1/wa-reminders
x-bot-secret: <BOT_SHARED_SECRET>
{}
```

Staff can also press **Run reminders now** on Admin → WhatsApp Channel, which
calls the same job with `force: true` and respects the dedupe keys.

## Local checks

```bash
docker run --rm -v "$PWD":/app -w /app denoland/deno:alpine \
  sh -ec "deno test --node-modules-dir=none supabase/functions/_shared/ && \
    deno check --node-modules-dir=auto supabase/functions/bot-api/index.ts \
      supabase/functions/wa-admin/index.ts supabase/functions/wa-reminders/index.ts"
```
