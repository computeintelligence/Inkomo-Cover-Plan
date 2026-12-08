# Phase 1 and 2 test plan — WhatsApp member channel

Use Meta's test number first. In development mode Meta only delivers to numbers
on the app's recipient allow-list, so add the handset you will test with before
you start.

Everything below is additive test data. Run it on a staging Supabase project if
you have one; if you test on production, use the cleanup SQL at the end.

## 1. Seed five test members

```sql
insert into public.member_profiles
  (full_name, phone, id_number, branch, status, plan,
   account_number, join_date, waiting_period_end, user_email,
   grocery_addon_qty, cow_savings, cow_savings_amount)
values
  ('Test Member One',   '0820000001', '9001015009081', 'ladysmith',      'active',  'plan_1',
   '20261203001', '2025-01-01', '2025-07-01', 'test1@example.com', 0, false, 0),
  ('Test Member Two',   '0820000002', '9001015009082', 'ladysmith',      'active',  'plan_3',
   '20261203002', '2026-06-01', '2027-06-01', 'test2@example.com', 2, false, 0),
  ('Test Member Three', '0820000003', '9001015009083', 'port_shepstone', 'active',  'pack_family',
   '20261203003', '2026-07-01', '2027-01-01', 'test3@example.com', 0, false, 0),
  ('Test Member Four',  '0820000004', '9001015009084', 'nongoma',        'lapsed',  'plan_4',
   '20261203004', '2024-07-01', '2025-01-01', 'test4@example.com', 0, false, 0),
  ('Test Member Five',  '0820000005', '9001015009085', 'durban',         'active',  'plan_2',
   '20261203005', '2026-06-01', '2026-12-31', 'test5@example.com', 0, true,  500);
```

Then change member one's phone to the number of the handset you are testing
from. Use international format without the plus, for example:

```sql
update public.member_profiles
set phone = '27821234567'
where phone = '0820000001';
```

The last four digits of member one's ID are **9081**.

## 2. Phase 1 acceptance script

| # | Step | Expected |
|---|---|---|
| 1 | Send `Hi` from the test handset | Greeting + English / isiZulu buttons |
| 2 | Tap **English** | Consent explanation, privacy policy text, Accept / Decline |
| 3 | Tap **Accept** | "Your consent is recorded", then a request for the last 4 ID digits |
| 4 | Send `9081` | "You're verified", then the 9-item menu |
| 5 | Tap **My Cover** | Plan, add-ons, status, waiting-period end, branch, account number, agent, monthly total |
| 6 | Tap **Payments** | Recent payment lines + "Payment details" / "Back to menu" |
| 7 | Tap **Payment details** | FNB plan account and (for member five) Capitec cow savings, reference = account number |
| 8 | Reply `MENU`, tap **Privacy** | Active policy version and text, then the menu |
| 9 | Tap **Talk to Us** | Hand-over confirmation with office hours; a `messages` row with `channel = 'whatsapp'` |
| 10 | Tap **Language**, tap **isiZulu** | isiZulu copy for the next screens and the isiZulu menu |
| 11 | Wait 16 minutes, tap **My Cover** | Verification prompt again (15-minute TTL) |
| 12 | Reply `STOP` | Opt-out confirmation; `wa_links.opt_in = false`; a withdrawn `popia_consents` row |

### Lockout

Use member two (ID ends **9082**):

1. Reply `MENU`, then enter `0000` three times.
2. First two replies show attempts left; the third says the account is locked.
3. The fourth attempt still says locked, and `wa_links.locked_until` is about 30
   minutes in the future.
4. `wa_links.failed_attempts` is `0` while locked, so three fresh attempts are
   available after the lock expires.

### Duplicate webhook delivery

Replay the same Meta payload twice. Only one reply should be sent.

```bash
BODY='{"object":"whatsapp_business_account","entry":[{"changes":[{"value":{"messages":[{"from":"27821234567","id":"wamid.test-duplicate-1","timestamp":"1700000000","type":"text","text":{"body":"Hi"}}]}}]}]}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$WA_APP_SECRET" | sed 's/^.* //')

for i in 1 2; do
  curl -s -X POST "$WA_WEBHOOK_URL" \
    -H 'content-type: application/json' \
    -H "x-hub-signature-256: sha256=$SIG" \
    --data "$BODY"
  echo
done
```

Then confirm one inbound row:

```sql
select count(*) from public.wa_messages
where wa_message_id = 'wamid.test-duplicate-1';
```

## 3. Phase 2 acceptance script — transactions

Use member two (phone changed to the test handset, ID ends **9082**, waiting
period still active). Member one has no waiting period and no cow savings, so
run the proof step there too.

| # | Step | Expected |
|---|---|---|
| 1 | Reply `MENU`, tap **My Cover**, tap **Beneficiaries** | Beneficiary list (or "none") with Add / Remove / Menu |
| 2 | Tap **Add**, send `Thabo Ndlovu`, pick **Child**, answer **No** to extended family | Summary, then "reply with the last 4 digits of your ID" |
| 3 | Send `0000` | "That doesn't match our records. 2 attempt(s) left." Nothing is saved |
| 4 | Send `9082` | "Thabo Ndlovu has been added as your Child beneficiary", then the menu |
| 5 | Check admin → Beneficiaries for member two | New row: relationship `child`, `extra_fee = 0`, `plan = none` |
| 6 | Repeat Add for `Mama Dlamini`, pick **Parent**, answer **Yes** | Confirmation shows `R50`; after re-verification the row has `is_extended = true`, `extra_fee = 50` |
| 7 | Tap **Beneficiaries** → **Remove** → pick `Thabo Ndlovu` | "Remove Thabo Ndlovu…?" then the ID prompt; after the last 4 digits the row is gone |
| 8 | Reply `MENU`, tap **Payments** → **Upload proof** | "Which payment… (Dec 2026)" with Plan premium (and Cow savings for member five) |
| 9 | Tap **Plan premium**, send a photo of a receipt | "We received your proof of payment for Dec 2026" |
| 10 | Check admin → Claims & Payments → payment proofs | The month's row has `proof_status = pending_review` and a viewable file |
| 11 | Tap **Upload proof** again for the same month and send a PDF | Same row is updated, not duplicated |
| 12 | Reply `MENU`, tap **Claims** | Existing claims (or "none") plus the waiting-period warning for member two |
| 13 | Tap **New claim**, send `Sipho Ndlovu`, pick **Sibling**, send `2026-11-30` | Death certificate prompt |
| 14 | Send a text instead of a file | "The death certificate is required…" and the state does not advance |
| 15 | Send a photo of a certificate | ID document prompt |
| 16 | Reply `SKIP` | Payout preference buttons: Livestock/groceries, Cash |
| 17 | Tap **Cash** | Honest cash warning, claim summary, then the last-4 ID prompt |
| 18 | Send `9082` | "Your claim has been submitted. Reference: WC-……", then the menu |
| 19 | Check admin → Claims | Claim with the member, deceased name, date of death, relationship, `payment_preference = monetary`, `waiting_period_flag = true`, and both document buttons open the files |
| 20 | Tap **Claims** again | The new claim is listed with status Submitted and the ⚠ waiting-period marker |

For member five (`cow_savings = true`, amount 500), step 9 should offer
**Cow savings**; the upload writes `cow_proof_url` and `cow_proof_status =
pending_review` on a `type = cow_savings` row.

### Phase 2 negative checks

| Check | Expected |
|---|---|
| Send an image while in the menu (not an upload step) | "I can't accept files on WhatsApp yet" then the menu |
| Send a 12 MB PDF as proof | "We couldn't open that file…" and the flow stays on the upload step |
| Upload proof for a month already verified | "Your proof for … is already verified" |
| Try to remove a beneficiary id that belongs to another member | Bot API returns `beneficiary_not_found` (404); nothing is deleted |
| Call `submitClaim` with an external (or another member's) `death_certificate_url` | Bot API returns `media_url_invalid` |

## 4. Database checks

```sql
-- session state and verification TTL
select wa_id, state, language, verified_until, last_inbound_at
from public.wa_sessions;

-- masked message log (no full ID or account numbers)
select direction, type, preview, status, created_at
from public.wa_messages
order by created_at desc
limit 20;

-- every bot action is audited
select action, entity_type, entity_id, user_role, device, new_value, created_date
from public.popia_audit_logs
where device = 'whatsapp'
order by created_date desc
limit 20;

-- link and lockout state
select wa_id, member_profile_id, language, opt_in, verified_at, failed_attempts, locked_until
from public.wa_links;

-- hand-over messages
select member_profile_id, sender_role, channel, content, created_date
from public.messages
where channel = 'whatsapp'
order by created_date desc
limit 5;

-- consent record
select member_profile_id, channel, status, policy_version, accepted_at, withdrawn_at
from public.popia_consents
order by accepted_at desc nulls last
limit 5;

-- Phase 2: proof uploads land on the row the admin screen reads
select member_profile_id, month, type, amount, proof_status, cow_proof_status,
       proof_url, cow_proof_url
from public.payments
where proof_url like '%/payment-proofs/%'
   or cow_proof_url like '%/payment-proofs/%'
order by created_date desc
limit 10;

-- Phase 2: beneficiaries added in chat
select member_profile_id, full_name, relationship, is_extended, extra_fee, plan
from public.family_members
order by created_date desc
limit 10;

-- Phase 2: claims created in chat
select member_profile_id, deceased_name, date_of_death, relationship_to_member,
       status, payment_preference, waiting_period_flag,
       death_certificate_url, id_document_url
from public.claims
order by created_date desc
limit 5;
```

## 4a. Phase 4 acceptance script — notifications and handover

Templates must already be approved in Meta for the send steps; before approval
the rows appear as `failed` with Meta's error, which is the expected result of
this script at that stage.

1. Link member one and complete consent, so the link is opted in.
2. Open **Admin → WhatsApp Channel**. Linked = 1, opted in = 1, handover queue
   empty, notification log empty.
3. In **Claims & Payments**, verify a pending proof for member one.
   `wa_notifications` gains one `proof_verified` row with `status = 'sent'` and
   the member receives the template. Press verify again: no second row (dedupe).
4. From the member's WhatsApp, send **AGENT**. The message appears in the
   handover queue. Reply from the queue: the reply appears in the member's
   portal chat, `messages.delivered_to_whatsapp = true` inside the 24-hour
   window, and the queue item clears.
5. Reply again after the window has closed (or with a test link whose
   `wa_sessions.last_inbound_at` you backdate by 25 hours): a
   `admin_reply_outside_window` notification row is created instead.
6. Send **STOP** from the member's number, then verify another proof. The
   notification row is `skipped` with `error = 'opted_out'` and nothing is sent.

```sql
select template_name, status, error, dedupe_key, created_at
from public.wa_notifications
where member_profile_id in (select id from public.member_profiles where phone like '082000000%')
order by created_at desc;

select id, sender_role, channel, delivered_to_whatsapp, content
from public.messages
where member_profile_id in (select id from public.member_profiles where phone like '082000000%')
order by created_date desc;
```

## 4b. Phase 5 acceptance script — self-service and approval

Run with `cow_shop_enabled`, `savings_enabled`, `stokvel_enabled` and
`savings_credit_enabled` left at their seeded values (`1`). Use member five
(the savings/stokvel member) for steps 3–5.

1. **Registration lands on the dashboard.** From an unregistered handset, tap
   **Register**, send a name, a fresh 13-digit ID and pick a branch, then accept
   POPIA. Admin → Dashboard shows the member under **Pending approvals** with a
   **WhatsApp** badge; `member_profiles.status = 'pending'` and
   `whatsapp_linked = true`.
2. **Approval.** Press **Approve** in the dashboard queue. The row leaves the
   queue, the member appears as `active` in **All Members**, an account number is
   present when the profile had none, and the next bot message shows the active
   status. **Open member register** lands on the members page filtered to
   `status=pending&branch=all` (every branch, not just Ladysmith).
3. **Cow shop.** Tap **Cow shop**: the catalogue lists only `available` cattle
   for the member's branch (or the `cow_shop_branches` override). Order one and
   confirm: a `cow_orders` row with `status = 'pending'`, the shortfall priced
   from the cow's own price minus the savings balance, and the order visible in
   Admin → Inventory.
4. **Emergency credit.** From **Savings & credit**, request a top-up: a
   `cow_credit_requests` row appears with `status = 'pending'` and the member's
   savings balance is unchanged until staff approve.
5. **Balances.** Tap **My savings** and **Stokvel**: figures match
   `savings_accounts.balance` and the member's `stokvel_members` row, and the
   stokvel shows the group's contribution total.
6. **Privacy centre.** Tap **Privacy** → **Preferences** → turn WhatsApp off.
   `popia_communication_preferences.whatsapp = false`, and the next proactive
   notification (e.g. verify a proof) is `skipped` with `error = 'preference_off'`.
   Turn it back on.
7. **POPIA request.** From **Privacy**, request a copy of personal information:
   a `popia_requests` row with `channel = 'whatsapp'` and `status = 'pending'`,
   plus a `popia_audit_logs` entry.
8. **Reminders.** Trigger **Run reminders now** in Admin → WhatsApp Channel: a
   `premium_reminder` row is queued once per member (pressing it again does not
   duplicate), and a member whose waiting period ended in the last 7 days gets
   one `waiting_period_ended` row.

```sql
select id, full_name, status, whatsapp_linked, account_number
from public.member_profiles
where phone like '082000000%'
order by created_date desc;

select id, member_profile_id, item_name, status, shortfall
from public.cow_orders
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

select id, member_profile_id, item_name, status
from public.cow_credit_requests
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

select member_profile_id, whatsapp, updated_at
from public.popia_communication_preferences
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

select template_name, status, error, created_at
from public.wa_notifications
where member_profile_id in (select id from public.member_profiles where phone like '082000000%')
order by created_at desc;
```

## 5. Negative checks

| Check | Expected |
|---|---|
| POST without `x-hub-signature-256` | `401 Invalid signature` |
| POST with a tampered body | `401 Invalid signature` |
| GET with the wrong verify token | `403 Forbidden` |
| Call `bot-api` without `X-Bot-Secret` | `401 {"ok":false,"error":"unauthorized"}` |
| Send a text through `wa-send` with no inbound message in 24h | `409 window_closed` |
| Message from an unregistered number | Welcome menu: Register / Already a member / Office contact |
| Register: name, 13-digit ID, branch, POPIA accept | Pending profile with account number, then the member menu |
| Send an image in Phase 1 | "I can't accept files yet" then the menu |

## 6. Cleanup

```sql
delete from public.messages
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

delete from public.popia_consents
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

delete from public.popia_audit_logs
where device = 'whatsapp'
  and entity_id in (select id from public.member_profiles where phone like '082000000%');

delete from public.wa_links
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

delete from public.wa_sessions
where wa_id in ('27820000001', '27820000002', '27820000003', '27820000004', '27820000005');

delete from public.wa_messages
where wa_id in ('27820000001', '27820000002', '27820000003', '27820000004', '27820000005');

delete from public.wa_notifications
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

delete from public.family_members
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

delete from public.claims
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

delete from public.payments
where member_profile_id in (select id from public.member_profiles where phone like '082000000%');

delete from public.member_profiles
where phone like '082000000%';
```

Test uploads stay in the `payment-proofs` and `claim-documents` buckets under
`whatsapp/<wa_id>/`. Remove them with the Storage dashboard or the API (delete
by prefix) after the pilot test, so no test files remain public.

If you changed member one's phone to your own handset, add that number to the
`wa_sessions` / `wa_messages` / `wa_links` deletes.
