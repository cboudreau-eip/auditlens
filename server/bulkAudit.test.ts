import { describe, expect, it, vi, beforeEach } from "vitest";
import { parseSitemap, parseUrlList, runBulkAudit } from "./bulkAudit";

// Mock axios
vi.mock("axios", () => ({
  default: {
    get: vi.fn(),
    head: vi.fn(),
  },
}));

// Mock the seoAnalyzer's analyzePage
vi.mock("./seoAnalyzer", () => ({
  analyzePage: vi.fn(),
}));

import axios from "axios";
import { analyzePage } from "./seoAnalyzer";

const mockedAxiosGet = vi.mocked(axios.get);
const mockedAnalyzePage = vi.mocked(analyzePage);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("parseUrlList", () => {
  it("parses a newline-separated list of valid URLs", () => {
    const text = `https://example.com/page-1
https://example.com/page-2
https://example.com/page-3`;
    const urls = parseUrlList(text);
    expect(urls).toEqual([
      "https://example.com/page-1",
      "https://example.com/page-2",
      "https://example.com/page-3",
    ]);
  });

  it("filters out empty lines and invalid URLs", () => {
    const text = `https://example.com/page-1

not-a-url
https://example.com/page-2
   
ftp://weird-protocol.com
https://example.com/page-3`;
    const urls = parseUrlList(text);
    expect(urls).toEqual([
      "https://example.com/page-1",
      "https://example.com/page-2",
      "ftp://weird-protocol.com",
      "https://example.com/page-3",
    ]);
  });

  it("trims whitespace from URLs", () => {
    const text = `  https://example.com/page-1  
  https://example.com/page-2  `;
    const urls = parseUrlList(text);
    expect(urls).toEqual([
      "https://example.com/page-1",
      "https://example.com/page-2",
    ]);
  });

  it("returns empty array for empty input", () => {
    expect(parseUrlList("")).toEqual([]);
    expect(parseUrlList("   \n  \n  ")).toEqual([]);
  });
});

describe("parseSitemap", () => {
  it("parses a regular sitemap with <url><loc> entries", async () => {
    const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/page-1</loc></url>
  <url><loc>https://example.com/page-2</loc></url>
  <url><loc>https://example.com/page-3</loc></url>
</urlset>`;

    mockedAxiosGet.mockResolvedValueOnce({ data: sitemapXml });

    const urls = await parseSitemap("https://example.com/sitemap.xml");
    expect(urls).toEqual([
      "https://example.com/page-1",
      "https://example.com/page-2",
      "https://example.com/page-3",
    ]);
    expect(mockedAxiosGet).toHaveBeenCalledWith("https://example.com/sitemap.xml", expect.any(Object));
  });

  it("parses a sitemap index and recursively fetches child sitemaps", async () => {
    const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>https://example.com/sitemap-1.xml</loc></sitemap>
  <sitemap><loc>https://example.com/sitemap-2.xml</loc></sitemap>
</sitemapindex>`;

    const sitemap1 = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/a</loc></url>
</urlset>`;

    const sitemap2 = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/b</loc></url>
</urlset>`;

    mockedAxiosGet
      .mockResolvedValueOnce({ data: indexXml })
      .mockResolvedValueOnce({ data: sitemap1 })
      .mockResolvedValueOnce({ data: sitemap2 });

    const urls = await parseSitemap("https://example.com/sitemap-index.xml");
    expect(urls).toContain("https://example.com/a");
    expect(urls).toContain("https://example.com/b");
    expect(urls).toHaveLength(2);
  });

  it("handles empty sitemap gracefully", async () => {
    const emptyXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
</urlset>`;

    mockedAxiosGet.mockResolvedValueOnce({ data: emptyXml });

    const urls = await parseSitemap("https://example.com/sitemap.xml");
    expect(urls).toEqual([]);
  });
});

describe("runBulkAudit", () => {
  it("audits multiple URLs and returns a summary", async () => {
    mockedAnalyzePage.mockResolvedValue({
      url: "https://example.com/page",
      fetchedAt: new Date().toISOString(),
      overallScore: 85,
      grade: "A",
      totalChecks: 24,
      passed: 18,
      warnings: 4,
      failed: 2,
      checks: [
        { id: "title", category: "Meta Tags", name: "Title Tag", status: "pass", score: 100, message: "Good" },
        { id: "meta-desc", category: "Meta Tags", name: "Meta Description", status: "warning", score: 70, message: "Too short" },
        { id: "schema", category: "Structured Data", name: "Schema", status: "fail", score: 0, message: "Missing" },
      ],
    });

    const urls = ["https://example.com/page-1", "https://example.com/page-2"];
    const result = await runBulkAudit(urls, 2);

    expect(result.totalPages).toBe(2);
    expect(result.completedPages).toBe(2);
    expect(result.failedPages).toBe(0);
    expect(result.averageScore).toBe(85);
    expect(result.pages).toHaveLength(2);
    expect(result.gradeDistribution["A"]).toBe(2);
  });

  it("handles failed pages gracefully", async () => {
    mockedAnalyzePage
      .mockResolvedValueOnce({
        url: "https://example.com/good",
        fetchedAt: new Date().toISOString(),
        overallScore: 90,
        grade: "A+",
        totalChecks: 24,
        passed: 22,
        warnings: 2,
        failed: 0,
        checks: [],
      })
      .mockRejectedValueOnce(new Error("Connection timeout"));

    const urls = ["https://example.com/good", "https://example.com/bad"];
    const result = await runBulkAudit(urls, 2);

    expect(result.totalPages).toBe(2);
    expect(result.completedPages).toBe(2);
    expect(result.failedPages).toBe(1);
    expect(result.averageScore).toBe(90); // Only successful pages counted
    expect(result.pages[1].error).toBe("Connection timeout");
  });

  it("calls onProgress callback for each completed page", async () => {
    mockedAnalyzePage.mockResolvedValue({
      url: "https://example.com/page",
      fetchedAt: new Date().toISOString(),
      overallScore: 80,
      grade: "A",
      totalChecks: 24,
      passed: 20,
      warnings: 3,
      failed: 1,
      checks: [],
    });

    const progressCalls: number[] = [];
    const urls = ["https://example.com/1", "https://example.com/2", "https://example.com/3"];
    await runBulkAudit(urls, 2, (completed) => {
      progressCalls.push(completed);
    });

    expect(progressCalls).toContain(1);
    expect(progressCalls).toContain(2);
    expect(progressCalls).toContain(3);
  });

  it("computes top issues across all pages", async () => {
    mockedAnalyzePage.mockResolvedValue({
      url: "https://example.com/page",
      fetchedAt: new Date().toISOString(),
      overallScore: 70,
      grade: "B",
      totalChecks: 24,
      passed: 16,
      warnings: 5,
      failed: 3,
      checks: [
        { id: "schema", category: "Structured Data", name: "Schema", status: "fail", score: 0, message: "Missing" },
        { id: "og", category: "Social", name: "Open Graph", status: "warning", score: 50, message: "Incomplete" },
      ],
    });

    const urls = ["https://example.com/1", "https://example.com/2", "https://example.com/3"];
    const result = await runBulkAudit(urls, 3);

    expect(result.topIssues.length).toBeGreaterThan(0);
    const schemaIssue = result.topIssues.find((i) => i.issue === "Schema");
    expect(schemaIssue).toBeDefined();
    expect(schemaIssue!.count).toBe(3);
  });
});
