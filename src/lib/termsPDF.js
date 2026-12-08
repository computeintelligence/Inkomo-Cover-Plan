import jsPDF from "jspdf";
import { TERMS_SECTIONS, TERMS_META } from "@/components/terms/termsSections";
import { PLANS } from "@/lib/plans";

const PRIMARY = [34, 85, 50];
const LIGHT_GREEN = [245, 248, 245];
const HEADER_TEXT = [255, 255, 255];
const BODY_TEXT = [30, 30, 30];
const MUTED = [120, 120, 120];
const MARGIN = 18;

const fmtMoney = (v) => "R" + Number(v || 0).toLocaleString("en-ZA", { minimumFractionDigits: 2 });

/**
 * Generate a downloadable PDF of the full Terms & Conditions.
 */
export function downloadTermsPDF() {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.width;
  const H = doc.internal.pageSize.height;
  const maxW = W - MARGIN * 2;
  let y = 0;

  const header = () => {
    doc.setFillColor(...PRIMARY);
    doc.rect(0, 0, W, 30, "F");
    doc.setTextColor(...HEADER_TEXT);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(TERMS_META.product, MARGIN, 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Terms and Conditions", MARGIN, 22);
    doc.setFontSize(8);
    doc.text(TERMS_META.provider, W - MARGIN, 14, { align: "right" });
    doc.text(`Version ${TERMS_META.version} · Effective ${TERMS_META.effective}`, W - MARGIN, 22, { align: "right" });
    doc.setTextColor(...BODY_TEXT);
    y = 42;
  };

  const newPage = () => {
    doc.addPage();
    header();
  };

  const space = (h) => {
    if (y + h > H - 22) newPage();
  };

  const paragraph = (text, { size = 9.5, bold = false, italic = false, color = BODY_TEXT, indent = 0 } = {}) => {
    const lh = size * 0.5;
    doc.setFont("helvetica", bold ? "bold" : italic ? "italic" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, maxW - indent);
    space(lines.length * lh + 2.5);
    doc.text(lines, MARGIN + indent, y);
    y += lines.length * lh + 2.5;
  };

  const bullet = (text) => {
    const size = 9.5;
    const lh = size * 0.5;
    const indent = 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(...BODY_TEXT);
    const lines = doc.splitTextToSize(text, maxW - indent);
    space(lines.length * lh + 2);
    doc.setTextColor(...PRIMARY);
    doc.circle(MARGIN + 1.2, y - 1.1, 0.7, "F");
    doc.setTextColor(...BODY_TEXT);
    doc.text(lines, MARGIN + indent, y);
    y += lines.length * lh + 2;
  };

  const sectionTitle = (title) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    const h = 8;
    space(h + 6);
    doc.setFillColor(...LIGHT_GREEN);
    doc.rect(MARGIN - 3, y - 5.5, maxW + 6, h, "F");
    doc.setTextColor(...PRIMARY);
    doc.text(title, MARGIN, y);
    y += h + 2;
  };

  const packagesTable = () => {
    const cols = ["Package", "Premium / month", "Benefit"];
    const widths = [58, 30, maxW - 88];
    const rows = Object.values(PLANS).map((p) => [p.name, fmtMoney(p.price), p.benefit]);
    const rowH = 7.5;

    const drawHeader = () => {
      doc.setFillColor(...PRIMARY);
      doc.rect(MARGIN, y - 5, maxW, 7.5, "F");
      doc.setTextColor(...HEADER_TEXT);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      let x = MARGIN;
      cols.forEach((c, i) => {
        doc.text(c, x + 2, y);
        x += widths[i];
      });
      y += 6;
    };

    space(rowH * 3);
    drawHeader();

    rows.forEach((row, idx) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const benefitLines = doc.splitTextToSize(String(row[2]), widths[2] - 4);
      const h = Math.max(rowH, benefitLines.length * 4 + 2);
      if (y + h > H - 22) {
        newPage();
        drawHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(...LIGHT_GREEN);
        doc.rect(MARGIN, y - 4.5, maxW, h, "F");
      }
      doc.setTextColor(...BODY_TEXT);
      doc.text(String(row[0]), MARGIN + 2, y);
      doc.text(String(row[1]), MARGIN + widths[0] + 2, y);
      doc.text(benefitLines, MARGIN + widths[0] + widths[1] + 2, y);
      y += h;
    });
    y += 3;
  };

  header();

  paragraph(
    `These Terms and Conditions govern your ${TERMS_META.product} membership provided by ${TERMS_META.provider}, including the cover provided, the premiums and fees payable, and the administration of claims and benefits.`,
    { color: MUTED, size: 9 }
  );
  y += 2;

  TERMS_SECTIONS.forEach((section) => {
    sectionTitle(section.title.toUpperCase());
    section.blocks.forEach((block) => {
      if (block.type === "ul") {
        block.items.forEach((item) => bullet(item));
      } else if (block.type === "note") {
        y += 1;
        const size = 9;
        const lh = size * 0.5;
        doc.setFont("helvetica", "italic");
        doc.setFontSize(size);
        const lines = doc.splitTextToSize(block.text, maxW - 6);
        space(lines.length * lh + 4);
        doc.setFillColor(...PRIMARY);
        doc.rect(MARGIN, y - 4, 0.8, lines.length * lh + 1, "F");
        doc.setTextColor(...MUTED);
        doc.text(lines, MARGIN + 4, y);
        doc.setTextColor(...BODY_TEXT);
        y += lines.length * lh + 5;
      } else {
        paragraph(block.text);
      }
    });
    if (section.tables) packagesTable();
    y += 3;
  });

  paragraph(
    `By continuing your membership and paying premiums you accept these Terms and Conditions, Version ${TERMS_META.version}, effective ${TERMS_META.effective}.`,
    { italic: true, size: 9, color: MUTED }
  );

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(`${TERMS_META.provider} · Terms and Conditions v${TERMS_META.version}`, MARGIN, H - 10);
    doc.text(`Page ${i} of ${pages}`, W - MARGIN, H - 10, { align: "right" });
  }

  doc.save("Inkomo-Cover-Plan-Terms-and-Conditions.pdf");
}