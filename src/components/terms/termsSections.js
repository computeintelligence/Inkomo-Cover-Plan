export const TERMS_META = {
  version: "1.0",
  effective: "23 October 2026",
  product: "Inkomo Cover Plan",
  provider: "Idlelo Livestock",
};

export const TERMS_SECTIONS = [
  {
    id: "agreement",
    title: "1. Introduction and Agreement",
    blocks: [
      { type: "p", text: "The Inkomo Cover Plan is a livestock-based funeral cover product administered by Idlelo Livestock (\"we\", \"us\", \"our\"). These Terms and Conditions govern your membership, the cover provided, the premiums and fees payable, and the administration of claims and benefits." },
      { type: "p", text: "By submitting an application, paying the once-off administration fee, or paying a premium, you confirm that you have read, understood and accepted these Terms and Conditions, together with the Privacy Policy and your application details." },
      { type: "ul", items: [
        "These Terms and Conditions, the Privacy Policy, your application form and your policy schedule together make up the agreement between you and us.",
        "Where a conflict exists between these documents, the policy schedule prevails for that specific membership.",
        "Cover is subject to acceptance of your application, receipt of the required documents and payment of the applicable premiums.",
      ] },
    ],
  },
  {
    id: "definitions",
    title: "2. Definitions",
    blocks: [
      { type: "ul", items: [
        "Member: the person who holds the membership and pays the premiums.",
        "Beneficiary: a person named on the membership who is covered under a plan, pack or add-on.",
        "Plan or Pack: a cover package selected on the membership, as set out in section 4.",
        "Add-on: an optional extra benefit purchased in addition to a plan or pack.",
        "Premium: the monthly amount payable for the cover selected.",
        "Cover Amount: the total value of the benefits payable on a valid claim.",
        "Waiting Period: the initial period of membership during which certain claims are not payable.",
        "Event: the death of a covered member or beneficiary that gives rise to a valid claim.",
        "Branch: the office where your membership is administered.",
      ] },
    ],
  },
  {
    id: "membership",
    title: "3. Membership and Eligibility",
    blocks: [
      { type: "ul", items: [
        "The main member must be 18 years or older and must provide a valid South African identity number, a reachable phone number and a physical address.",
        "Each member may hold one membership record. Additional family members and beneficiaries are added to that record.",
        "Membership is linked to the branch at which you enrol and is administered through the member portal.",
        "You must keep your contact details, banking details and beneficiary details up to date in the portal.",
        "Cover depends on the accuracy of the information provided. Incorrect or incomplete information may delay or invalidate a claim.",
      ] },
      { type: "note", text: "Your membership number (account number) must appear on every payment you make. Payments without a valid reference may not be allocated to your membership." },
    ],
  },
  {
    id: "packages",
    title: "4. Packages, Cover and Benefits",
    blocks: [
      { type: "p", text: "The cover available under the Inkomo Cover Plan is set out below. Premiums are charged per package unit per month, and each beneficiary is covered for the benefit attached to the package on which they are listed." },
      { type: "ul", items: [
        "Where a package is selected more than once on the same membership, each selection is charged and each unit provides its own benefit.",
        "Cover is provided as livestock, not as cash. Livestock benefits are settled by the delivery of cattle, goats or sheep arranged by us.",
        "A cow benefit is a cow to the value of R15,000. A goat benefit is a goat or sheep to the value of R3,000.",
        "Grocery benefits are settled as groceries to the value stated for the package.",
        "A beneficiary's applicable package may be adjusted according to the age rules of that package.",
      ] },
    ],
    tables: true,
  },
  {
    id: "premiums",
    title: "5. Premiums, Fees and Payment Terms",
    blocks: [
      { type: "ul", items: [
        "A once-off administration fee of R50 is payable on joining and is not refundable.",
        "Premiums are payable monthly in advance, on or before the first day of each month.",
        "Plan premiums are paid into the designated plan account and cow savings contributions are paid into the designated savings account. Both account details are shown in the member portal.",
        "Every payment must be made using your membership number as the payment reference.",
        "Proof of payment may be submitted through the member portal for verification. Payments are only recognised once they have been verified.",
        "Cover is not active for any month for which the premium has not been received. Benefits may be suspended while premiums are in arrears.",
        "Premium amounts may be adjusted on reasonable written notice to members.",
      ] },
    ],
  },
  {
    id: "waiting",
    title: "6. Waiting Period",
    blocks: [
      { type: "p", text: "A waiting period of 6 months applies from the date on which cover commences for each member and beneficiary. Claims arising during the waiting period are not payable." },
      { type: "ul", items: [
        "The waiting period runs from the first verified premium payment for that member or beneficiary.",
        "Where a membership lapses and is reinstated, a new waiting period may apply to the reinstated cover.",
        "Adding a new beneficiary during an active membership starts a new waiting period for that beneficiary only.",
      ] },
    ],
  },
  {
    id: "claims",
    title: "7. Claims",
    blocks: [
      { type: "p", text: "A claim must be submitted through the member portal or at your branch as soon as reasonably possible after the event, together with the supporting documents listed below." },
      { type: "ul", items: [
        "A completed claim submission with the full details of the deceased and the relationship to the member.",
        "A certified copy of the death certificate and a certified copy of the deceased's identity document.",
        "Any additional documents requested, such as proof of relationship or a police report where relevant.",
        "The branch or delivery point at which the livestock or grocery benefit should be handed over.",
      ] },
      { type: "p", text: "Cover is settled in livestock or groceries only. Benefits are handed over at your branch or delivery point, and no cash payout is made in place of the benefit." },
      { type: "note", text: "A claim may be declined where premiums are in arrears, where the event occurred within the waiting period, or where material information on the application or claim was incorrect or withheld." },
    ],
  },
  {
    id: "cancellation",
    title: "8. Cooling-off and Cancellation",
    blocks: [
      { type: "ul", items: [
        "You may cancel your membership at any time by written notice to your branch or through the member portal.",
        "Cancellation takes effect at the end of the month for which premiums have already been paid.",
        "Premiums already paid for cover already provided are not refundable, except where legislation requires otherwise.",
        "Cancelling the membership ends cover for you and all beneficiaries on that membership.",
        "The administration fee is not refundable on cancellation.",
      ] },
    ],
  },
  {
    id: "lapse",
    title: "9. Lapse, Reinstatement and Records",
    blocks: [
      { type: "ul", items: [
        "A membership lapses where premiums remain unpaid. Cover under a lapsed membership is suspended.",
        "Reinstatement is subject to our approval and may require payment of outstanding premiums and a new waiting period.",
        "Records of cancelled and lapsed memberships are retained for 5 years from the date of cancellation, as required by the applicable financial services record-keeping rules.",
        "You may request the reinstatement of a lapsed membership through your branch or the member portal.",
      ] },
    ],
  },
  {
    id: "savings",
    title: "10. Cow Savings and Livestock Delivery",
    blocks: [
      { type: "ul", items: [
        "The cow savings facility is an optional savings arrangement through which you save monthly towards the purchase of livestock.",
        "Your savings contributions are held in a separate savings account linked to your membership and are used only for livestock purchases or approved credit requests.",
        "You choose the monthly savings amount. Plan premiums and cow savings contributions are separate and are paid into separate accounts.",
        "Approved credit requests are settled from your savings balance, with any shortfall repaid in agreed monthly instalments.",
        "Livestock is allocated from the catalogue available at your branch and delivered at the branch. Availability depends on stock held at the time of allocation.",
      ] },
    ],
  },
  {
    id: "groups",
    title: "11. Group Schemes (Stokvel)",
    blocks: [
      { type: "ul", items: [
        "A group of members may save together towards a target livestock package through a registered group scheme.",
        "The main member of the group manages the member list and monthly contributions.",
        "Contributions are pooled towards the selected target package and the allocation is released once the target amount has been reached and confirmed.",
        "Group members are responsible for ensuring their own contributions are paid and correctly referenced.",
      ] },
    ],
  },
  {
    id: "popia",
    title: "12. Personal Information (POPIA)",
    blocks: [
      { type: "p", text: "We process your personal information in accordance with the Protection of Personal Information Act. Your information is used for membership administration, premium collection, claims processing, benefit delivery and legal compliance." },
      { type: "ul", items: [
        "Information is shared only with service providers required to deliver benefits, such as funeral service providers, veterinarians and delivery partners, and where legally required.",
        "You have the right to access, correct or request the deletion of your personal information, subject to legal record-keeping obligations.",
        "Consent may be withdrawn or communication preferences changed at any time through the Privacy Centre in the member portal.",
        "Full detail is set out in our Privacy Policy.",
      ] },
    ],
  },
  {
    id: "complaints",
    title: "13. Complaints and Dispute Resolution",
    blocks: [
      { type: "ul", items: [
        "Complaints may be lodged through the member portal or at any branch.",
        "Every complaint is recorded, acknowledged and investigated, and you will be given a written outcome.",
        "If you are not satisfied with the outcome, the matter may be escalated to our Compliance Officer.",
        "If the matter remains unresolved, you may refer an insurance-related complaint to the National Financial Ombud Scheme South Africa.",
      ] },
    ],
  },
  {
    id: "general",
    title: "14. General Provisions",
    blocks: [
      { type: "ul", items: [
        "We may amend these Terms and Conditions, the packages or the premiums on reasonable written notice. Continued payment of premiums after the effective date of a change constitutes acceptance.",
        "Cover is underwritten by our appointed underwriter, and benefits payable are limited to those stated in the applicable package.",
        "We are not liable for delays or failures caused by events beyond our reasonable control.",
        "If any provision of these Terms and Conditions is found to be unenforceable, the remaining provisions continue to apply.",
        "These Terms and Conditions are governed by the laws of the Republic of South Africa.",
      ] },
    ],
  },
  {
    id: "contact",
    title: "15. Contact",
    blocks: [
      { type: "p", text: "Membership, premium and claim enquiries may be made through the member portal, at your nearest branch, or with the branch where your membership is administered." },
      { type: "ul", items: [
        "Branches: Ladysmith (Head Office), Port Shepstone, Nongoma and Durban.",
        "Use the Messages section of the member portal or your branch details for correspondence.",
        "Privacy and compliance matters are handled by our Compliance Officer.",
      ] },
    ],
  },
];