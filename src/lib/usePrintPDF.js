import jsPDF from "jspdf";

/**
 * Generate and download a PDF from tabular data using jsPDF's built-in APIs.
 * @param {object} opts
 * @param {string} opts.title - Document title
 * @param {string} opts.filename - File name without .pdf
 * @param {string[]} opts.columns - Column header labels
 * @param {(string|number)[][]} opts.rows - Array of row arrays matching column order
 * @param {string} [opts.subtitle] - Optional subtitle line under title
 */
export function downloadTablePDF({ title, filename, columns, rows, subtitle }) {
  const doc = new jsPDF({ orientation: "landscape" });
  const pageW = doc.internal.pageSize.width;
  const pageH = doc.internal.pageSize.height;
  const margin = 14;
  let y = 0;

  // Header bar
  doc.setFillColor(34, 85, 50);
  doc.rect(0, 0, pageW, 18, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text(title, margin, 12);

  if (subtitle) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(subtitle, margin, 16);
  }

  // Date stamp
  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toLocaleDateString("en-ZA")}`, pageW - margin, 12, { align: "right" });

  doc.setTextColor(0, 0, 0);

  // Table layout
  const startY = 24;
  const rowH = 7;
  const colCount = columns.length;
  const tableW = pageW - margin * 2;
  const colW = tableW / colCount;

  const drawHeader = (yPos) => {
    doc.setFillColor(34, 85, 50);
    doc.rect(margin, yPos, tableW, rowH, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    for (let c = 0; c < colCount; c++) {
      doc.text(String(columns[c]), margin + c * colW + 2, yPos + 5);
    }
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "normal");
    return yPos + rowH;
  };

  y = drawHeader(startY);

  for (let r = 0; r < rows.length; r++) {
    if (y + rowH > pageH - 14) {
      // Footer
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Inkomo Cover Plan — Page ${doc.internal.getNumberOfPages()}`, margin, pageH - 6);
      doc.addPage();
      y = drawHeader(startY);
    }

    if (r % 2 === 1) {
      doc.setFillColor(245, 248, 245);
      doc.rect(margin, y, tableW, rowH, "F");
    }

    doc.setFontSize(9);
    for (let c = 0; c < colCount; c++) {
      const val = String(rows[r][c] ?? "");
      doc.text(val.length > 28 ? val.slice(0, 27) + "…" : val, margin + c * colW + 2, y + 5);
    }

    y += rowH;
  }

  // Border
  doc.setDrawColor(200);
  doc.rect(margin, startY, tableW, y - startY);

  // Final footer
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text(`Inkomo Cover Plan — Page ${i} of ${pageCount}`, margin, pageH - 6);
  }

  doc.save(`${filename}.pdf`);
}