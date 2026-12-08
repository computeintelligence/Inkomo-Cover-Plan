# WhatsApp templates — exact copy for Meta submission

Category: **Utility** for all nine. No marketing in this release.

Placeholders are positional (`{{1}}`, `{{2}}`, …) and must be sent in the order
listed. The isiZulu copy is a first draft and is marked **needs native review**;
submit it as the `zu` language version of the same template name once reviewed.

Meta reviews each language version separately. Submit the English version first
so Phase 4 can start while the isiZulu review is in progress.

---

## 1. `premium_reminder`

**Parameters:** `{{1}}` first name, `{{2}}` amount, `{{3}}` month, `{{4}}` payment reference

**en**
> Hi {{1}}, your Inkomo Cover Plan premium of R{{2}} for {{3}} is due. Pay to FNB account 63139202864 using reference {{4}}. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, inkokhelo yakho ye-Inkomo Cover Plan engu-R{{2}} ka-{{3}} isidlule. Khokha ku-akhunti ye-FNB engu-63139202864 usebenzisa inkomba {{4}}. Phendula ngo-STOP ukuze uyeke.

---

## 2. `proof_received`

**Parameters:** `{{1}}` first name, `{{2}}` month

**en**
> Hi {{1}}, we received your proof of payment for {{2}}. We will check it and let you know. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, sithole ubufakazi bakho bokukhokha buka-{{2}}. Sizobuhlola bese sikwazisa. Phendula ngo-STOP ukuze uyeke.

---

## 3. `proof_verified`

**Parameters:** `{{1}}` first name, `{{2}}` amount, `{{3}}` month

**en**
> Hi {{1}}, your payment of R{{2}} for {{3}} is verified. Thank you. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, inkokhelo yakho engu-R{{2}} ka-{{3}} iqinisekisiwe. Siyabonga. Phendula ngo-STOP ukuze uyeke.

---

## 4. `proof_rejected`

**Parameters:** `{{1}}` first name, `{{2}}` month

**en**
> Hi {{1}}, we could not verify your proof of payment for {{2}}. Please send a clearer proof or contact your branch. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, asikwazanga ukuqinisekisa ubufakazi bakho bokukhokha buka-{{2}}. Sicela uthumele ubufakazi obucacile noma uxhumane negatsha lakho. Phendula ngo-STOP ukuze uyeke.

---

## 5. `claim_status_update`

**Parameters:** `{{1}}` first name, `{{2}}` deceased name, `{{3}}` status

**en**
> Hi {{1}}, your claim for {{2}} is now {{3}}. We will contact you about the next steps. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, isimangalo sakho sika-{{2}} manje sithi {{3}}. Sizoxhumana nawe mayelana nezinyathelo ezilandelayo. Phendula ngo-STOP ukuze uyeke.

---

## 6. `order_ready`

**Parameters:** `{{1}}` first name, `{{2}}` order/item name, `{{3}}` branch

**en**
> Hi {{1}}, your order {{2}} is ready for collection at {{3}} branch. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, i-oda lakho {{2}} lilungele ukulandwa egatsheni lase-{{3}}. Phendula ngo-STOP ukuze uyeke.

---

## 7. `credit_request_update`

**Parameters:** `{{1}}` first name, `{{2}}` item name, `{{3}}` status

**en**
> Hi {{1}}, your cow credit request for {{2}} is now {{3}}. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, isicelo sakho sesikweletu senkomo sika-{{2}} manje sithi {{3}}. Phendula ngo-STOP ukuze uyeke.

---

## 8. `waiting_period_ended`

**Parameters:** `{{1}}` first name

**en**
> Hi {{1}}, your 6-month waiting period has ended. Your Inkomo Cover Plan benefits are now active. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, isikhathi sakho sokulinda sezinyanga ezi-6 sesiphelile. Izinzuzo zakho ze-Inkomo Cover Plan sezisebenza. Phendula ngo-STOP ukuze uyeke.

---

## 9. `admin_reply_outside_window`

**Parameters:** `{{1}}` first name, `{{2}}` staff reply text

**en**
> Hi {{1}}, our team replied to your message: {{2}}. Reply to continue the conversation. Reply STOP to opt out.

**zu** (needs native review)
> Sawubona {{1}}, ithimba lethu liphendule umyalezo wakho: {{2}}. Phendula ukuze uqhubeke nengxoxo. Phendula ngo-STOP ukuze uyeke.

---

## Submission notes

- Category: Utility. Do not add promotional wording; marketing is out of scope.
- Keep the STOP line on every proactive template.
- `admin_reply_outside_window` carries free text in `{{2}}`; Meta sometimes
  rejects free-text placeholders. Submit it early and keep the fallback (a
  generic "please reply to continue" message) ready if it is rejected.
- Template names must match exactly: they are referenced by `wa-notify` from
  Phase 4 and by `wa-send` template messages.
