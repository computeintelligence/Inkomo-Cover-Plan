import jsPDF from "jspdf";

const PRIMARY = [34, 85, 50];
const LIGHT_GREEN = [245, 248, 245];
const HEADER_TEXT = [255, 255, 255];
const BODY_TEXT = [30, 30, 30];
const MUTED = [120, 120, 120];
const BORDER = [220, 220, 220];

function drawPageHeader(doc, title, subtitle) {
  const W = doc.internal.pageSize.width;
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 0, W, 20, "F");
  doc.setTextColor(...HEADER_TEXT);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text(title, 14, 13);
  if (subtitle) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(subtitle, 14, 18);
  }
  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toLocaleDateString("en-ZA")}`, W - 14, 13, { align: "right" });
  doc.setTextColor(...BODY_TEXT);
}

function drawFooter(doc) {
  const pageCount = doc.internal.getNumberOfPages();
  const H = doc.internal.pageSize.height;
  const W = doc.internal.pageSize.width;
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`Inkomo Cover Plan  —  Page ${i} of ${pageCount}`, 14, H - 6);
    doc.text("Confidential", W - 14, H - 6, { align: "right" });
  }
}

/**
 * Export a simple table to PDF.
 * @param {object} opts
 * @param {string} opts.title
 * @param {string} [opts.subtitle]
 * @param {string} opts.filename  (without .pdf)
 * @param {string[]} opts.columns
 * @param {(string|number)[][]} opts.rows
 * @param {"portrait"|"landscape"} [opts.orientation]
 */
export function exportTablePDF({ title, subtitle, filename, columns, rows, orientation = "landscape" }) {
  const doc = new jsPDF({ orientation });
  const W = doc.internal.pageSize.width;
  const H = doc.internal.pageSize.height;
  const MARGIN = 14;
  const startY = 26;
  const colCount = columns.length;
  const colWidth = (W - MARGIN * 2) / colCount;
  const rowHeight = 8;
  const headerHeight = 9;

  drawPageHeader(doc, title, subtitle);

  let y = startY;

  const drawTableHeader = () => {
    doc.setFillColor(...PRIMARY);
    doc.rect(MARGIN, y, W - MARGIN * 2, headerHeight, "F");
    doc.setTextColor(...HEADER_TEXT);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    columns.forEach((col, i) => {
      doc.text(String(col), MARGIN + i * colWidth + 3, y + 6);
    });
    y += headerHeight;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BODY_TEXT);
  };

  drawTableHeader();

  rows.forEach((row, ri) => {
    if (y + rowHeight > H - 14) {
      doc.addPage();
      drawPageHeader(doc, title, subtitle);
      y = startY;
      drawTableHeader();
    }
    if (ri % 2 === 0) {
      doc.setFillColor(...LIGHT_GREEN);
      doc.rect(MARGIN, y, W - MARGIN * 2, rowHeight, "F");
    }
    doc.setDrawColor(...BORDER);
    doc.line(MARGIN, y + rowHeight, W - MARGIN, y + rowHeight);
    doc.setFontSize(8);
    row.forEach((cell, i) => {
      const text = String(cell ?? "—");
      doc.text(text, MARGIN + i * colWidth + 3, y + 5.5);
    });
    y += rowHeight;
  });

  drawFooter(doc);
  doc.save(`${filename}.pdf`);
}