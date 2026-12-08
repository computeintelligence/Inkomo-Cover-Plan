// All member-facing WhatsApp copy, in English and isiZulu.
//
// The isiZulu strings are a first draft written to get the flow testable and
// are marked NEEDS NATIVE REVIEW. Have a native isiZulu speaker review them
// before the pilot. Plan names and benefit lines come from the app's own plan
// definitions (src/lib/plans.js) and are shown as defined there.

export type Lang = "en" | "zu";

export const LANGS: Lang[] = ["en", "zu"];

export function normaliseLang(value: unknown): Lang {
  return value === "zu" ? "zu" : "en";
}

const en = {
  greeting: "Hello! 👋 Welcome to *Inkomo Cover Plan* on WhatsApp.",
  choose_language: "Please choose your language.",
  language_set: "English selected.",
  consent_intro:
    "Before we continue, we need your permission under POPIA to use your personal information to help you with your cover. You can withdraw it at any time by replying STOP.",
  policy_intro: "Here is our privacy policy (v{version}):",
  consent_question: "Do you accept?",
  consent_accept: "Accept",
  consent_decline: "Decline",
  consent_declined:
    "No problem. We won't continue on WhatsApp. You can still use the member portal or visit your branch. Reply with any message to start again.",
  consent_recorded: "Thank you. Your consent is recorded.",
  verify_prompt: "To keep your account safe, please reply with the *last 4 digits* of your ID number.",
  verify_invalid: "Please reply with exactly 4 digits.",
  verify_wrong: "That doesn't match our records. {attempts} attempt(s) left.",
  verify_locked: "Too many incorrect attempts. Please try again in {minutes} minutes or contact your branch.",
  verify_unavailable: "We can't verify this profile on WhatsApp. Reply AGENT and our team will help.",
  verify_ok: "Thank you, {name}. You're verified. ✅",
  menu_title: "What would you like to do?",
  menu_button: "Menu",
  menu_cover: "My Cover",
  menu_payments: "Payments",
  menu_claims: "Claims",
  menu_cows: "Cow Shop",
  menu_savings: "Savings & Credit",
  menu_stokvel: "Stokvel",
  menu_privacy: "Privacy",
  menu_language: "Language",
  menu_agent: "Talk to Us",
  cover_title: "Your cover",
  cover_no_plans: "No plan is selected on your profile. Reply AGENT so we can help.",
  cover_addons: "Add-ons",
  cover_status: "Status",
  cover_waiting: "Waiting period ends: {date}",
  cover_waiting_done: "Waiting period: completed",
  cover_branch: "Branch: {branch}",
  cover_account: "Account: {account}",
  cover_agent: "Agent: {name} — {phone}",
  cover_total: "Total monthly premium: {amount}",
  cover_beneficiaries_btn: "Beneficiaries",
  payments_title: "Recent payments",
  payments_none: "No payments are showing on your account yet.",
  payments_pay_button: "Payment details",
  payments_proof_button: "Upload proof",
  payments_back_button: "Back to menu",
  instructions_title: "Payment details",
  instructions_plan: "Plan premium — {bank}",
  instructions_cow: "Cow savings — {bank}",
  instructions_bank: "Bank: {bank}",
  instructions_account_name: "Account name: {name}",
  instructions_account_no: "Account number: {number}",
  instructions_reference: "Reference: {reference}",
  instructions_amount: "Amount: {amount}",
  instructions_note: "Please use {reference} as your payment reference.",
  instructions_none: "You don't have an active payment instruction. Reply AGENT for help.",
  privacy_title: "Privacy policy (v{version})",
  privacy_footer: "Reply MENU to go back to the menu.",
  privacy_missing: "The privacy policy is not available right now. Please contact your branch.",
  handover_recorded: "I've passed your message to our team. We'll reply during office hours ({hours}).",
  handover_branch: "Branch: {branch} — {phone}",
  handover_hours: "Office hours: {hours}",
  handover_default_hours: "Mon–Fri, 08:00–16:30",
  help:
    "I can help with your cover, payments, claims, savings, stokvel and privacy. Reply MENU to see the options.",
  stop_confirmed:
    "You've stopped receiving messages from Inkomo Cover Plan on WhatsApp. If you change your mind, reply with any message to start again.",
  not_member:
    "This number isn't linked to a member profile yet. Reply REGISTER to sign up, or contact your branch for help.",
  not_member_office: "Office: {phone}",
  media_not_supported:
    "I can't accept files on WhatsApp yet. This is coming soon. Reply MENU to continue.",
  generic_error: "Sorry, something went wrong. Please try again later or reply AGENT.",
  status_active: "Active",
  status_pending: "Pending",
  status_lapsed: "Lapsed",
  status_cancelled: "Cancelled",
  payment_type_monthly: "Monthly premium",
  payment_type_cow_savings: "Cow savings",
  payment_type_admin_fee: "Admin fee",
  payment_type_addon: "Add-on",
  proof_not_submitted: "No proof",
  proof_pending_review: "Pending review",
  proof_verified: "Verified",
  proof_rejected: "Rejected",
  and_more: "…and {count} more",

  // Phase 2 — beneficiaries
  ben_title: "Your beneficiaries",
  ben_none: "No beneficiaries are listed on your profile.",
  ben_extra_fee: " (extended family +{fee}/mo)",
  ben_add_btn: "Add",
  ben_remove_btn: "Remove",
  ben_add_name: "Please reply with the beneficiary's full name.",
  ben_invalid_name: "Please reply with the beneficiary's full name (at least 2 characters).",
  ben_add_relationship: "What is {name}'s relationship to you?",
  relationship_button: "Choose",
  ben_add_extended: "Is {name} an extended family member? An extra {fee} per month applies.",
  ben_yes: "Yes",
  ben_no: "No",
  ben_add_confirm: "Please check:\n*Name:* {name}\n*Relationship:* {relationship}\n*Extended family:* {extended}",
  ben_added: "✅ {name} has been added as your {relationship} beneficiary.",
  ben_added_fee: "An extra {fee} per month now applies for this extended family member.",
  ben_remove_pick: "Which beneficiary would you like to remove?",
  ben_remove_confirm: "Remove {name} from your beneficiaries?",
  ben_removed: "✅ {name} has been removed from your beneficiaries.",
  ben_limit:
    "You have reached the number of beneficiaries that can be added in chat. Please use the member portal or reply AGENT.",
  reauth_prompt: "For your security, please reply with the *last 4 digits* of your ID number to confirm.",
  rel_spouse: "Spouse",
  rel_child: "Child",
  rel_parent: "Parent",
  rel_sibling: "Sibling",
  rel_extended: "Extended family",

  // Phase 2 — claims
  claims_title: "Your claims",
  claims_none: "You have no claims on record.",
  claim_new_btn: "New claim",
  claim_waiting_warning:
    "⚠️ Your 6-month waiting period ends on {date}. A claim submitted before then may be declined or need special approval.",
  claim_name_prompt: "We're sorry for your loss. What is the full name of the deceased?",
  claim_relationship_prompt: "What was {name}'s relationship to you?",
  claim_dod_prompt: "Please reply with the date of death as YYYY-MM-DD (for example 2026-11-30).",
  claim_dod_invalid: "Please reply with a valid date of death as YYYY-MM-DD. The date cannot be in the future.",
  claim_cert_prompt: "Please send a photo or PDF of the death certificate.",
  claim_cert_required: "The death certificate is required. Please send it as a photo or PDF.",
  claim_id_prompt: "Please send a photo or PDF of the deceased's ID document, or reply SKIP.",
  claim_skip: "SKIP",
  claim_payout_prompt: "How would you prefer the benefit to be settled?",
  claim_payout_service: "Livestock/groceries",
  claim_payout_cash: "Cash",
  claim_cash_warning:
    "Please note: benefits are settled as livestock, groceries or goats. A cash request is only considered with admin approval.",
  claim_confirm:
    "Please check:\n*Deceased:* {name}\n*Relationship:* {relationship}\n*Date of death:* {date}\n*Payout preference:* {payout}",
  claim_received:
    "✅ Your claim has been submitted. Reference: {reference}. We will keep you updated and may call you.",
  claim_received_waiting: "Your claim was submitted during the waiting period and will be reviewed by our team.",
  claim_status_submitted: "Submitted",
  claim_status_under_review: "Under review",
  claim_status_approved: "Approved",
  claim_status_rejected: "Rejected",
  claim_status_paid_out: "Paid out",

  // Phase 2 — proof of payment
  proof_choose_type: "Which payment are you sending proof for? ({month})",
  proof_plan_btn: "Plan premium",
  proof_cow_btn: "Cow savings",
  proof_prompt: "Please send a photo or PDF of your proof of payment for {month} ({amount}).",
  proof_received: "✅ Thank you. We received your proof of payment for {month} and will check it.",
  proof_need_file: "Please send the proof as a photo (JPG/PNG) or a PDF.",
  proof_already_verified: "Your proof for {month} is already verified. Nothing more is needed.",
  proof_no_cow: "Cow savings is not active on your profile. Reply AGENT if this is wrong.",
  media_upload_failed: "We couldn't open that file. Please send a photo (JPG/PNG) or a PDF under 10 MB.",

  // Phase 3 — cow shop, savings and stokvel
  cows_title: "Cow shop",
  cows_none: "No animals are listed for sale right now. Reply AGENT and our team will help.",
  cows_note: "Prices come from our current stock list. Reply AGENT to order or ask a question.",
  savings_title: "Your savings",
  savings_none: "No savings account is linked to your profile yet. Reply AGENT so we can help.",
  savings_balance: "Balance: {amount}",
  savings_monthly: "Monthly cow savings: {amount}",
  savings_status: "Status: {status}",
  savings_credit_on: "Cow credit requests: available",
  savings_credit_off: "Cow credit requests: not available",
  savings_open_requests: "Open credit requests",
  savings_request_line: "• {item} — {amount} shortfall — {status}",
  savings_bank: "Savings bank: {bank} — {number}",
  savings_note: "Reply AGENT to request cow credit or change your savings.",
  stokvel_title: "Your stokvel",
  stokvel_none: "You are not in a stokvel group on our records. Reply AGENT if this is wrong.",
  stokvel_target: "Target: {combo} — {amount}",
  stokvel_monthly: "Contribution: {amount}/month",
  stokvel_paid: "Paid: {amount} over {months} month(s)",
  stokvel_note: "Reply AGENT for changes to your stokvel group.",
  channel_disabled: "This service is not available on WhatsApp right now. Reply AGENT for help.",
  status_approved: "Approved",
  status_rejected: "Rejected",
  status_collected: "Collected",
  status_completed: "Completed",
  status_suspended: "Suspended",
  status_closed: "Closed",
  welcome_title: "Welcome to *Inkomo Cover Plan* on WhatsApp.",
  welcome_body: "This number isn't linked to a member yet. What would you like to do?",
  welcome_register: "Register",
  welcome_existing: "Already a member",
  welcome_contact: "Office contact",
  welcome_office: "Our office: {phone}. Office hours: {hours}.\n\nReply REGISTER to sign up.",
  welcome_existing_body:
    "We couldn't find a member profile for this number. If you're already a member, ask your branch to update the phone number on your profile — or reply REGISTER to sign up.",
  reg_name_prompt: "Let's get you registered. Reply with your *full name* (first name and surname).",
  reg_name_invalid: "Please reply with your full name, for example: Thabo Mokoena.",
  reg_id_prompt: "Thanks, {name}. Reply with your *13-digit SA ID number*.",
  reg_id_invalid: "That doesn't look like a 13-digit SA ID number. Please check it and reply again.",
  reg_branch_prompt: "Which branch is closest to you?",
  reg_consent_intro:
    "Almost done. To register you we need your permission under POPIA to use your personal information. You can withdraw it any time by replying STOP.",
  reg_done:
    "You're registered, {name}! 🎉\n\nAccount number: *{account}*\nBranch: {branch}\nStatus: Pending\n\nOur team will contact you to complete your cover. Reply MENU to see what you can do now.",
  reg_exists: "This number is already registered. Reply MENU to continue.",
  reg_declined:
    "We can't register you without your POPIA permission. Reply with any message if you change your mind.",
  reg_failed: "Sorry, we couldn't finish your registration. Please try again or reply AGENT.",
  reg_plan_prompt: "Which plan would you like?",
  reg_plan_none: "Decide later",
  reg_plan_none_desc: "Our team will help you choose",
  reg_plan_desc: "{amount}/month · {members} member(s)",
  reg_grocery_prompt: "Would you like to add Grocery Cover for an extra {fee} per month?",
  reg_goat_prompt: "Would you like to add Goat Cover for an extra {fee} per month?",
  reg_plan_line: "Plan: {plan} — {amount}/month",

  // Phase 5 — cow shop orders
  cows_order_btn: "Order",
  cows_orders_btn: "My orders",
  cows_order_pick: "Which would you like to order?",
  cows_order_confirm:
    "Order *{item}* for {amount}?\n\nOur team will confirm the order and arrange payment and collection.",
  cows_order_yes: "Place order",
  cows_order_done:
    "✅ Order received: *{item}* — {amount}.\nReference: {reference}\nBranch: {branch}\n\nOur team will contact you to confirm payment. Track it under My orders.",
  cows_orders_title: "Your orders",
  cows_orders_none: "You have no orders yet. Reply COW SHOP to see what is available.",
  cows_orders_line: "• {item} — {amount} — {status}",
  cows_order_limit: "You already have {count} open order(s). Please wait for our team before ordering again.",
  cows_order_unavailable: "That item is no longer available. Reply COW SHOP to see the current list.",
  order_status_pending: "Pending",
  order_status_confirmed: "Confirmed",
  order_status_ready_for_collection: "Ready for collection",
  order_status_collected: "Collected",
  order_status_cancelled: "Cancelled",

  // Phase 5 — emergency cow credit
  savings_credit_btn: "Request credit",
  savings_proof_btn: "Upload proof",
  savings_recent_requests: "Your credit requests",
  credit_pick: "Which cow or combo would you like on credit?",
  credit_no_account: "You need a savings account before you can request cow credit. Reply AGENT so we can help.",
  credit_disabled: "Cow credit is not available right now. Reply AGENT for help.",
  credit_summary: "*{item}*\nPrice: {price}\nYour savings: {savings}\nShortfall on credit: {shortfall}",
  credit_covered: "Your savings cover the full price. Management will still review the request.",
  credit_installment_prompt: "How much can you repay each month? Reply with an amount in rand, for example 500.",
  credit_installment_invalid: "Please reply with a monthly amount greater than zero, for example 500.",
  credit_reason_prompt: "Why do you need this cow now? Reply with a short reason.",
  credit_reason_invalid: "Please reply with a short reason (at least 3 characters).",
  credit_confirm:
    "Please check:\n\n*Item:* {item}\n*Price:* {price}\n*Savings applied:* {savings}\n*Shortfall:* {shortfall}\n*Monthly instalment:* {installment}\n*Reason:* {reason}",
  credit_submit_btn: "Submit request",
  credit_cancel_btn: "Cancel",
  credit_done:
    "✅ Your credit request has been sent to management.\nReference: {reference}\n\nWe will let you know the decision on WhatsApp.",
  credit_limit: "You already have an open credit request. Please wait for the decision before requesting another.",
  credit_cancelled: "Credit request cancelled.",

  // Phase 5 — privacy self-service
  privacy_menu_body: "What would you like to do?",
  privacy_policy_btn: "Privacy policy",
  privacy_consent_btn: "My consent",
  privacy_prefs_btn: "Communication preferences",
  privacy_request_btn: "Data request",
  privacy_consent_status: "*POPIA consent:* {status}\nRecorded: {date}",
  privacy_consent_active: "Active",
  privacy_consent_withdrawn: "Withdrawn",
  privacy_consent_none: "No consent record was found on your profile. Reply AGENT for help.",
  privacy_consent_withdraw_btn: "Withdraw consent",
  privacy_consent_give_btn: "Give consent",
  privacy_withdraw_confirm:
    "Withdraw your POPIA consent? We will stop processing your information for WhatsApp and stop proactive messages.",
  privacy_withdraw_yes: "Withdraw",
  privacy_withdrawn:
    "Your POPIA consent has been withdrawn. Reply with any message to start again, or contact your branch.",
  privacy_consent_given: "Thank you. Your POPIA consent has been recorded.",
  privacy_prefs_title: "Communication preferences",
  privacy_prefs_line: "{channel}: {state}",
  privacy_prefs_pick: "Which preference would you like to change?",
  privacy_prefs_saved: "{channel} is now {state}.",
  privacy_channel_sms: "SMS",
  privacy_channel_whatsapp: "WhatsApp",
  privacy_channel_email: "Email",
  privacy_channel_telephone: "Phone calls",
  privacy_channel_marketing: "Marketing messages",
  privacy_on: "on",
  privacy_off: "off",
  privacy_request_pick: "What kind of request would you like to make?",
  privacy_request_access: "Access my information",
  privacy_request_correction: "Correct my information",
  privacy_request_deletion: "Delete my information",
  privacy_details_prompt: "Please describe what you would like us to {action}.",
  privacy_details_invalid: "Please reply with a short description (at least 3 characters).",
  privacy_request_confirm: "Submit this request?\n\n*Type:* {type}\n*Details:* {details}",
  privacy_submit_btn: "Submit request",
  privacy_request_done:
    "✅ Your request has been submitted.\nReference: {reference}\n\nOur team will respond within 30 days.",
  privacy_request_cancelled: "Request cancelled.",
  privacy_action_access: "share",
  privacy_action_correction: "correct",
  privacy_action_deletion: "delete",
  privacy_request_type_access: "Access",
  privacy_request_type_correction: "Correction",
  privacy_request_type_deletion: "Deletion",
  privacy_requests_disabled: "Data requests are not available on WhatsApp right now. Reply AGENT for help.",
};

// NEEDS NATIVE REVIEW — draft isiZulu.
const zu: Record<keyof typeof en, string> = {
  greeting: "Sawubona! 👋 Siyakwamukela ku-*Inkomo Cover Plan* ku-WhatsApp.",
  choose_language: "Sicela ukhethe ulimi wakho.",
  language_set: "Kukhethwe isiZulu.",
  consent_intro:
    "Ngaphambi kokuthi siqhubeke, sidinga imvume yakho ngaphansi kwe-POPIA ukuze sisebenzise imininingwane yakho ukukusiza ngekhava yakho. Ungayihoxisa noma nini ngokuphendula ngo-STOP.",
  policy_intro: "Nansi inqubomgomo yethu yobumfihlo (v{version}):",
  consent_question: "Ingabe uyavuma?",
  consent_accept: "Ngiyavuma",
  consent_decline: "Angivumi",
  consent_declined:
    "Akunankinga. Ngeke siqhubeke ku-WhatsApp. Usengasebenzisa i-portal yamalungu noma uvakashele igatsha lakho. Phendula ngawo noma yimuphi umyalezo ukuze uqale futhi.",
  consent_recorded: "Siyabonga. Imvume yakho isibhaliwe.",
  verify_prompt:
    "Ukuze siphephise i-akhawunti yakho, sicela uphendule ngezinombolo ezi-*4 zokugcina* zomazisi wakho.",
  verify_invalid: "Sicela uphendule ngezinombolo ezi-4 kuphela.",
  verify_wrong: "Lokho akuhambisani namarekhodi ethu. Kusele imizamo engu-{attempts}.",
  verify_locked:
    "Imizamo eminingi engalungile. Sicela uzame futhi emizuzwini engu-{minutes} noma uxhumane negatsha lakho.",
  verify_unavailable:
    "Asikwazi ukuqinisekisa le phrofayela ku-WhatsApp. Phendula ngo-AGENT ukuze ithimba lethu likusize.",
  verify_ok: "Siyabonga, {name}. Uqinisekisiwe. ✅",
  menu_title: "Ungathanda ukwenzani?",
  menu_button: "Imenyu",
  menu_cover: "Ikhava yami",
  menu_payments: "Izinkokhelo",
  menu_claims: "Izimangalo",
  menu_cows: "Ishopo lezinkomo",
  menu_savings: "Ukonga nesikweletu",
  menu_stokvel: "Isitokofela",
  menu_privacy: "Ubumfihlo",
  menu_language: "Ulimi",
  menu_agent: "Khuluma nathi",
  cover_title: "Ikhava yakho",
  cover_no_plans: "Awukakhethi uhlelo kuphrofayela yakho. Phendula ngo-AGENT ukuze sikusize.",
  cover_addons: "Izengezo",
  cover_status: "Isimo",
  cover_waiting: "Isikhathi sokulinda siphela: {date}",
  cover_waiting_done: "Isikhathi sokulinda: sesiphelile",
  cover_branch: "Igatsha: {branch}",
  cover_account: "I-akhawunti: {account}",
  cover_agent: "Umenzeli: {name} — {phone}",
  cover_total: "Isamba senyanga: {amount}",
  cover_beneficiaries_btn: "Abazuzi",
  payments_title: "Izinkokhelo zakamuva",
  payments_none: "Asikho izinkokhelo ezibonisiwe ku-akhawunti yakho okwamanje.",
  payments_pay_button: "Ukukhokha",
  payments_proof_button: "Thumela ubufakazi",
  payments_back_button: "Buyela emenyu",
  instructions_title: "Imininingwane yokukhokha",
  instructions_plan: "Inkokhelo yohlelo — {bank}",
  instructions_cow: "Ukonga kwenkomo — {bank}",
  instructions_bank: "Ibhange: {bank}",
  instructions_account_name: "Igama le-akhawunti: {name}",
  instructions_account_no: "Inombolo ye-akhawunti: {number}",
  instructions_reference: "Inkomba: {reference}",
  instructions_amount: "Inani: {amount}",
  instructions_note: "Sicela usebenzise u-{reference} njengenkomba yokukhokha.",
  instructions_none: "Awunayo imininingwane yokukhokha okwamanje. Phendula ngo-AGENT ukuze sikusize.",
  privacy_title: "Inqubomgomo yobumfihlo (v{version})",
  privacy_footer: "Phendula ngo-MENU ukuze ubuyele emenyu.",
  privacy_missing: "Inqubomgomo yobumfihlo ayitholakali okwamanje. Sicela uxhumane negatsha lakho.",
  handover_recorded:
    "Sidlulise umyalezo wakho ethimbeni lethu. Sizokuphendula phakathi namahora okusebenza ({hours}).",
  handover_branch: "Igatsha: {branch} — {phone}",
  handover_hours: "Amahora okusebenza: {hours}",
  handover_default_hours: "UMsombuluko–uLwesihlanu, 08:00–16:30",
  help:
    "Ngingakusiza ngekhava yakho, izinkokhelo, izimangalo, ukonga, isitokofela nobumfihlo. Phendula ngo-MENU ukuze ubone izinketho.",
  stop_confirmed:
    "Uyekile ukuthola imiyalezo evela ku-Inkomo Cover Plan ku-WhatsApp. Uma ushintsha umqondo, phendula ngawo noma yimuphi umyalezo ukuze uqale futhi.",
  not_member:
    "Le sevisi ye-WhatsApp ingeyamalungu akhona e-Inkomo Cover Plan. Sicela uxhumane negatsha lakho ukuze ujoyine.",
  not_member_office: "Ihhovisi: {phone}",
  media_not_supported:
    "Angikwazi ukwamukela amafayela ku-WhatsApp okwamanje. Lokhu kuzofika maduze. Phendula ngo-MENU ukuze uqhubeke.",
  generic_error: "Ngiyaxolisa, kube nephutha. Sicela uzame futhi kamuva noma uphendule ngo-AGENT.",
  status_active: "Kuyasebenza",
  status_pending: "Kusalindile",
  status_lapsed: "Kuphelile",
  status_cancelled: "Kukhanseliwe",
  payment_type_monthly: "Inkokhelo yenyanga",
  payment_type_cow_savings: "Ukonga kwenkomo",
  payment_type_admin_fee: "Imali yokuqala",
  payment_type_addon: "Isengezo",
  proof_not_submitted: "Akukho bufakazi",
  proof_pending_review: "Kusalindwe ukuhlolwa",
  proof_verified: "Kuqinisekisiwe",
  proof_rejected: "Kwenqatshiwe",
  and_more: "…nokunye okungu-{count}",

  ben_title: "Abazuzi bakho",
  ben_none: "Akukho bazuzi ababhalisiwe kuphrofayela yakho.",
  ben_extra_fee: " (umndeni owengeziwe +{fee}/nyanga)",
  ben_add_btn: "Engeza",
  ben_remove_btn: "Susa",
  ben_add_name: "Sicela uphendule ngegama eliphelele lomzuzi.",
  ben_invalid_name: "Sicela uphendule ngegama eliphelele lomzuzi (okungenani izinhlamvu ezi-2).",
  ben_add_relationship: "Ubudlelwano buka-{name} nawe bungubuni?",
  relationship_button: "Khetha",
  ben_add_extended: "Ingabe u-{name} uyingxenye yomndeni owengeziwe? Kukhokhwa imali eyengeziwe engu-{fee} ngenyanga.",
  ben_yes: "Yebo",
  ben_no: "Cha",
  ben_add_confirm: "Sicela uhlole:\n*Igama:* {name}\n*Ubudlelwano:* {relationship}\n*Umndeni owengeziwe:* {extended}",
  ben_added: "✅ U-{name} wengezwe njengomzuzi wakho ({relationship}).",
  ben_added_fee: "Manje kukhokhwa imali eyengeziwe engu-{fee} ngenyanga kulo mzuzi womndeni owengeziwe.",
  ben_remove_pick: "Yimuphi umzuzi ofuna ukumsusa?",
  ben_remove_confirm: "Susa u-{name} kubazuzi bakho?",
  ben_removed: "✅ U-{name} ususiwe kubazuzi bakho.",
  ben_limit:
    "Ufinyelele inani labazuzi abangengezwa kusihloko. Sicela usebenzise i-portal yamalungu noma uphendule ngo-AGENT.",
  reauth_prompt: "Ukuze siphephise i-akhawunti yakho, sicela uphendule ngezinombolo ezi-*4 zokugcina* zomazisi wakho ukuze uqinisekise.",
  rel_spouse: "Umyeni/umkami",
  rel_child: "Ingane",
  rel_parent: "Umzali",
  rel_sibling: "Umfowethu/udadewethu",
  rel_extended: "Umndeni owengeziwe",

  claims_title: "Izimangalo zakho",
  claims_none: "Awunazo izimangalo ezirekhodiwe.",
  claim_new_btn: "Isimangalo esisha",
  claim_waiting_warning:
    "⚠️ Isikhathi sakho sokulinda sezinyanga ezi-6 siphela ngo-{date}. Isimangalo esifakwa ngaphambi kwalokho singanqatshwa noma sidinge imvume ekhethekile.",
  claim_name_prompt: "Siyaxolisa ngokulahlekelwa kwakho. Igama eliphelele lomuntu oshonile ngubani?",
  claim_relationship_prompt: "Ubudlelwano buka-{name} nawe bungubuni?",
  claim_dod_prompt: "Sicela uphendule ngosuku lokushona ngendlela engu-YYYY-MM-DD (isibonelo 2026-11-30).",
  claim_dod_invalid: "Sicela uphendule ngosuku lokushona olufanele ngendlela engu-YYYY-MM-DD. Usuku akukwazi ukuba ngoluzayo.",
  claim_cert_prompt: "Sicela uthumele isithombe noma i-PDF yesitifiketi sokushona.",
  claim_cert_required: "Isitifiketi sokushona siyadingeka. Sicela usithumele ngesithombe noma nge-PDF.",
  claim_id_prompt: "Sicela uthumele isithombe noma i-PDF yomazisi womuntu oshonile, noma uphendule ngo-SKIP.",
  claim_skip: "SKIP",
  claim_payout_prompt: "Ungathanda ukuthi inzuzo ikhokhwe kanjani?",
  claim_payout_service: "Imfuyo/nokudla",
  claim_payout_cash: "Imali",
  claim_cash_warning:
    "Qaphela: izinzuzo zikhokhwa ngemfuyo, ukudla noma izimbuzi. Isicelo semali sibhekwa kuphela ngemvume yomphathi.",
  claim_confirm:
    "Sicela uhlole:\n*Oshonile:* {name}\n*Ubudlelwano:* {relationship}\n*Usuku lokushona:* {date}\n*Indlela yokukhokha:* {payout}",
  claim_received:
    "✅ Isimangalo sakho sifakiwe. Inkomba: {reference}. Sizoqhubeka nokukwazisa futhi kungenzeka sikushayele ucingo.",
  claim_received_waiting: "Isimangalo sakho safakwa phakathi nesikhathi sokulinda futhi sizobuyekezwa yithimba lethu.",
  claim_status_submitted: "Sifakiwe",
  claim_status_under_review: "Siyabuyekeza",
  claim_status_approved: "Kuvunyiwe",
  claim_status_rejected: "Kwenqatshiwe",
  claim_status_paid_out: "Kukhokhiwe",

  proof_choose_type: "Uthumela ubufakazi bakwiphi inkokhelo? ({month})",
  proof_plan_btn: "Inkokhelo yohlelo",
  proof_cow_btn: "Ukonga kwenkomo",
  proof_prompt: "Sicela uthumele isithombe noma i-PDF yobufakazi bokukhokha buka-{month} ({amount}).",
  proof_received: "✅ Siyabonga. Sithole ubufakazi bokukhokha buka-{month} futhi sizobuhlola.",
  proof_need_file: "Sicela uthumele ubufakazi ngesithombe (JPG/PNG) noma nge-PDF.",
  proof_already_verified: "Ubufakazi buka-{month} buseqinisekisiwe. Akukho okunye okudingekayo.",
  proof_no_cow: "Ukonga kwenkomo akusebenzi kuphrofayela yakho. Phendula ngo-AGENT uma lokhu kungalungile.",
  media_upload_failed: "Asikwazanga ukuvula leli fayela. Sicela uthumele isithombe (JPG/PNG) noma i-PDF engaphansi kuka-10 MB.",

  cows_title: "Ishopo lezinkomo",
  cows_none: "Azikho izinkomo ezidayiswayo okwamanje. Phendula ngo-AGENT ukuze ithimba lethu likusize.",
  cows_note: "Izintengo zivela ohlwini lwethu lwamanje. Phendula ngo-AGENT ukuze u-ode noma ubuze umbuzo.",
  savings_title: "Ukonga kwakho",
  savings_none: "Ayikho i-akhawunti yokonga exhunywe kuphrofayela yakho okwamanje. Phendula ngo-AGENT ukuze sikusize.",
  savings_balance: "Ibhalansi: {amount}",
  savings_monthly: "Ukonga kwenkomo kwenyanga: {amount}",
  savings_status: "Isimo: {status}",
  savings_credit_on: "Izicelo zesikweletu senkomo: ziyatholakala",
  savings_credit_off: "Izicelo zesikweletu senkomo: azitholakali",
  savings_open_requests: "Izicelo zesikweletu ezivuliwe",
  savings_request_line: "• {item} — {amount} esilele — {status}",
  savings_bank: "Ibhange lokonga: {bank} — {number}",
  savings_note: "Phendula ngo-AGENT ukuze ucele isikweletu senkomo noma ushintshe ukonga kwakho.",
  stokvel_title: "Isitokofela sakho",
  stokvel_none: "Awukho eqenjini lesitokofela kumarekhodi ethu. Phendula ngo-AGENT uma lokhu kungalungile.",
  stokvel_target: "Inhloso: {combo} — {amount}",
  stokvel_monthly: "Umnikelo: {amount}/nyanga",
  stokvel_paid: "Kukhokhiwe: {amount} ezinyangeni ezingu-{months}",
  stokvel_note: "Phendula ngo-AGENT ukuze kushintshwe iqembu lakho lesitokofela.",
  channel_disabled: "Le sevisi ayitholakali ku-WhatsApp okwamanje. Phendula ngo-AGENT ukuze uthole usizo.",
  status_approved: "Kuvunyiwe",
  status_rejected: "Kwenqatshiwe",
  status_collected: "Kuthathiwe",
  status_completed: "Kuqediwe",
  status_suspended: "Kumisiwe",
  status_closed: "Kuvaliwe",
  welcome_title: "Siyakwamukela ku-*Inkomo Cover Plan* ku-WhatsApp.",
  welcome_body: "Le nombolo ayixhunyiwe nelungu okwamanje. Ungathanda ukwenzani?",
  welcome_register: "Bhalisa",
  welcome_existing: "Sengivele ngiyilungu",
  welcome_contact: "Ihhovisi",
  welcome_office: "Ihhovisi lethu: {phone}. Amahora okusebenza: {hours}.\n\nPhendula ngo-REGISTER ukubhalisa.",
  welcome_existing_body:
    "Asitholanga iphrofayela yelungu yale nombolo. Uma usuvele uyilungu, cela igatsha lakho ukuthi lishintshe inombolo kuphrofayela yakho — noma uphendule ngo-REGISTER ukubhalisa.",
  reg_name_prompt: "Ake siqale ukubhalisa. Phendula nge-*gama lakho eliphelele* (igama nesibongo).",
  reg_name_invalid: "Sicela uphendule ngegama lakho eliphelele, isibonelo: Thabo Mokoena.",
  reg_id_prompt: "Ngiyabonga, {name}. Phendula ngenombolo yakho ye-*ID yaseNingizimu Afrika enezinombolo ezingu-13*.",
  reg_id_invalid: "Leyo ayibukeki njengenombolo ye-ID enezinombolo ezingu-13. Sicela uyihlole bese uphendula futhi.",
  reg_branch_prompt: "Yiliphi igatsha eliseduze nawe?",
  reg_consent_intro:
    "Secishe saqeda. Ukuze sikubhalise sidinga imvume yakho ngaphansi kwe-POPIA yokusebenzisa imininingwane yakho. Ungayihoxisa noma nini ngokuphendula ngo-STOP.",
  reg_done:
    "Usubhalisile, {name}! 🎉\n\nInombolo ye-akhawunti: *{account}*\nIgatsha: {branch}\nIsimo: Kulindile\n\nIthimba lethu lizokuxhumana nawe ukuze siqedele ikhava yakho. Phendula ngo-MENU ukubona okungenzeka manje.",
  reg_exists: "Le nombolo isivele ibhalisiwe. Phendula ngo-MENU ukuqhubeka.",
  reg_declined:
    "Asikwazi ukukubhalisa ngaphandle kwemvume yakho ye-POPIA. Phendula nganoma yimuphi umyalezo uma ushintsha umqondo.",
  reg_failed: "Uxolo, asikwazanga ukuqedela ukubhalisa kwakho. Sicela uzame futhi noma uphendule ngo-AGENT.",
  reg_plan_prompt: "Yiluphi uhlelo ongaluthanda?",
  reg_plan_none: "Nquma kamuva",
  reg_plan_none_desc: "Ithimba lethu lizokusiza ukukhetha",
  reg_plan_desc: "{amount}/nyanga · ilungu elingu-{members}",
  reg_grocery_prompt: "Ungathanda ukwengeza i-Grocery Cover ngemali eyengeziwe engu-{fee} ngenyanga?",
  reg_goat_prompt: "Ungathanda ukwengeza i-Goat Cover ngemali eyengeziwe engu-{fee} ngenyanga?",
  reg_plan_line: "Uhlelo: {plan} — {amount}/nyanga",

  cows_order_btn: "Oda",
  cows_orders_btn: "Ama-oda ami",
  cows_order_pick: "Yikuphi ongathanda ukuyoda?",
  cows_order_confirm:
    "Oda *{item}* ngo-{amount}?\n\nIthimba lethu lizoqinisekisa i-oda futhi lihlele ukukhokha nokulandwa.",
  cows_order_yes: "Faka i-oda",
  cows_order_done:
    "✅ I-oda lamukelwe: *{item}* — {amount}.\nInkomba: {reference}\nIgatsha: {branch}\n\nIthimba lethu lizoxhumana nawe ukuqinisekisa inkokhelo. Landelela ku-Ama-oda ami.",
  cows_orders_title: "Ama-oda akho",
  cows_orders_none: "Awunawo ama-oda okwamanje. Phendula ngo-COW SHOP ukubona okutholakalayo.",
  cows_orders_line: "• {item} — {amount} — {status}",
  cows_order_limit: "Usunama-oda angu-{count} avulekile. Sicela ulinde ithimba lethu ngaphambi kokuoda futhi.",
  cows_order_unavailable: "Leyo nto ayisatholakali. Phendula ngo-COW SHOP ukubona uhlu lwamanje.",
  order_status_pending: "Kulindile",
  order_status_confirmed: "Kuqinisekisiwe",
  order_status_ready_for_collection: "Kulungele ukulandwa",
  order_status_collected: "Kulandiwe",
  order_status_cancelled: "Kukhanseliwe",

  savings_credit_btn: "Cela isikweletu",
  savings_proof_btn: "Thumela ubufakazi",
  savings_recent_requests: "Izicelo zakho zesikweletu",
  credit_pick: "Iyiphi inkomo noma i-combo ongayifuna ngesikweletu?",
  credit_no_account:
    "Udinga i-akhawunti yokonga ngaphambi kokucela isikweletu senkomo. Phendula ngo-AGENT ukuze sikusize.",
  credit_disabled: "Isikweletu senkomo asitholakali okwamanje. Phendula ngo-AGENT ukuze sikusize.",
  credit_summary: "*{item}*\nIntengo: {price}\nUkonga kwakho: {savings}\nInselelo yesikweletu: {shortfall}",
  credit_covered: "Ukonga kwakho kukhokhela yonke intengo. Ukuphatha kuzobuyekeza isicelo.",
  credit_installment_prompt: "Ungakhokha malini nyangazonke? Phendula ngenani lama-rand, isibonelo 500.",
  credit_installment_invalid: "Sicela uphendule ngenani lenyanga elingaphezu kuka-zero, isibonelo 500.",
  credit_reason_prompt: "Kungani udinga le nkomo manje? Phendula ngesizathu esifushane.",
  credit_reason_invalid: "Sicela uphendule ngesizathu esifushane (okungenani izinhlamvu ezi-3).",
  credit_confirm:
    "Sicela uhlole:\n\n*Into:* {item}\n*Intengo:* {price}\n*Ukonga okusetshenzisiwe:* {savings}\n*Inselelo:* {shortfall}\n*Inkokhelo yenyanga:* {installment}\n*Isizathu:* {reason}",
  credit_submit_btn: "Thumela isicelo",
  credit_cancel_btn: "Khansela",
  credit_done: "✅ Isicelo sakho sesikweletu sithunyelwe kwabaphathi.\nInkomba: {reference}\n\nSizokwazisa isinqumo ku-WhatsApp.",
  credit_limit: "Usunaso isicelo sesikweletu esivulekile. Sicela ulinde isinqumo ngaphambi kokucela esinye.",
  credit_cancelled: "Isicelo sesikweletu sikhanseliwe.",

  privacy_menu_body: "Ungathanda ukwenzani?",
  privacy_policy_btn: "Inqubomgomo yobumfihlo",
  privacy_consent_btn: "Imvume yami",
  privacy_prefs_btn: "Izintandokazi zokuxhumana",
  privacy_request_btn: "Isicelo semininingwane",
  privacy_consent_status: "*Imvume ye-POPIA:* {status}\nIbhalwe: {date}",
  privacy_consent_active: "Iyasebenza",
  privacy_consent_withdrawn: "Ihoxisiwe",
  privacy_consent_none: "Asitholanga rekhodi yemvume kuphrofayela yakho. Phendula ngo-AGENT ukuze sikusize.",
  privacy_consent_withdraw_btn: "Hoxisa imvume",
  privacy_consent_give_btn: "Nikeza imvume",
  privacy_withdraw_confirm:
    "Hoxisa imvume yakho ye-POPIA? Sizoyeka ukusebenzisa imininingwane yakho ku-WhatsApp futhi siyeke imiyalezo ezizenzakalelayo.",
  privacy_withdraw_yes: "Hoxisa",
  privacy_withdrawn:
    "Imvume yakho ye-POPIA ihoxisiwe. Phendula nganoma yimuphi umyalezo ukuqala futhi, noma uxhumane negatsha lakho.",
  privacy_consent_given: "Siyabonga. Imvume yakho ye-POPIA ibhaliwe.",
  privacy_prefs_title: "Izintandokazi zokuxhumana",
  privacy_prefs_line: "{channel}: {state}",
  privacy_prefs_pick: "Yikuphi ukuthanda ongakushintsha?",
  privacy_prefs_saved: "{channel} manje {state}.",
  privacy_channel_sms: "SMS",
  privacy_channel_whatsapp: "WhatsApp",
  privacy_channel_email: "I-imeyili",
  privacy_channel_telephone: "Izingcingo",
  privacy_channel_marketing: "Imiyalezo yokumaketha",
  privacy_on: "kuvuliwe",
  privacy_off: "kuvaliwe",
  privacy_request_pick: "Luhlobo luni lwesicelo ofuna ukulusenza?",
  privacy_request_access: "Finyelela imininingwane yami",
  privacy_request_correction: "Lungisa imininingwane yami",
  privacy_request_deletion: "Susa imininingwane yami",
  privacy_details_prompt: "Sicela uchaze ukuthi ufuna siku-{action}.",
  privacy_details_invalid: "Sicela uphendule ngencazelo emfushane (okungenani izinhlamvu ezi-3).",
  privacy_request_confirm: "Thumela lesi sicelo?\n\n*Uhlobo:* {type}\n*Imininingwane:* {details}",
  privacy_submit_btn: "Thumela isicelo",
  privacy_request_done:
    "✅ Isicelo sakho sithunyelwe.\nInkomba: {reference}\n\nIthimba lethu lizophendula zingakapheli izinsuku ezingama-30.",
  privacy_request_cancelled: "Isicelo sikhanseliwe.",
  privacy_action_access: "kwabelana",
  privacy_action_correction: "kulungiswa",
  privacy_action_deletion: "kususwa",
  privacy_request_type_access: "Ukufinyelela",
  privacy_request_type_correction: "Ukulungisa",
  privacy_request_type_deletion: "Ukususa",
  privacy_requests_disabled:
    "Izicelo zemininingwane azitholakalaki ku-WhatsApp okwamanje. Phendula ngo-AGENT ukuze sikusize.",
};

export function t(lang: Lang, key: keyof typeof en, vars: Record<string, string | number> = {}): string {
  const template = (lang === "zu" ? zu : en)[key] ?? en[key] ?? String(key);
  return template.replace(/\{(\w+)\}/g, (_match, name) => String(vars[name] ?? ""));
}

export type MenuId =
  | "cover"
  | "payments"
  | "claims"
  | "cows"
  | "savings"
  | "stokvel"
  | "privacy"
  | "language"
  | "agent";

// Branch names are proper nouns, so they are not translated.
export const MEMBER_BRANCHES: { id: string; title: string }[] = [
  { id: "ladysmith", title: "Ladysmith" },
  { id: "port_shepstone", title: "Port Shepstone" },
  { id: "nongoma", title: "Nongoma" },
  { id: "durban", title: "Durban" },
];

export function branchRows(): { id: string; title: string }[] {
  return MEMBER_BRANCHES.map((branch) => ({ id: `br_${branch.id}`, title: branch.title }));
}

export function branchLabel(branchId: string | null | undefined): string {
  return MEMBER_BRANCHES.find((branch) => branch.id === branchId)?.title ?? String(branchId ?? "");
}

export function classifyBranch(raw: string): string | null {
  const text = String(raw ?? "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (/port\s*shepstone|shepstone/.test(text)) return "port_shepstone";
  return MEMBER_BRANCHES.find((branch) => text.includes(branch.id.replace("_", " ")))?.id ?? null;
}

export function menuRows(lang: Lang): { id: MenuId; title: string }[] {
  return [
    { id: "cover", title: t(lang, "menu_cover") },
    { id: "payments", title: t(lang, "menu_payments") },
    { id: "claims", title: t(lang, "menu_claims") },
    { id: "cows", title: t(lang, "menu_cows") },
    { id: "savings", title: t(lang, "menu_savings") },
    { id: "stokvel", title: t(lang, "menu_stokvel") },
    { id: "privacy", title: t(lang, "menu_privacy") },
    { id: "language", title: t(lang, "menu_language") },
    { id: "agent", title: t(lang, "menu_agent") },
  ];
}

export type Relationship = "spouse" | "child" | "parent" | "sibling" | "extended";

export const RELATIONSHIPS: Relationship[] = ["spouse", "child", "parent", "sibling", "extended"];

export function relationshipRows(lang: Lang): { id: string; value: Relationship; title: string }[] {
  return RELATIONSHIPS.map((value) => ({
    id: `rel_${value}`,
    value,
    title: t(lang, `rel_${value}` as keyof typeof en),
  }));
}

export function relationshipLabel(lang: Lang, value: string | null | undefined): string {
  switch (value) {
    case "spouse":
      return t(lang, "rel_spouse");
    case "child":
      return t(lang, "rel_child");
    case "parent":
      return t(lang, "rel_parent");
    case "sibling":
      return t(lang, "rel_sibling");
    case "extended":
      return t(lang, "rel_extended");
    default:
      return value ?? "";
  }
}

export function claimStatusLabel(lang: Lang, status: string | null | undefined): string {
  switch (status) {
    case "submitted":
      return t(lang, "claim_status_submitted");
    case "under_review":
      return t(lang, "claim_status_under_review");
    case "approved":
      return t(lang, "claim_status_approved");
    case "rejected":
      return t(lang, "claim_status_rejected");
    case "paid_out":
      return t(lang, "claim_status_paid_out");
    default:
      return status ?? "";
  }
}

export function payoutLabel(lang: Lang, preference: string | null | undefined): string {
  return preference === "monetary" ? t(lang, "claim_payout_cash") : t(lang, "claim_payout_service");
}

export function statusLabel(lang: Lang, status: string | null | undefined): string {
  switch (status) {
    case "active":
      return t(lang, "status_active");
    case "pending":
      return t(lang, "status_pending");
    case "approved":
      return t(lang, "status_approved");
    case "rejected":
      return t(lang, "status_rejected");
    case "collected":
      return t(lang, "status_collected");
    case "completed":
      return t(lang, "status_completed");
    case "suspended":
      return t(lang, "status_suspended");
    case "closed":
      return t(lang, "status_closed");
    case "lapsed":
      return t(lang, "status_lapsed");
    case "cancelled":
      return t(lang, "status_cancelled");
    default:
      return status ?? "";
  }
}

export function paymentTypeLabel(lang: Lang, type: string | null | undefined): string {
  switch (type) {
    case "monthly":
      return t(lang, "payment_type_monthly");
    case "cow_savings":
      return t(lang, "payment_type_cow_savings");
    case "admin_fee":
      return t(lang, "payment_type_admin_fee");
    case "addon":
      return t(lang, "payment_type_addon");
    default:
      return type ?? "";
  }
}

export function proofLabel(lang: Lang, status: string | null | undefined): string {
  switch (status) {
    case "pending_review":
      return t(lang, "proof_pending_review");
    case "verified":
      return t(lang, "proof_verified");
    case "rejected":
      return t(lang, "proof_rejected");
    default:
      return t(lang, "proof_not_submitted");
  }
}
