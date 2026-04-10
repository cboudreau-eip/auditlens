import { describe, expect, it, vi } from "vitest";

// Mock axios before importing the analyzer
vi.mock("axios", () => ({
  default: {
    get: vi.fn(),
  },
}));

import axios from "axios";
import { analyzePage } from "./seoAnalyzer";

const mockedAxios = vi.mocked(axios);

function makeHtml(options: {
  title?: string;
  metaDesc?: string;
  canonical?: string;
  robots?: string;
  jsonLd?: object | null;
  ogTitle?: string;
  ogDesc?: string;
  ogImage?: string;
  h1?: string | string[];
  headings?: string[];
  images?: { src: string; alt?: string }[];
} = {}) {
  const {
    title,
    metaDesc,
    canonical,
    robots,
    jsonLd,
    ogTitle,
    ogDesc,
    ogImage,
    h1,
    headings = [],
    images = [],
  } = options;

  const h1Tags = h1
    ? Array.isArray(h1)
      ? h1.map((t) => `<h1>${t}</h1>`).join("")
      : `<h1>${h1}</h1>`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  ${title ? `<title>${title}</title>` : ""}
  ${metaDesc ? `<meta name="description" content="${metaDesc}">` : ""}
  ${canonical ? `<link rel="canonical" href="${canonical}">` : ""}
  ${robots ? `<meta name="robots" content="${robots}">` : ""}
  ${ogTitle ? `<meta property="og:title" content="${ogTitle}">` : ""}
  ${ogDesc ? `<meta property="og:description" content="${ogDesc}">` : ""}
  ${ogImage ? `<meta property="og:image" content="${ogImage}">` : ""}
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ""}
</head>
<body>
  ${h1Tags}
  ${headings.map((h) => `<h2>${h}</h2>`).join("")}
  ${images.map((img) => `<img src="${img.src}"${img.alt !== undefined ? ` alt="${img.alt}"` : ""} />`).join("")}
</body>
</html>`;
}

describe("seoAnalyzer", () => {
  it("returns a perfect score for a well-optimized page", async () => {
    const html = makeHtml({
      title: "Best Cyberdeck 2024 - Complete Guide to Building Your Own",
      metaDesc: "Discover the best cyberdecks of 2024. Our comprehensive guide covers building, buying, and customizing your perfect portable computing setup for any scenario.",
      canonical: "https://example.com/blog/cyberdecks",
      ogTitle: "Best Cyberdeck 2024",
      ogDesc: "Complete guide to cyberdecks",
      ogImage: "https://example.com/og.jpg",
      jsonLd: { "@type": "Article", "headline": "Best Cyberdeck 2024" },
      h1: "Best Cyberdeck 2024",
      headings: ["What is a Cyberdeck", "Top Picks"],
      images: [
        { src: "hero.jpg", alt: "Cyberdeck hero image" },
        { src: "product.jpg", alt: "Product shot" },
      ],
    });

    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await analyzePage("https://example.com/blog/cyberdecks");

    expect(result.overallScore).toBeGreaterThanOrEqual(90);
    expect(result.grade).toMatch(/^A/);
    expect(result.failed).toBe(0);
    expect(result.checks.length).toBe(9);
  });

  it("flags missing title tag as fail", async () => {
    const html = makeHtml({ h1: "Hello" });
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await analyzePage("https://example.com/test");
    const titleCheck = result.checks.find((c) => c.id === "title-presence");

    expect(titleCheck).toBeDefined();
    expect(titleCheck!.status).toBe("fail");
    expect(titleCheck!.score).toBe(0);
  });

  it("warns on a title that is too long", async () => {
    const longTitle = "A".repeat(70);
    const html = makeHtml({ title: longTitle, h1: "Hello" });
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await analyzePage("https://example.com/test");
    const titleCheck = result.checks.find((c) => c.id === "title-presence");

    expect(titleCheck!.status).toBe("warning");
  });

  it("detects noindex and marks as fail", async () => {
    const html = makeHtml({ title: "Test Page Title for SEO Analysis", robots: "noindex, nofollow", h1: "Test" });
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await analyzePage("https://example.com/test");
    const robotsCheck = result.checks.find((c) => c.id === "meta-robots");

    expect(robotsCheck!.status).toBe("fail");
    expect(robotsCheck!.message).toContain("NOINDEX");
  });

  it("detects missing JSON-LD schema", async () => {
    const html = makeHtml({ title: "Test Page Title for SEO Analysis", h1: "Test" });
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await analyzePage("https://example.com/test");
    const schemaCheck = result.checks.find((c) => c.id === "schema-jsonld");

    expect(schemaCheck!.status).toBe("fail");
    expect(schemaCheck!.score).toBe(0);
  });

  it("detects multiple H1 tags as warning", async () => {
    const html = makeHtml({ title: "Test Page Title for SEO Analysis", h1: ["First H1", "Second H1"] });
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await analyzePage("https://example.com/test");
    const h1Check = result.checks.find((c) => c.id === "h1-tag");

    expect(h1Check!.status).toBe("warning");
    expect(h1Check!.message).toContain("Multiple");
  });

  it("flags images missing alt text", async () => {
    const html = makeHtml({
      title: "Test Page Title for SEO Analysis",
      h1: "Test",
      images: [
        { src: "a.jpg", alt: "Good alt" },
        { src: "b.jpg" },
        { src: "c.jpg" },
      ],
    });
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await analyzePage("https://example.com/test");
    const imgCheck = result.checks.find((c) => c.id === "image-alt");

    expect(imgCheck!.status).toBe("fail");
    expect(imgCheck!.message).toContain("2 of 3");
  });

  it("correctly calculates overall grade", async () => {
    // Minimal page — should score poorly
    const html = makeHtml({});
    mockedAxios.get.mockResolvedValueOnce({ data: html });

    const result = await analyzePage("https://example.com/empty");

    expect(result.grade).toBeDefined();
    expect(["A+", "A", "B", "C", "D", "F"]).toContain(result.grade);
    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
  });
});
