/**
 * AuditLens — Orphan Page Export (PDF + XLSX)
 * Generates styled PDF reports and formatted Excel spreadsheets
 * from orphan analysis results.
 */
import PDFDocument from "pdfkit";
import ExcelJS from "exceljs";
import type { OrphanAnalysis, PageLinkData, OrphanSeverity } from "./orphanDetector";

/* ------------------------------------------------------------------ */
/*  Shared helpers                                                      */
/* ------------------------------------------------------------------ */
const SEVERITY_LABELS: Record<OrphanSeverity, string> = {
  orphan: "Orphan",
  weak: "Weak",
  healthy: "Healthy",
};

const SEVERITY_COLORS: Record<OrphanSeverity, string> = {
  orphan: "#FF6B6B",
  weak: "#FFB84D",
  healthy: "#00E5A0",
};

function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

/* ------------------------------------------------------------------ */
/*  PDF Export                                                          */
/* ------------------------------------------------------------------ */
export async function generateOrphanPDF(
  analysis: OrphanAnalysis,
  projectName?: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 50,
      info: {
        Title: `Orphan Page Report${projectName ? ` — ${projectName}` : ""}`,
        Author: "AuditLens",
        Subject: "Orphan Page Analysis",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const PAGE_W = doc.page.width;
    const MARGIN = 50;
    const CONTENT_W = PAGE_W - MARGIN * 2;

    /* ── Header ─────────────────────────────────────────────────── */
    doc
      .fontSize(22)
      .font("Helvetica-Bold")
      .fillColor("#1a1a2e")
      .text("Orphan Page Report", MARGIN, MARGIN);

    if (projectName) {
      doc.fontSize(12).font("Helvetica").fillColor("#6b7280").text(projectName);
    }

    doc
      .fontSize(9)
      .fillColor("#9ca3af")
      .text(
        `Scanned: ${formatDateShort(analysis.startedAt)} — ${analysis.totalPages} pages crawled`,
        { align: "left" }
      );

    doc.moveDown(1);

    /* ── Summary cards ──────────────────────────────────────────── */
    const cardY = doc.y;
    const cardW = (CONTENT_W - 15) / 4;
    const cardH = 55;

    const summaryCards = [
      { label: "Total Pages", value: analysis.totalPages, color: "#3b82f6" },
      { label: "Orphans", value: analysis.orphanCount, color: "#ef4444" },
      { label: "Weak", value: analysis.weakCount, color: "#f59e0b" },
      { label: "Healthy", value: analysis.healthyCount, color: "#10b981" },
    ];

    summaryCards.forEach((card, i) => {
      const x = MARGIN + i * (cardW + 5);
      // Card background
      doc.roundedRect(x, cardY, cardW, cardH, 6).fill("#f8fafc");
      // Label
      doc
        .fontSize(8)
        .font("Helvetica")
        .fillColor("#6b7280")
        .text(card.label.toUpperCase(), x + 10, cardY + 10, { width: cardW - 20 });
      // Value
      doc
        .fontSize(20)
        .font("Helvetica-Bold")
        .fillColor(card.color)
        .text(String(card.value), x + 10, cardY + 26, { width: cardW - 20 });
    });

    doc.y = cardY + cardH + 20;

    /* ── Results table ──────────────────────────────────────────── */
    const COL_URL_W = CONTENT_W * 0.52;
    const COL_STATUS_W = CONTENT_W * 0.14;
    const COL_INBOUND_W = CONTENT_W * 0.14;
    const COL_OUTBOUND_W = CONTENT_W * 0.12;
    const COL_LINKS_W = CONTENT_W * 0.08;
    const ROW_H = 22;

    // Sort: orphans first, then weak, then healthy
    const sortedPages = [...analysis.pages].sort((a, b) => {
      const order: Record<OrphanSeverity, number> = { orphan: 0, weak: 1, healthy: 2 };
      return order[a.severity] - order[b.severity];
    });

    // Table header
    const drawTableHeader = () => {
      const y = doc.y;
      doc.rect(MARGIN, y, CONTENT_W, ROW_H + 4).fill("#1e293b");
      doc.fontSize(7).font("Helvetica-Bold").fillColor("#ffffff");
      doc.text("URL", MARGIN + 8, y + 7, { width: COL_URL_W });
      doc.text("STATUS", MARGIN + COL_URL_W + 4, y + 7, { width: COL_STATUS_W, align: "center" });
      doc.text("INBOUND", MARGIN + COL_URL_W + COL_STATUS_W + 4, y + 7, { width: COL_INBOUND_W, align: "center" });
      doc.text("OUTBOUND", MARGIN + COL_URL_W + COL_STATUS_W + COL_INBOUND_W + 4, y + 7, { width: COL_OUTBOUND_W, align: "center" });
      doc.text("LINKS", MARGIN + COL_URL_W + COL_STATUS_W + COL_INBOUND_W + COL_OUTBOUND_W + 4, y + 7, { width: COL_LINKS_W, align: "center" });
      doc.y = y + ROW_H + 4;
    };

    drawTableHeader();

    // Table rows
    sortedPages.forEach((page, i) => {
      // Check for page break
      if (doc.y + ROW_H > doc.page.height - 60) {
        doc.addPage();
        drawTableHeader();
      }

      const y = doc.y;
      const bgColor = i % 2 === 0 ? "#ffffff" : "#f8fafc";
      doc.rect(MARGIN, y, CONTENT_W, ROW_H).fill(bgColor);

      // URL
      doc
        .fontSize(7)
        .font("Helvetica")
        .fillColor("#374151")
        .text(page.url, MARGIN + 8, y + 7, {
          width: COL_URL_W - 12,
          ellipsis: true,
          lineBreak: false,
        });

      // Status badge
      const statusColor = SEVERITY_COLORS[page.severity];
      doc
        .fontSize(7)
        .font("Helvetica-Bold")
        .fillColor(statusColor)
        .text(SEVERITY_LABELS[page.severity], MARGIN + COL_URL_W + 4, y + 7, {
          width: COL_STATUS_W,
          align: "center",
        });

      // Inbound count
      doc
        .fontSize(8)
        .font("Helvetica")
        .fillColor("#374151")
        .text(String(page.inboundCount), MARGIN + COL_URL_W + COL_STATUS_W + 4, y + 7, {
          width: COL_INBOUND_W,
          align: "center",
        });

      // Outbound count
      doc.text(
        String(page.outboundInternalCount),
        MARGIN + COL_URL_W + COL_STATUS_W + COL_INBOUND_W + 4,
        y + 7,
        { width: COL_OUTBOUND_W, align: "center" }
      );

      // Inbound links count
      doc.text(
        String(page.inboundLinks.length),
        MARGIN + COL_URL_W + COL_STATUS_W + COL_INBOUND_W + COL_OUTBOUND_W + 4,
        y + 7,
        { width: COL_LINKS_W, align: "center" }
      );

      doc.y = y + ROW_H;
    });

    /* ── Orphan detail section ──────────────────────────────────── */
    const orphanPages = sortedPages.filter((p) => p.severity === "orphan");
    if (orphanPages.length > 0) {
      if (doc.y + 60 > doc.page.height - 60) doc.addPage();
      doc.moveDown(1.5);
      doc
        .fontSize(14)
        .font("Helvetica-Bold")
        .fillColor("#ef4444")
        .text(`Orphan Pages (${orphanPages.length})`, MARGIN);
      doc.moveDown(0.5);
      doc.fontSize(8).font("Helvetica").fillColor("#6b7280");

      orphanPages.forEach((page) => {
        if (doc.y + 16 > doc.page.height - 60) doc.addPage();
        doc
          .fontSize(8)
          .font("Helvetica-Bold")
          .fillColor("#374151")
          .text(`• ${page.url}`, MARGIN + 10, doc.y, { width: CONTENT_W - 20 });
      });
    }

    /* ── Weak pages section ─────────────────────────────────────── */
    const weakPages = sortedPages.filter((p) => p.severity === "weak");
    if (weakPages.length > 0) {
      if (doc.y + 60 > doc.page.height - 60) doc.addPage();
      doc.moveDown(1.5);
      doc
        .fontSize(14)
        .font("Helvetica-Bold")
        .fillColor("#f59e0b")
        .text(`Weak Pages (${weakPages.length})`, MARGIN);
      doc.moveDown(0.5);

      weakPages.forEach((page) => {
        if (doc.y + 16 > doc.page.height - 60) doc.addPage();
        doc
          .fontSize(8)
          .font("Helvetica-Bold")
          .fillColor("#374151")
          .text(`• ${page.url}`, MARGIN + 10, doc.y, { width: CONTENT_W - 20 });
        if (page.inboundLinks.length > 0) {
          doc
            .fontSize(7)
            .font("Helvetica")
            .fillColor("#9ca3af")
            .text(`  Linked from: ${page.inboundLinks.join(", ")}`, MARGIN + 20, doc.y, {
              width: CONTENT_W - 30,
            });
        }
      });
    }

    /* ── Footer ─────────────────────────────────────────────────── */
    doc.moveDown(2);
    doc
      .fontSize(7)
      .font("Helvetica")
      .fillColor("#d1d5db")
      .text("Generated by AuditLens — Orphan Page Detector", MARGIN, doc.y, {
        align: "center",
        width: CONTENT_W,
      });

    doc.end();
  });
}

/* ------------------------------------------------------------------ */
/*  XLSX Export                                                         */
/* ------------------------------------------------------------------ */
export async function generateOrphanXLSX(
  analysis: OrphanAnalysis,
  projectName?: string
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AuditLens";
  workbook.created = new Date();

  /* ── Summary sheet ────────────────────────────────────────────── */
  const summarySheet = workbook.addWorksheet("Summary", {
    properties: { tabColor: { argb: "FF3B82F6" } },
  });

  // Title
  summarySheet.mergeCells("A1:D1");
  const titleCell = summarySheet.getCell("A1");
  titleCell.value = `Orphan Page Report${projectName ? ` — ${projectName}` : ""}`;
  titleCell.font = { size: 16, bold: true, color: { argb: "FF1A1A2E" } };
  titleCell.alignment = { vertical: "middle" };

  // Scan info
  summarySheet.mergeCells("A2:D2");
  const infoCell = summarySheet.getCell("A2");
  infoCell.value = `Scanned: ${formatDateShort(analysis.startedAt)} | ${analysis.totalPages} pages crawled`;
  infoCell.font = { size: 10, color: { argb: "FF6B7280" } };

  // Summary stats
  const statsRow = 4;
  const statsData = [
    { label: "Total Pages", value: analysis.totalPages, color: "FF3B82F6" },
    { label: "Orphans", value: analysis.orphanCount, color: "FFEF4444" },
    { label: "Weak", value: analysis.weakCount, color: "FFF59E0B" },
    { label: "Healthy", value: analysis.healthyCount, color: "FF10B981" },
  ];

  statsData.forEach((stat, i) => {
    const col = i + 1;
    const labelCell = summarySheet.getCell(statsRow, col);
    labelCell.value = stat.label;
    labelCell.font = { size: 9, bold: true, color: { argb: "FF6B7280" } };
    labelCell.alignment = { horizontal: "center" };

    const valueCell = summarySheet.getCell(statsRow + 1, col);
    valueCell.value = stat.value;
    valueCell.font = { size: 18, bold: true, color: { argb: stat.color } };
    valueCell.alignment = { horizontal: "center" };

    summarySheet.getColumn(col).width = 18;
  });

  // Severity breakdown
  summarySheet.getCell("A7").value = "Severity Breakdown";
  summarySheet.getCell("A7").font = { size: 12, bold: true, color: { argb: "FF1A1A2E" } };

  summarySheet.getCell("A8").value = "Orphan (0 inbound links)";
  summarySheet.getCell("B8").value = analysis.orphanCount;
  summarySheet.getCell("B8").font = { bold: true, color: { argb: "FFEF4444" } };

  summarySheet.getCell("A9").value = "Weak (1-2 inbound links)";
  summarySheet.getCell("B9").value = analysis.weakCount;
  summarySheet.getCell("B9").font = { bold: true, color: { argb: "FFF59E0B" } };

  summarySheet.getCell("A10").value = "Healthy (3+ inbound links)";
  summarySheet.getCell("B10").value = analysis.healthyCount;
  summarySheet.getCell("B10").font = { bold: true, color: { argb: "FF10B981" } };

  if (analysis.failedCrawls > 0) {
    summarySheet.getCell("A11").value = "Failed crawls";
    summarySheet.getCell("B11").value = analysis.failedCrawls;
    summarySheet.getCell("B11").font = { bold: true, color: { argb: "FF6B7280" } };
  }

  /* ── Results sheet ────────────────────────────────────────────── */
  const resultsSheet = workbook.addWorksheet("Results", {
    properties: { tabColor: { argb: "FF10B981" } },
  });

  // Header row
  const headerRow = resultsSheet.addRow(["URL", "Status", "Inbound Links", "Outbound Internal", "Linked From"]);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E293B" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF334155" } },
    };
  });
  // Left-align URL header
  headerRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

  // Column widths
  resultsSheet.getColumn(1).width = 55;
  resultsSheet.getColumn(2).width = 12;
  resultsSheet.getColumn(3).width = 14;
  resultsSheet.getColumn(4).width = 16;
  resultsSheet.getColumn(5).width = 60;

  // Sort: orphans first
  const sortedPages = [...analysis.pages].sort((a, b) => {
    const order: Record<OrphanSeverity, number> = { orphan: 0, weak: 1, healthy: 2 };
    return order[a.severity] - order[b.severity];
  });

  // Data rows
  const severityArgb: Record<OrphanSeverity, string> = {
    orphan: "FFEF4444",
    weak: "FFF59E0B",
    healthy: "FF10B981",
  };

  const severityBgArgb: Record<OrphanSeverity, string> = {
    orphan: "FFFEF2F2",
    weak: "FFFFFBEB",
    healthy: "FFF0FDF4",
  };

  sortedPages.forEach((page, i) => {
    const row = resultsSheet.addRow([
      page.url,
      SEVERITY_LABELS[page.severity],
      page.inboundCount,
      page.outboundInternalCount,
      page.inboundLinks.join(", "),
    ]);

    // Alternating row background
    const bgColor = i % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
    row.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } };
      cell.alignment = { vertical: "middle", wrapText: false };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE5E7EB" } },
      };
    });

    // Status cell coloring
    const statusCell = row.getCell(2);
    statusCell.font = { bold: true, color: { argb: severityArgb[page.severity] } };
    statusCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: severityBgArgb[page.severity] },
    };
    statusCell.alignment = { vertical: "middle", horizontal: "center" };

    // Center numeric columns
    row.getCell(3).alignment = { vertical: "middle", horizontal: "center" };
    row.getCell(4).alignment = { vertical: "middle", horizontal: "center" };

    // Linked-from column styling
    row.getCell(5).font = { size: 9, color: { argb: "FF6B7280" } };
  });

  // Auto-filter
  resultsSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: sortedPages.length + 1, column: 5 },
  };

  // Freeze header row
  resultsSheet.views = [{ state: "frozen", ySplit: 1 }];

  /* ── Orphan URLs sheet (quick reference) ──────────────────────── */
  const orphanPages = sortedPages.filter((p) => p.severity === "orphan");
  if (orphanPages.length > 0) {
    const orphanSheet = workbook.addWorksheet("Orphan URLs", {
      properties: { tabColor: { argb: "FFEF4444" } },
    });

    const oHeader = orphanSheet.addRow(["Orphan URL", "Outbound Internal Links"]);
    oHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
    oHeader.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEF4444" } };
    });

    orphanSheet.getColumn(1).width = 60;
    orphanSheet.getColumn(2).width = 22;

    orphanPages.forEach((page) => {
      orphanSheet.addRow([page.url, page.outboundInternalCount]);
    });

    orphanSheet.views = [{ state: "frozen", ySplit: 1 }];
  }

  /* ── Write to buffer ──────────────────────────────────────────── */
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
