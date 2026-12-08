import jsPDF from "jspdf";
import { getMemberPlans, getTotalMonthlyPremium } from "@/lib/plans";

const PRIMARY = [34, 85, 50];
const LIGHT = [245, 248, 245];

// Cover (benefit) value per plan, in Rand
const PLAN_COVER = {
  plan_1: 60000, // 4 cows x R15,000
  plan_2: 15000, // 1 cow
  plan_3: 15000, // 1 cow
  plan_4: 5000, // grocery
  plan_5: 3000, // goat
  pack_pensioner: 23000, // cow R15,000 + grocery R5,000 + goat R3,000
  pack_family: 150000, // 10 cows x R15,000
};

function coverAmount(m) {
  const base = getMemberPlans(m).reduce((s, p) => s + (PLAN_COVER[p.id] || 0), 0);
  const grocery = Number(m.grocery_addon_qty) || (m.grocery_addon ? 1 : 0);
  const goat = Number(m.goat_addon_qty) || (m.goat_addon ? 1 : 0);
  return base + grocery * 5000 + goat * 3000;
}

function splitName(full = "") {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { surname: "", names: "" };
  if (parts.length === 1) return { surname: parts[0], names: "" };
  return { surname: parts[parts.length - 1], names: parts.slice(0, -1).join(" ") };
}

const money = (v) => `R${Number(v || 0).toLocaleString("en-ZA")}`;
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-ZA") : "—");

const COLS = [
  ["No", 7], ["ID Number", 25], ["Surname", 20], ["Names", 22], ["Policy No.", 20],
  ["Plan", 24], ["Retail Premium", 13], ["Cover Amount", 15], ["Join Date", 15],
  ["Phone", 18], ["Email", 24], ["Address", 24], ["Replace-ment", 10],
  ["Previous Insurer", 14], ["Previous Policy Dates", 17], ["Same Lives", 9],
];

export function exportRegulatoryRegisterPDF(members, filename = "Inkomo_Member_Data_Register") {
  const doc = new jsPDF({ orientation: "landscape", format: "a4" });
  const W = doc.internal.pageSize.width;
  const H = doc.internal.pageSize.height;
  const M = 10;
  const FONT = 6;
  const LH = 2.6;

  const header = (first) => {
    doc.setFillColor(...PRIMARY);
    doc.rect(0, 0, W, 16, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Inkomo Cover Plan — Member Data Register", M, 10);
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.text(`Generated ${new Date().toLocaleDateString("en-ZA")}  ·  ${members.length} members`, W - M, 10, { align: "right" });
    return first ? 20 : 20;
  };

  let y = header(true);

  const tableHeader = () => {
    doc.setFillColor(...PRIMARY);
    doc.rect(M, y, W - M * 2, 8, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(FONT);
    let x = M;
    COLS.forEach(([label, w]) => {
      doc.text(doc.splitTextToSize(label, w - 2), x + 1, y + 3.2);
      x += w;
    });
    y += 8;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 30, 30);
  };

  tableHeader();

  members.forEach((m, i) => {
    const { surname, names } = splitName(m.full_name);
    const plans = getMemberPlans(m);
    const replaced = m.replacement_indicator === "Yes";
    const cells = [
      String(i + 1),
      m.id_number || "—",
      surname || "—",
      names || "—",
      m.account_number || "—",
      plans.length ? plans.map((p) => p.name.split("–")[0].trim()).join(", ") : "No Plan",
      money(getTotalMonthlyPremium(m)),
      money(coverAmount(m)),
      fmtDate(m.join_date),
      m.phone || "—",
      m.user_email || "—",
      m.address || "—",
      replaced ? "Yes" : "No",
      replaced ? (m.previous_insurer || "—") : "N/A",
      replaced ? `${fmtDate(m.previous_policy_start)} – ${fmtDate(m.previous_policy_end)}` : "N/A",
      m.same_lives_covered === "No" ? "No" : "Yes",
    ];

    doc.setFontSize(FONT);
    const wrapped = cells.map((c, ci) => doc.splitTextToSize(String(c), COLS[ci][1] - 2));
    const lines = Math.max(...wrapped.map((w) => w.length));
    const rowH = lines * LH + 2;

    if (y + rowH > H - 12) {
      doc.addPage();
      y = header(false);
      tableHeader();
    }
    if (i % 2 === 0) {
      doc.setFillColor(...LIGHT);
      doc.rect(M, y, W - M * 2, rowH, "F");
    }
    doc.setDrawColor(220, 220, 220);
    doc.line(M, y + rowH, W - M, y + rowH);
    let x = M;
    wrapped.forEach((w, ci) => {
      doc.text(w, x + 1, y + 3);
      x += COLS[ci][1];
    });
    y += rowH;
  });

  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text(`Inkomo Cover Plan — Page ${p} of ${pages}`, M, H - 5);
    doc.text("Confidential", W - M, H - 5, { align: "right" });
  }

  doc.save(`${filename}_${new Date().toISOString().slice(0, 10)}.pdf`);
}