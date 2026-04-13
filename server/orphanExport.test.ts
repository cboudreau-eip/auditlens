/**
 * Vitest tests for orphanExport.ts — PDF and XLSX generation
 */
import { describe, it, expect } from "vitest";
import { generateOrphanPDF, generateOrphanXLSX } from "./orphanExport";
import type { OrphanAnalysis } from "./orphanDetector";

/* ------------------------------------------------------------------ */
/*  Fixtures                                                            */
/* ------------------------------------------------------------------ */
const mockAnalysis: OrphanAnalysis = {
  totalPages: 5,
  crawledPages: 5,
  failedCrawls: 0,
  orphanCount: 2,
  weakCount: 1,
  healthyCount: 2,
  pages: [
    {
      url: "https://example.com/orphan-1",
      inboundCount: 0,
      inboundLinks: [],
      outboundInternalCount: 3,
      severity: "orphan",
      inSitemap: true,
    },
    {
      url: "https://example.com/orphan-2",
      inboundCount: 0,
      inboundLinks: [],
      outboundInternalCount: 1,
      severity: "orphan",
      inSitemap: true,
    },
    {
      url: "https://example.com/weak-page",
      inboundCount: 2,
      inboundLinks: ["https://example.com/home", "https://example.com/about"],
      outboundInternalCount: 5,
      severity: "weak",
      inSitemap: true,
    },
    {
      url: "https://example.com/healthy-1",
      inboundCount: 8,
      inboundLinks: [
        "https://example.com/home",
        "https://example.com/about",
        "https://example.com/nav",
        "https://example.com/footer",
        "https://example.com/sidebar",
        "https://example.com/related",
        "https://example.com/blog",
        "https://example.com/sitemap",
      ],
      outboundInternalCount: 4,
      severity: "healthy",
      inSitemap: true,
    },
    {
      url: "https://example.com/healthy-2",
      inboundCount: 5,
      inboundLinks: [
        "https://example.com/home",
        "https://example.com/about",
        "https://example.com/nav",
        "https://example.com/footer",
        "https://example.com/sidebar",
      ],
      outboundInternalCount: 2,
      severity: "healthy",
      inSitemap: true,
    },
  ],
  startedAt: new Date("2026-04-13T10:00:00Z").toISOString(),
  completedAt: new Date("2026-04-13T10:02:30Z").toISOString(),
};

const emptyAnalysis: OrphanAnalysis = {
  totalPages: 0,
  crawledPages: 0,
  failedCrawls: 0,
  orphanCount: 0,
  weakCount: 0,
  healthyCount: 0,
  pages: [],
  startedAt: new Date().toISOString(),
  completedAt: new Date().toISOString(),
};

/* ------------------------------------------------------------------ */
/*  PDF Tests                                                           */
/* ------------------------------------------------------------------ */
describe("generateOrphanPDF", () => {
  it("returns a valid PDF buffer", async () => {
    const buffer = await generateOrphanPDF(mockAnalysis);
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
    // PDF magic bytes: %PDF
    const header = buffer.subarray(0, 5).toString("ascii");
    expect(header).toBe("%PDF-");
  });

  it("includes project name when provided", async () => {
    const buffer = await generateOrphanPDF(mockAnalysis, "My Test Project");
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
    // PDF with project name should be slightly larger than without
    const bufferWithout = await generateOrphanPDF(mockAnalysis);
    expect(buffer.length).toBeGreaterThanOrEqual(bufferWithout.length);
  });

  it("handles empty analysis gracefully", async () => {
    const buffer = await generateOrphanPDF(emptyAnalysis);
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
    const header = buffer.subarray(0, 5).toString("ascii");
    expect(header).toBe("%PDF-");
  });

  it("generates a reasonably sized PDF", async () => {
    const buffer = await generateOrphanPDF(mockAnalysis, "Size Test");
    // Should be at least 1KB for a report with 5 pages
    expect(buffer.length).toBeGreaterThan(1000);
    // Should be under 500KB for a small report
    expect(buffer.length).toBeLessThan(500_000);
  });
});

/* ------------------------------------------------------------------ */
/*  XLSX Tests                                                          */
/* ------------------------------------------------------------------ */
describe("generateOrphanXLSX", () => {
  it("returns a valid XLSX buffer", async () => {
    const buffer = await generateOrphanXLSX(mockAnalysis);
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
    // XLSX files are ZIP archives, starting with PK magic bytes
    const header = buffer.subarray(0, 2).toString("ascii");
    expect(header).toBe("PK");
  });

  it("includes project name when provided", async () => {
    const buffer = await generateOrphanXLSX(mockAnalysis, "Excel Test Project");
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
  });

  it("handles empty analysis gracefully", async () => {
    const buffer = await generateOrphanXLSX(emptyAnalysis);
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
    const header = buffer.subarray(0, 2).toString("ascii");
    expect(header).toBe("PK");
  });

  it("generates a reasonably sized XLSX", async () => {
    const buffer = await generateOrphanXLSX(mockAnalysis, "Size Test");
    // Should be at least 1KB
    expect(buffer.length).toBeGreaterThan(1000);
    // Should be under 500KB for a small report
    expect(buffer.length).toBeLessThan(500_000);
  });

  it("can be parsed back by ExcelJS", async () => {
    const ExcelJS = await import("exceljs");
    const buffer = await generateOrphanXLSX(mockAnalysis, "Parse Test");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    // Should have at least Summary and Results sheets
    expect(workbook.worksheets.length).toBeGreaterThanOrEqual(2);

    const summarySheet = workbook.getWorksheet("Summary");
    expect(summarySheet).toBeDefined();

    const resultsSheet = workbook.getWorksheet("Results");
    expect(resultsSheet).toBeDefined();

    // Results sheet should have header row + 5 data rows
    expect(resultsSheet!.rowCount).toBe(6); // 1 header + 5 data

    // Should have Orphan URLs sheet since there are orphans
    const orphanSheet = workbook.getWorksheet("Orphan URLs");
    expect(orphanSheet).toBeDefined();
    // 1 header + 2 orphan rows
    expect(orphanSheet!.rowCount).toBe(3);
  });

  it("does not create Orphan URLs sheet when no orphans", async () => {
    const noOrphanAnalysis: OrphanAnalysis = {
      ...mockAnalysis,
      orphanCount: 0,
      pages: mockAnalysis.pages.filter((p) => p.severity !== "orphan"),
    };
    const ExcelJS = await import("exceljs");
    const buffer = await generateOrphanXLSX(noOrphanAnalysis);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    const orphanSheet = workbook.getWorksheet("Orphan URLs");
    expect(orphanSheet).toBeUndefined();
  });
});
