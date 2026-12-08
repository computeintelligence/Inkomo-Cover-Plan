import jsPDF from "jspdf";

const PRIMARY = [34, 85, 50];
const LIGHT_GREEN = [245, 248, 245];
const HEADER_TEXT = [255, 255, 255];
const BODY_TEXT = [30, 30, 30];
const MUTED = [120, 120, 120];
const BORDER = [220, 220, 220];

const STATUS_LABELS = {
  paid: "Paid",
  pending: "Pending",
  overdue: "Overdue",
  failed: "Failed",
  not_submitted: "Not Submitted",
  pending_review: "Pending Review",
  verified: "Verified",
  rejected: "Rejected",
};

function fmtMoney(v) {
  return "R" + Number(v || 0).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Generate a printable/downloadable PDF receipt for a single payment record.
 * @param {object} payment  - The Payment entity record
 * @param {object} profile  - The MemberProfile record
 * @param {boolean} autoPrint - If true, opens the browser print dialog after download
 */
export function downloadPaymentReceipt(payment, profile, autoPrint = false) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.width;
  const H = doc.internal.pageSize.height;
  const MARGIN = 18;
  let y = 0;

  // Header bar
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 0, W, 28, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("Inkomo Cover Plan", MARGIN, 13);
  doc.setFontSize(11);
  doc.text("Payment Receipt", MARGIN, 21);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(`Receipt #${(payment.id || "").slice(-8).toUpperCase()}`, W - MARGIN, 13, { align: "right" });
  doc.text(`${new Date().toLocaleString("en-ZA")}`, W - MARGIN, 21, { align: "right" });

  y = 40;
  doc.setTextColor(...BODY_TEXT);

  // Member info box
  doc.setFillColor(...LIGHT_GREEN);
  doc.roundedRect(MARGIN, y, W - MARGIN * 2, 24, 2, 2, "F");
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("MEMBER DETAILS", MARGIN + 4, y + 7);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Name: ${profile?.full_name || "—"}`, MARGIN + 4, y + 13);
  doc.text(`Account No: ${profile?.account_number || "—"}`, MARGIN + 4, y + 19);
  doc.text(`Phone: ${profile?.phone || "—"}`, W / 2 + 4, y + 13);
  doc.text(`Branch: ${(profile?.branch || "—").replace(/_/g, " ")}`, W / 2 + 4, y + 19);

  y += 32;

  // Payment details
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("PAYMENT DETAILS", MARGIN, y);
  y += 3;
  doc.setDrawColor(...PRIMARY);
  doc.setLineWidth(0.5);
  doc.line(MARGIN, y, W - MARGIN, y);
  y += 6;

  const rows = [
    ["Payment Month", payment.month || "—"],
    ["Payment Date", payment.payment_date || new Date().toISOString().slice(0, 10)],
    ["Amount", fmtMoney(payment.amount)],
    ["Payment Type", (payment.type || "monthly").replace(/_/g, " ")],
    ["Reference", payment.reference || "—"],
    ["Payment Status", STATUS_LABELS[payment.status] || payment.status || "—"],
    ["Plan POP (FNB)", STATUS_LABELS[payment.proof_status] || "not_submitted"],
    ["Cow POP (Capitec)", STATUS_LABELS[payment.cow_proof_status] || "not_submitted"],
  ];

  rows.forEach(([label, value], i) => {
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
    doc.text(String(value), MARGIN + 60, y);
    y += 7;
  });

  // Total amount box
  y += 6;
  doc.setFillColor(...PRIMARY);
  doc.roundedRect(MARGIN, y, W - MARGIN * 2, 14, 2, 2, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL PAID", MARGIN + 4, y + 9);
  doc.setFontSize(14);
  doc.text(fmtMoney(payment.amount), W - MARGIN - 4, y + 9, { align: "right" });

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.setFont("helvetica", "normal");
  doc.text("This receipt is system-generated and serves as confirmation of payment submission.", MARGIN, H - 18);
  doc.text("Verification of proof-of-payment is subject to admin approval.", MARGIN, H - 14);
  doc.text("Inkomo Cover Plan · Tulnat Livestock", MARGIN, H - 8);
  doc.text("Confidential", W - MARGIN, H - 8, { align: "right" });

  const filename = `receipt-${(payment.month || "payment").replace(/\s/g, "-")}-${(profile?.full_name || "").replace(/\s/g, "-")}`;

  if (autoPrint) {
    doc.autoPrint();
    window.open(doc.output("bloburl"), "_blank");
  } else {
    doc.save(`${filename}.pdf`);
  }
}