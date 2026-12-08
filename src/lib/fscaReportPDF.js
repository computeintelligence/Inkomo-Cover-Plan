import jsPDF from "jspdf";

const PRIMARY = [34, 85, 50];
const LIGHT_GREEN = [245, 248, 245];
const HEADER_TEXT = [255, 255, 255];
const BODY_TEXT = [30, 30, 30];
const MUTED = [120, 120, 120];
const BORDER = [220, 220, 220];

const fmtMoney = (v) => "R" + Number(v || 0).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-ZA") : "—");

function addHeader(doc, title, subtitle) {
  const W = doc.internal.pageSize.width;
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 0, W, 28, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("Inkomo Cover Plan", 18, 13);
  doc.setFontSize(11);
  doc.text(title, 18, 21);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(subtitle || "", W - 18, 13, { align: "right" });
  doc.text(`Generated: ${new Date().toLocaleString("en-ZA")}`, W - 18, 21, { align: "right" });
}

function addFooter(doc) {
  const W = doc.internal.pageSize.width;
  const H = doc.internal.pageSize.height;
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.setFont("helvetica", "normal");
  doc.text("Inkomo Cover Plan · Tulnat Livestock · FSCA Compliance Report", 18, H - 8);
  doc.text("Confidential", W - 18, H - 8, { align: "right" });
}

function checkPageBreak(doc, y, needed = 20) {
  const H = doc.internal.pageSize.height;
  if (y + needed > H - 20) {
    doc.addPage();
    return 30;
  }
  return y;
}

/**
 * Export the full member register as a PDF.
 */
export function downloadMemberRegister(members, payments) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.width;
  addHeader(doc, "Member Register", "FSCA Compliance");
  let y = 36;

  // Summary
  doc.setTextColor(...BODY_TEXT);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const totalPremium = members.reduce((sum, m) => {
    const plans = Array.isArray(m.plans) && m.plans.length ? m.plans : (m.plan && m.plan !== "none" ? [m.plan] : []);
    let p = plans.reduce((s, id) => s + (id === "plan_1" ? 240 : id === "plan_2" ? 140 : id === "plan_3" ? 65 : 0), 0);
    if (m.grocery_addon) p += 45;
    if (m.goat_addon) p += 35;
    return sum + p;
  }, 0);
  doc.text(`Total Members: ${members.length}`, 18, y);
  doc.text(`Active: ${members.filter((m) => m.status === "active").length}`, 80, y);
  doc.text(`Pending: ${members.filter((m) => m.status === "pending").length}`, 120, y);
  doc.text(`Lapsed/Cancelled: ${members.filter((m) => m.status === "lapsed" || m.status === "cancelled").length}`, 160, y);
  doc.text(`Total Monthly Premium: ${fmtMoney(totalPremium)}`, 220, y);
  y += 8;

  // Table header
  const cols = ["#", "Full Name", "ID Number", "Phone", "Branch", "Plan", "Status", "Join Date", "Monthly Prem."];
  const colWidths = [10, 50, 40, 30, 35, 35, 25, 30, 35];
  const startX = 18;

  doc.setFillColor(...PRIMARY);
  doc.rect(startX, y - 4, colWidths.reduce((a, b) => a + b, 0), 8, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  let x = startX;
  cols.forEach((c, i) => {
    doc.text(c, x + 2, y + 1);
    x += colWidths[i];
  });
  y += 8;

  // Rows
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...BODY_TEXT);
  members.forEach((m, idx) => {
    y = checkPageBreak(doc, y, 7);
    if (idx % 2 === 0) {
      doc.setFillColor(...LIGHT_GREEN);
      doc.rect(startX, y - 4, colWidths.reduce((a, b) => a + b, 0), 7, "F");
    }
    const plans = Array.isArray(m.plans) && m.plans.length ? m.plans : (m.plan && m.plan !== "none" ? [m.plan] : []);
    const planLabel = plans.map((p) => p.replace("plan_", "Plan ")).join(", ") || "None";
    let prem = plans.reduce((s, id) => s + (id === "plan_1" ? 240 : id === "plan_2" ? 140 : id === "plan_3" ? 65 : 0), 0);
    if (m.grocery_addon) prem += 45;
    if (m.goat_addon) prem += 35;
    const rowData = [
      String(idx + 1),
      m.full_name || "—",
      m.id_number || "—",
      m.phone || "—",
      (m.branch || "—").replace(/_/g, " "),
      planLabel,
      m.status || "—",
      m.join_date ? fmtDate(m.join_date) : "—",
      fmtMoney(prem),
    ];
    x = startX;
    rowData.forEach((val, i) => {
      doc.text(String(val).substring(0, 28), x + 2, y + 1);
      x += colWidths[i];
    });
    y += 7;
  });

  addFooter(doc);
  doc.save(`member-register-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Export the claims register as a PDF.
 */
export function downloadClaimsRegister(claims, members) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  addHeader(doc, "Claims Register", "FSCA Compliance");
  let y = 36;

  const getMemberName = (id) => members.find((m) => m.id === id)?.full_name || "Unknown";
  const totalClaims = claims.length;
  const paidOut = claims.filter((c) => c.status === "paid_out").length;
  const pending = claims.filter((c) => c.status === "submitted" || c.status === "under_review").length;
  const waitingFlagged = claims.filter((c) => c.waiting_period_flag).length;

  doc.setTextColor(...BODY_TEXT);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Total Claims: ${totalClaims}`, 18, y);
  doc.text(`Paid Out: ${paidOut}`, 80, y);
  doc.text(`Pending: ${pending}`, 130, y);
  doc.text(`Waiting Period Flagged: ${waitingFlagged}`, 180, y);
  y += 8;

  const cols = ["#", "Deceased", "Member", "Date of Death", "Relationship", "Status", "Benefit", "Settlement", "Waiting Flag", "Payout Date"];
  const colWidths = [10, 40, 45, 30, 30, 25, 25, 35, 25, 30];
  const startX = 18;

  doc.setFillColor(...PRIMARY);
  doc.rect(startX, y - 4, colWidths.reduce((a, b) => a + b, 0), 8, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  let x = startX;
  cols.forEach((c, i) => {
    doc.text(c, x + 2, y + 1);
    x += colWidths[i];
  });
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(...BODY_TEXT);
  claims.forEach((c, idx) => {
    y = checkPageBreak(doc, y, 7);
    if (idx % 2 === 0) {
      doc.setFillColor(...LIGHT_GREEN);
      doc.rect(startX, y - 4, colWidths.reduce((a, b) => a + b, 0), 7, "F");
    }
    const rowData = [
      String(idx + 1),
      (c.deceased_name || "—").substring(0, 24),
      getMemberName(c.member_profile_id).substring(0, 26),
      c.date_of_death ? fmtDate(c.date_of_death) : "—",
      (c.relationship_to_member || "—").substring(0, 18),
      c.status || "—",
      c.benefit_type || "—",
      c.benefit_type === "grocery" ? "Groceries" : c.benefit_type === "both" ? "Cow + groceries" : c.benefit_type === "cow" ? "Cow" : "—",
      c.waiting_period_flag ? "YES" : "No",
      c.payout_date ? fmtDate(c.payout_date) : "—",
    ];
    x = startX;
    rowData.forEach((val, i) => {
      doc.text(String(val), x + 2, y + 1);
      x += colWidths[i];
    });
    y += 7;
  });

  addFooter(doc);
  doc.save(`claims-register-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Export a remittance summary report as PDF.
 */
export function downloadRemittanceReport(remittances) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.width;
  addHeader(doc, "Premium Remittance Report", "FSCA §8.2 — 15-day rule");
  let y = 36;

  const totalCollected = remittances.reduce((s, r) => s + (r.total_collected || 0), 0);
  const totalRemitted = remittances.reduce((s, r) => s + (r.total_remitted || 0), 0);
  const overdue = remittances.filter((r) => r.status === "overdue" || (r.status === "pending" && r.deadline_date < new Date().toISOString().split("T")[0]));

  doc.setTextColor(...BODY_TEXT);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Total Collected: ${fmtMoney(totalCollected)}`, 18, y);
  doc.text(`Total Remitted: ${fmtMoney(totalRemitted)}`, 100, y);
  doc.text(`Overdue: ${overdue.length}`, 180, y);
  y += 10;

  const cols = ["Month", "Branch", "Collected", "Remitted", "Deadline", "Date Sent", "Status"];
  const colWidths = [25, 35, 30, 30, 28, 28, 25];
  const startX = 18;

  doc.setFillColor(...PRIMARY);
  doc.rect(startX, y - 4, colWidths.reduce((a, b) => a + b, 0), 8, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  let x = startX;
  cols.forEach((c, i) => {
    doc.text(c, x + 2, y + 1);
    x += colWidths[i];
  });
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(...BODY_TEXT);
  remittances.forEach((r, idx) => {
    y = checkPageBreak(doc, y, 7);
    if (idx % 2 === 0) {
      doc.setFillColor(...LIGHT_GREEN);
      doc.rect(startX, y - 4, colWidths.reduce((a, b) => a + b, 0), 7, "F");
    }
    const rowData = [
      r.month || "—",
      (r.branch || "—").replace(/_/g, " "),
      fmtMoney(r.total_collected),
      fmtMoney(r.total_remitted),
      r.deadline_date ? fmtDate(r.deadline_date) : "—",
      r.remittance_date ? fmtDate(r.remittance_date) : "—",
      r.status || "—",
    ];
    x = startX;
    rowData.forEach((val, i) => {
      doc.text(String(val), x + 2, y + 1);
      x += colWidths[i];
    });
    y += 7;
  });

  addFooter(doc);
  doc.save(`remittance-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}