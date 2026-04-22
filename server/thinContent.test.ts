/**
 * Tests for server/thinContentScanner.ts
 * Covers: classifyContent (via scanThinContent), median, scanPageContent, scanThinContent aggregation
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ThinContentPage, ThinContentSummary } from "./thinContentScanner";

/* ------------------------------------------------------------------ */
/*  We test internal helpers by importing the module and mocking axios */
/* ------------------------------------------------------------------ */

// Mock axios before importing the module
vi.mock("axios", () => ({
  default: {
    get: vi.fn(),
  },
}));

import axios from "axios";
import { scanPageContent, scanThinContent } from "./thinContentScanner";

const mockedAxios = vi.mocked(axios);

/* ------------------------------------------------------------------ */
/*  HTML fixtures                                                       */
/* ------------------------------------------------------------------ */

function makeHtml(opts: {
  title?: string;
  bodyText?: string;
  headings?: number;
  images?: number;
  links?: number;
}): string {
  const headingTags = Array.from(
    { length: opts.headings ?? 0 },
    (_, i) => `<h${(i % 6) + 1}>Heading ${i + 1}</h${(i % 6) + 1}>`
  ).join("\n");

  const imageTags = Array.from(
    { length: opts.images ?? 0 },
    (_, i) => `<img src="img${i}.jpg" alt="Image ${i}" />`
  ).join("\n");

  const linkTags = Array.from(
    { length: opts.links ?? 0 },
    (_, i) => `<a href="https://example.com/page${i}">Link ${i}</a>`
  ).join("\n");

  return `<!DOCTYPE html>
<html>
<head><title>${opts.title ?? "Test Page"}</title></head>
<body>
  ${headingTags}
  <p>${opts.bodyText ?? "Hello world"}</p>
  ${imageTags}
  ${linkTags}
</body>
</html>`;
}

function makeWordText(wordCount: number): string {
  const words: string[] = [];
  for (let i = 0; i < wordCount; i++) {
    words.push(`word${i}`);
  }
  return words.join(" ");
}

/* ------------------------------------------------------------------ */
/*  scanPageContent                                                     */
/* ------------------------------------------------------------------ */

describe("scanPageContent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("extracts title from HTML", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ title: "My SEO Page", bodyText: "Some content here" }),
    });

    const result = await scanPageContent("https://example.com/page");
    expect(result.title).toBe("My SEO Page");
    expect(result.url).toBe("https://example.com/page");
  });

  it("counts headings correctly", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ headings: 5, bodyText: "Content" }),
    });

    const result = await scanPageContent("https://example.com/page");
    expect(result.headingCount).toBe(5);
  });

  it("counts images correctly", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ images: 3, bodyText: "Content" }),
    });

    const result = await scanPageContent("https://example.com/page");
    expect(result.imageCount).toBe(3);
  });

  it("counts links correctly", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ links: 7, bodyText: "Content" }),
    });

    const result = await scanPageContent("https://example.com/page");
    expect(result.linkCount).toBe(7);
  });

  it("calculates word count from body text", async () => {
    const text = makeWordText(150);
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ bodyText: text }),
    });

    const result = await scanPageContent("https://example.com/page");
    // Word count should be at least 150 (title text may add a few)
    expect(result.wordCount).toBeGreaterThanOrEqual(150);
  });

  it("calculates reading time (at least 1 minute)", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ bodyText: "Short" }),
    });

    const result = await scanPageContent("https://example.com/page");
    expect(result.readingTimeMinutes).toBeGreaterThanOrEqual(1);
  });

  it("calculates content ratio as a percentage", async () => {
    const text = makeWordText(200);
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ bodyText: text }),
    });

    const result = await scanPageContent("https://example.com/page");
    expect(result.contentRatio).toBeGreaterThan(0);
    expect(result.contentRatio).toBeLessThanOrEqual(100);
  });

  it("generates a snippet from body text", async () => {
    const longText = "A".repeat(300);
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ bodyText: longText }),
    });

    const result = await scanPageContent("https://example.com/page");
    expect(result.snippet.length).toBeLessThanOrEqual(203); // 200 + "..."
    expect(result.snippet.endsWith("...")).toBe(true);
  });

  it("returns fetchedAt as ISO string", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ bodyText: "Content" }),
    });

    const result = await scanPageContent("https://example.com/page");
    expect(result.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("handles fetch errors gracefully", async () => {
    mockedAxios.get.mockRejectedValueOnce(new Error("Network timeout"));

    const result = await scanPageContent("https://example.com/broken");
    expect(result.error).toBe("Network timeout");
    expect(result.wordCount).toBe(0);
    expect(result.title).toBe("(Error)");
    expect(result.url).toBe("https://example.com/broken");
  });

  it("handles non-string response data", async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: { some: "json" },
    });

    const result = await scanPageContent("https://example.com/api");
    // Should convert to string and not crash
    expect(result.url).toBe("https://example.com/api");
    expect(typeof result.wordCount).toBe("number");
  });

  it("removes script and style tags from word count", async () => {
    const html = `<!DOCTYPE html><html><head><title>Test</title></head><body>
      <script>var x = "lots of script words that should not count";</script>
      <style>.foo { color: red; font-size: 14px; }</style>
      <p>Only these five words count</p>
    </body></html>`;

    mockedAxios.get.mockResolvedValueOnce({ data: html });
    const result = await scanPageContent("https://example.com/page");
    // "Only these five words count" = 5 words + "Test" from title area
    expect(result.wordCount).toBeLessThan(15);
  });

  it("uses (No title) when title tag is missing", async () => {
    const html = `<!DOCTYPE html><html><head></head><body><p>Content</p></body></html>`;
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await scanPageContent("https://example.com/page");
    expect(result.title).toBe("(No title)");
  });
});

/* ------------------------------------------------------------------ */
/*  scanThinContent (batch scanner)                                     */
/* ------------------------------------------------------------------ */

describe("scanThinContent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("classifies pages below thinThreshold as thin", async () => {
    // 50 words = thin (default threshold 300)
    mockedAxios.get.mockResolvedValue({
      data: makeHtml({ bodyText: makeWordText(50) }),
    });

    const result = await scanThinContent(["https://example.com/page1"], {
      thinThreshold: 300,
      adequateThreshold: 600,
    });

    expect(result.pages[0].status).toBe("thin");
    expect(result.thinPages).toBe(1);
  });

  it("classifies pages between thresholds as adequate", async () => {
    mockedAxios.get.mockResolvedValue({
      data: makeHtml({ bodyText: makeWordText(400) }),
    });

    const result = await scanThinContent(["https://example.com/page1"], {
      thinThreshold: 300,
      adequateThreshold: 600,
    });

    expect(result.pages[0].status).toBe("adequate");
    expect(result.adequatePages).toBe(1);
  });

  it("classifies pages above adequateThreshold as good", async () => {
    mockedAxios.get.mockResolvedValue({
      data: makeHtml({ bodyText: makeWordText(700) }),
    });

    const result = await scanThinContent(["https://example.com/page1"], {
      thinThreshold: 300,
      adequateThreshold: 600,
    });

    expect(result.pages[0].status).toBe("good");
    expect(result.goodPages).toBe(1);
  });

  it("classifies errored pages as thin", async () => {
    mockedAxios.get.mockRejectedValue(new Error("Connection refused"));

    const result = await scanThinContent(["https://example.com/broken"], {
      thinThreshold: 300,
      adequateThreshold: 600,
    });

    expect(result.pages[0].status).toBe("thin");
    expect(result.pages[0].error).toBe("Connection refused");
    expect(result.failedPages).toBe(1);
  });

  it("calculates correct aggregate stats", async () => {
    // Page 1: 100 words (thin), Page 2: 400 words (adequate), Page 3: 800 words (good)
    let callCount = 0;
    mockedAxios.get.mockImplementation(() => {
      callCount++;
      const wordCounts = [100, 400, 800];
      const idx = (callCount - 1) % 3;
      return Promise.resolve({
        data: makeHtml({ bodyText: makeWordText(wordCounts[idx]) }),
      });
    });

    const result = await scanThinContent(
      [
        "https://example.com/page1",
        "https://example.com/page2",
        "https://example.com/page3",
      ],
      { thinThreshold: 300, adequateThreshold: 600 }
    );

    expect(result.totalPages).toBe(3);
    expect(result.completedPages).toBe(3);
    expect(result.failedPages).toBe(0);
    expect(result.thinPages).toBe(1);
    expect(result.adequatePages).toBe(1);
    expect(result.goodPages).toBe(1);
  });

  it("uses default thresholds when not provided", async () => {
    mockedAxios.get.mockResolvedValue({
      data: makeHtml({ bodyText: makeWordText(50) }),
    });

    const result = await scanThinContent(["https://example.com/page1"]);
    expect(result.thinThreshold).toBe(300);
    expect(result.adequateThreshold).toBe(600);
  });

  it("includes startedAt and completedAt timestamps", async () => {
    mockedAxios.get.mockResolvedValue({
      data: makeHtml({ bodyText: "Content" }),
    });

    const result = await scanThinContent(["https://example.com/page1"]);
    expect(result.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(result.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("handles empty URL array", async () => {
    const result = await scanThinContent([]);
    expect(result.totalPages).toBe(0);
    expect(result.averageWordCount).toBe(0);
    expect(result.medianWordCount).toBe(0);
    expect(result.pages).toEqual([]);
  });

  it("calculates correct average word count (excluding errors)", async () => {
    let callCount = 0;
    mockedAxios.get.mockImplementation(() => {
      callCount++;
      if (callCount === 3) return Promise.reject(new Error("Fail"));
      const wordCounts = [100, 500];
      return Promise.resolve({
        data: makeHtml({ bodyText: makeWordText(wordCounts[callCount - 1 > 1 ? 0 : callCount - 1]) }),
      });
    });

    const result = await scanThinContent([
      "https://example.com/page1",
      "https://example.com/page2",
      "https://example.com/page3",
    ]);

    // 2 successful pages, 1 failed
    expect(result.completedPages).toBe(2);
    expect(result.failedPages).toBe(1);
    expect(result.averageWordCount).toBeGreaterThan(0);
  });

  it("calculates correct median word count", async () => {
    let callCount = 0;
    mockedAxios.get.mockImplementation(() => {
      callCount++;
      // Produce pages with ~100, ~400, ~700 words
      const wordCounts = [100, 400, 700];
      const idx = (callCount - 1) % 3;
      return Promise.resolve({
        data: makeHtml({ bodyText: makeWordText(wordCounts[idx]) }),
      });
    });

    const result = await scanThinContent([
      "https://example.com/a",
      "https://example.com/b",
      "https://example.com/c",
    ]);

    // Median of ~100, ~400, ~700 should be around 400
    expect(result.medianWordCount).toBeGreaterThan(300);
    expect(result.medianWordCount).toBeLessThan(500);
  });

  it("respects custom thresholds", async () => {
    // 150 words with threshold 100 → adequate (not thin)
    mockedAxios.get.mockResolvedValue({
      data: makeHtml({ bodyText: makeWordText(150) }),
    });

    const result = await scanThinContent(["https://example.com/page1"], {
      thinThreshold: 100,
      adequateThreshold: 200,
    });

    expect(result.pages[0].status).toBe("adequate");
    expect(result.thinThreshold).toBe(100);
    expect(result.adequateThreshold).toBe(200);
  });

  it("processes multiple URLs in batches", async () => {
    mockedAxios.get.mockResolvedValue({
      data: makeHtml({ bodyText: makeWordText(500) }),
    });

    const urls = Array.from({ length: 12 }, (_, i) => `https://example.com/page${i}`);
    const result = await scanThinContent(urls, { concurrency: 3 });

    expect(result.totalPages).toBe(12);
    expect(result.completedPages).toBe(12);
    // axios.get should have been called 12 times
    expect(mockedAxios.get).toHaveBeenCalledTimes(12);
  });

  it("handles mixed success and failure in a batch", async () => {
    let callCount = 0;
    mockedAxios.get.mockImplementation(() => {
      callCount++;
      if (callCount % 2 === 0) return Promise.reject(new Error("Fail"));
      return Promise.resolve({
        data: makeHtml({ bodyText: makeWordText(500) }),
      });
    });

    const urls = Array.from({ length: 6 }, (_, i) => `https://example.com/page${i}`);
    const result = await scanThinContent(urls);

    expect(result.totalPages).toBe(6);
    expect(result.completedPages).toBe(3);
    expect(result.failedPages).toBe(3);
  });
});

/* ------------------------------------------------------------------ */
/*  Edge cases                                                          */
/* ------------------------------------------------------------------ */

describe("edge cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles page with no body text", async () => {
    const html = `<!DOCTYPE html><html><head><title>Empty</title></head><body></body></html>`;
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await scanPageContent("https://example.com/empty");
    expect(result.wordCount).toBe(0);
    expect(result.readingTimeMinutes).toBe(1); // minimum 1 minute
    expect(result.snippet).toBe("");
  });

  it("handles page with only whitespace", async () => {
    const html = `<!DOCTYPE html><html><head><title>Spaces</title></head><body>   \n\n\t  </body></html>`;
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await scanPageContent("https://example.com/spaces");
    expect(result.wordCount).toBe(0);
  });

  it("handles very large word counts for reading time", async () => {
    // 5000 words → ~21 minutes
    mockedAxios.get.mockResolvedValueOnce({
      data: makeHtml({ bodyText: makeWordText(5000) }),
    });

    const result = await scanPageContent("https://example.com/long");
    expect(result.readingTimeMinutes).toBeGreaterThanOrEqual(20);
  });

  it("content ratio is 0 for empty HTML", async () => {
    mockedAxios.get.mockResolvedValueOnce({ data: "" });

    const result = await scanPageContent("https://example.com/empty");
    expect(result.contentRatio).toBe(0);
  });
});
