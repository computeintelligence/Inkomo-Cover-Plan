import jsPDF from "jspdf";
import { PLANS, getMemberPlans, getTotalMonthlyPremium } from "@/lib/plans";

const PRIMARY = [34, 85, 50];
const LIGHT_GREEN = [245, 248, 245];
const HEADER_TEXT = [255, 255, 255];
const BODY_TEXT = [30, 30, 30];
const MUTED = [120, 120, 120];

const fmtMoney = (v) => "R" + Number(v || 0).toLocaleString("en-ZA", { minimumFractionDigits: 2 });
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-ZA") : "—");

/**
 * Generate a downloadable Policy Schedule PDF for a member.
 */
export function downloadPolicySchedule(profile, familyMembers = []) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.width;
  const H = doc.internal.pageSize.height;
  const MARGIN = 18;
  let y = 0;

  // Header bar
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 0, W, 32, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("Inkomo Cover Plan", MARGIN, 14);
  doc.setFontSize(11);
  doc.text("Policy Schedule", MARGIN, 23);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(`Policy #: ${profile.account_number || profile.id?.slice(-8).toUpperCase()}`, W - MARGIN, 14, { align: "right" });
  doc.text(`Issued: ${new Date().toLocaleDateString("en-ZA")}`, W - MARGIN, 23, { align: "right" });

  y = 44;
  doc.setTextColor(...BODY_TEXT);

  // === MEMBER DETAILS ===
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("MEMBER DETAILS", MARGIN, y);
  y += 3;
  doc.setDrawColor(...PRIMARY);
  doc.setLineWidth(0.5);
  doc.line(MARGIN, y, W - MARGIN, y);
  y += 6;

  const memberRows = [
    ["Full Name", profile.full_name || "—"],
    ["ID Number", profile.id_number || "—"],
    ["Phone", profile.phone || "—"],
    ["Address", profile.address || "—"],
    ["Account Number", profile.account_number || "—"],
    ["Branch", (profile.branch || "—").replace(/_/g, " ")],
    ["Join Date", profile.join_date ? fmtDate(profile.join_date) : "—"],
    ["Membership Status", (profile.status || "—").toUpperCase()],
  ];

  memberRows.forEach(([label, value], i) => {
    if (i % 2 === 0) {
      doc.setFillColor(...LIGHT_GREEN);
      doc.rect(MARGIN, y - 4, W - MARGIN * 2, 7, "F");
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(label, MARGIN + 4, y);
    doc.setTextColor(...BODY_TEXT);
    doc.setFont("helvetica", "bold");
    doc.text(String(value), MARGIN + 55, y);
    y += 7;
  });

  y += 6;

  // === PLAN DETAILS ===
  y = checkPageBreak(doc, y, 30, H);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("COVERAGE DETAILS", MARGIN, y);
  y += 3;
  doc.line(MARGIN, y, W - MARGIN, y);
  y += 6;

  const plans = getMemberPlans(profile);
  plans.forEach((plan) => {
    y = checkPageBreak(doc, y, 20, H);
    doc.setFillColor(...LIGHT_GREEN);
    doc.roundedRect(MARGIN, y - 4, W - MARGIN * 2, 16, 2, 2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...BODY_TEXT);
    doc.text(plan.name, MARGIN + 4, y + 1);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`Benefit: ${plan.benefit}`, MARGIN + 4, y + 6);
    doc.text(`Members Covered: Up to ${plan.members}`, MARGIN + 4, y + 11);
    doc.text(`Age Range: ${plan.ageRange} yrs`, W / 2, y + 6);
    doc.text(`Monthly Premium: ${fmtMoney(plan.price)}`, W / 2, y + 11);
    y += 20;
  });

  // Add-ons
  const addons = [];
  if (profile.grocery_addon) addons.push(["Grocery Add-on", "R5,000 grocery payout", fmtMoney(45)]);
  if (profile.goat_addon) addons.push(["Goat Benefit Add-on", "R3,000 goat benefit", fmtMoney(35)]);
  if (profile.cow_savings) addons.push(["Cow Savings Plan", `Savings towards cow purchase`, fmtMoney(profile.cow_savings_amount || 0)]);

  if (addons.length > 0) {
    y = checkPageBreak(doc, y, 10 + addons.length * 7, H);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("Add-ons & Benefits:", MARGIN, y);
    y += 5;
    addons.forEach(([name, desc, price], i) => {
      y = checkPageBreak(doc, y, 7, H);
      if (i % 2 === 0) {
        doc.setFillColor(...LIGHT_GREEN);
        doc.rect(MARGIN, y - 4, W - MARGIN * 2, 7, "F");
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...MUTED);
      doc.text(name, MARGIN + 4, y);
      doc.setTextColor(...BODY_TEXT);
      doc.text(desc, MARGIN + 60, y);
      doc.setFont("helvetica", "bold");
      doc.text(price, W - MARGIN - 4, y, { align: "right" });
      y += 7;
    });
  }

  // Total premium
  y += 4;
  y = checkPageBreak(doc, y, 14, H);
  const totalMonthly = getTotalMonthlyPremium(profile);
  doc.setFillColor(...PRIMARY);
  doc.roundedRect(MARGIN, y, W - MARGIN * 2, 14, 2, 2, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL MONTHLY PREMIUM", MARGIN + 4, y + 9);
  doc.setFontSize(14);
  doc.text(fmtMoney(totalMonthly), W - MARGIN - 4, y + 9, { align: "right" });

  y += 22;

  // === BENEFICIARIES ===
  if (familyMembers.length > 0) {
    y = checkPageBreak(doc, y, 20 + familyMembers.length * 7, H);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BODY_TEXT);
    doc.text("COVERED BENEFICIARIES", MARGIN, y);
    y += 3;
    doc.line(MARGIN, y, W - MARGIN, y);
    y += 6;

    familyMembers.forEach((fm, i) => {
      y = checkPageBreak(doc, y, 7, H);
      if (i % 2 === 0) {
        doc.setFillColor(...LIGHT_GREEN);
        doc.rect(MARGIN, y - 4, W - MARGIN * 2, 7, "F");
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...BODY_TEXT);
      doc.text(fm.full_name || "—", MARGIN + 4, y);
      doc.setTextColor(...MUTED);
      doc.text((fm.relationship || "—").replace(/_/g, " "), MARGIN + 70, y);
      if (fm.id_number) doc.text(`ID: ${fm.id_number}`, W / 2 + 10, y);
      y += 7;
    });
  }

  y += 8;

  // === WAITING PERIOD ===
  y = checkPageBreak(doc, y, 16, H);
  if (profile.waiting_period_end) {
    const inWaiting = new Date(profile.waiting_period_end) > new Date();
    doc.setFillColor(inWaiting ? 255 : 240, inWaiting ? 249 : 248, inWaiting ? 230 : 244);
    doc.roundedRect(MARGIN, y, W - MARGIN * 2, 14, 2, 2, "F");
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...BODY_TEXT);
    doc.text("WAITING PERIOD", MARGIN + 4, y + 5);
    doc.setFont("helvetica", "normal");
    doc.text(
      inWaiting
        ? `6-month waiting period active until ${fmtDate(profile.waiting_period_end)}`
        : `Waiting period completed on ${fmtDate(profile.waiting_period_end)}`,
      MARGIN + 4, y + 10
    );
    y += 18;
  }

  // === BANKING DETAILS ===
  y = checkPageBreak(doc, y, 24, H);
  doc.setFillColor(...LIGHT_GREEN);
  doc.roundedRect(MARGIN, y, W - MARGIN * 2, 20, 2, 2, "F");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BODY_TEXT);
  doc.text("PREMIUM PAYMENT DETAILS", MARGIN + 4, y + 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("Bank: FNB | Account: 63139202864 | Cheque Account", MARGIN + 4, y + 12);
  doc.text("Account Name: Tulnat Livestock", MARGIN + 4, y + 17);
  doc.text("Reference: Your full name or ID number", W / 2, y + 12);
  if (profile.cow_savings) {
    doc.text("Cow Savings: Capitec (contact branch for details)", W / 2, y + 17);
  }

  // === DECLARATIONS ===
  y += 28;
  y = checkPageBreak(doc, y, 30, H);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BODY_TEXT);
  doc.text("DECLARATIONS & TERMS", MARGIN, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...MUTED);
  const terms = [
    "1. This policy schedule confirms membership of the Inkomo Cover Plan underwritten by Tulnat Livestock.",
    "2. A 6-month waiting period applies from the join date before claims become payable.",
    "3. Premiums must be paid monthly via EFT/deposit to the FNB account above.",
    "4. Proof of payment must be submitted through the member portal for verification.",
    "5. Claims are subject to the policy terms, conditions and exclusions as per the policy document.",
    "6. This schedule is system-generated and forms part of the member's policy record.",
  ];
  terms.forEach((t) => {
    y = checkPageBreak(doc, y, 5, H);
    doc.text(t, MARGIN, y);
    y += 5;
  });

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("Inkomo Cover Plan · Tulnat Livestock", MARGIN, H - 10);
  doc.text(`Policy #${profile.account_number || profile.id?.slice(-8).toUpperCase()}`, W - MARGIN, H - 10, { align: "right" });

  doc.save(`policy-schedule-${(profile.full_name || "member").replace(/\s+/g, "-")}.pdf`);
}

function checkPageBreak(doc, y, needed, H) {
  if (y + needed > H - 20) {
    doc.addPage();
    return 20;
  }
  return y;
}