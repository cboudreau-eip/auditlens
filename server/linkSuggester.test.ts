import { describe, it, expect } from "vitest";
import {
  extractPath,
  getPathSegments,
  extractKeywords,
  sharedPrefixDepth,
  keywordOverlap,
  scoreCandidate,
  generateLinkSuggestions,
} from "./linkSuggester";
import type { PageLinkData } from "./orphanDetector";

/* ------------------------------------------------------------------ */
/*  Helper utilities                                                    */
/* ------------------------------------------------------------------ */

describe("extractPath", () => {
  it("extracts lowercase pathname without trailing slash", () => {
    expect(extractPath("https://example.com/Blog/SEO/Tips/")).toBe("/blog/seo/tips");
  });

  it("handles root URL", () => {
    expect(extractPath("https://example.com/")).toBe("/");
  });

  it("handles URL with query and fragment", () => {
    expect(extractPath("https://example.com/page?q=1#section")).toBe("/page");
  });

  it("returns lowercased input for invalid URLs", () => {
    expect(extractPath("not-a-url")).toBe("not-a-url");
  });
});

describe("getPathSegments", () => {
  it("splits path into non-empty segments", () => {
    expect(getPathSegments("/blog/seo/tips")).toEqual(["blog", "seo", "tips"]);
  });

  it("handles root path", () => {
    expect(getPathSegments("/")).toEqual([]);
  });
});

describe("extractKeywords", () => {
  it("extracts meaningful keywords from URL slug", () => {
    const kw = extractKeywords("https://example.com/blog/seo-optimization-tips");
    expect(kw.has("blog")).toBe(true);
    expect(kw.has("seo")).toBe(true);
    expect(kw.has("optimization")).toBe(true);
    expect(kw.has("tips")).toBe(true);
  });

  it("filters out stop words", () => {
    const kw = extractKeywords("https://example.com/the-index-page-for-html");
    expect(kw.has("the")).toBe(false);
    expect(kw.has("index")).toBe(false);
    expect(kw.has("html")).toBe(false);
    expect(kw.has("for")).toBe(false);
  });

  it("filters out short tokens and numbers", () => {
    const kw = extractKeywords("https://example.com/a/b/123/test");
    expect(kw.has("a")).toBe(false);
    expect(kw.has("b")).toBe(false);
    expect(kw.has("123")).toBe(false);
    expect(kw.has("test")).toBe(true);
  });
});

describe("sharedPrefixDepth", () => {
  it("counts shared prefix segments", () => {
    expect(sharedPrefixDepth(["blog", "seo", "tips"], ["blog", "seo", "guide"])).toBe(2);
  });

  it("returns 0 when no shared prefix", () => {
    expect(sharedPrefixDepth(["about"], ["blog"])).toBe(0);
  });

  it("handles one empty array", () => {
    expect(sharedPrefixDepth([], ["blog"])).toBe(0);
  });

  it("handles identical segments", () => {
    expect(sharedPrefixDepth(["blog", "seo"], ["blog", "seo"])).toBe(2);
  });
});

describe("keywordOverlap", () => {
  it("computes Jaccard similarity", () => {
    const a = new Set(["seo", "blog", "tips"]);
    const b = new Set(["seo", "guide", "tips"]);
    // intersection = 2 (seo, tips), union = 4 (seo, blog, tips, guide)
    expect(keywordOverlap(a, b)).toBeCloseTo(0.5);
  });

  it("returns 0 for no overlap", () => {
    const a = new Set(["seo"]);
    const b = new Set(["marketing"]);
    expect(keywordOverlap(a, b)).toBe(0);
  });

  it("returns 1 for identical sets", () => {
    const a = new Set(["seo", "tips"]);
    expect(keywordOverlap(a, a)).toBe(1);
  });

  it("returns 0 for two empty sets", () => {
    expect(keywordOverlap(new Set(), new Set())).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/*  Scoring                                                             */
/* ------------------------------------------------------------------ */

describe("scoreCandidate", () => {
  it("gives high score for shared path + keyword overlap", () => {
    const target = {
      path: "/blog/seo/tips",
      segments: ["blog", "seo", "tips"],
      keywords: new Set(["blog", "seo", "tips"]),
    };
    const candidate = {
      url: "https://example.com/blog/seo/guide",
      path: "/blog/seo/guide",
      segments: ["blog", "seo", "guide"],
      keywords: new Set(["blog", "seo", "guide"]),
      outboundCount: 10,
      alreadyLinksTo: new Set<string>(),
    };
    const { score } = scoreCandidate(target, candidate);
    // 2 shared segments (30) + keyword overlap (seo, blog → 2/4 = 0.5 → 20) + hub (20) = 70
    expect(score).toBeGreaterThanOrEqual(50);
  });

  it("gives low score for unrelated pages", () => {
    const target = {
      path: "/blog/seo/tips",
      segments: ["blog", "seo", "tips"],
      keywords: new Set(["blog", "seo", "tips"]),
    };
    const candidate = {
      url: "https://example.com/about",
      path: "/about",
      segments: ["about"],
      keywords: new Set(["about"]),
      outboundCount: 1,
      alreadyLinksTo: new Set<string>(),
    };
    const { score } = scoreCandidate(target, candidate);
    expect(score).toBeLessThan(20);
  });

  it("adds hub bonus for pages with many outbound links", () => {
    const target = {
      path: "/products/widget",
      segments: ["products", "widget"],
      keywords: new Set(["products", "widget"]),
    };
    const hubCandidate = {
      url: "https://example.com/products",
      path: "/products",
      segments: ["products"],
      keywords: new Set(["products"]),
      outboundCount: 15,
      alreadyLinksTo: new Set<string>(),
    };
    const nonHubCandidate = {
      ...hubCandidate,
      outboundCount: 0,
    };
    const hubResult = scoreCandidate(target, hubCandidate);
    const nonHubResult = scoreCandidate(target, nonHubCandidate);
    expect(hubResult.score).toBeGreaterThan(nonHubResult.score);
  });

  it("caps score at 100", () => {
    const target = {
      path: "/blog/seo/tips/advanced",
      segments: ["blog", "seo", "tips", "advanced"],
      keywords: new Set(["blog", "seo", "tips", "advanced"]),
    };
    const candidate = {
      url: "https://example.com/blog/seo/tips/beginner",
      path: "/blog/seo/tips/beginner",
      segments: ["blog", "seo", "tips", "beginner"],
      keywords: new Set(["blog", "seo", "tips", "beginner"]),
      outboundCount: 20,
      alreadyLinksTo: new Set<string>(),
    };
    const { score } = scoreCandidate(target, candidate);
    expect(score).toBeLessThanOrEqual(100);
  });
});

/* ------------------------------------------------------------------ */
/*  Main engine                                                         */
/* ------------------------------------------------------------------ */

function makePage(
  url: string,
  severity: "orphan" | "weak" | "healthy",
  inboundCount: number,
  inboundLinks: string[] = [],
  outboundInternalCount: number = 0
): PageLinkData {
  return {
    url,
    inboundCount,
    inboundLinks,
    outboundInternalCount,
    severity,
    inSitemap: true,
  };
}

describe("generateLinkSuggestions", () => {
  const pages: PageLinkData[] = [
    makePage("https://example.com/blog/seo/tips", "orphan", 0, [], 0),
    makePage("https://example.com/blog/seo/guide", "healthy", 5, ["https://example.com/blog"], 8),
    makePage("https://example.com/blog/seo/tools", "healthy", 4, ["https://example.com/blog"], 12),
    makePage("https://example.com/blog/marketing/email", "healthy", 3, [], 6),
    makePage("https://example.com/about", "healthy", 10, [], 2),
    makePage("https://example.com/blog/seo/audit", "weak", 1, ["https://example.com/blog/seo/guide"], 3),
  ];

  const outboundMap = new Map<string, string[]>([
    ["https://example.com/blog/seo/guide", ["https://example.com/blog/seo/audit"]],
    ["https://example.com/blog/seo/tools", ["https://example.com/about"]],
    ["https://example.com/blog/marketing/email", []],
    ["https://example.com/about", []],
    ["https://example.com/blog/seo/tips", []],
    ["https://example.com/blog/seo/audit", []],
  ]);

  it("generates suggestions for orphan pages", () => {
    const result = generateLinkSuggestions(pages, outboundMap);
    const orphanPage = result.find((p) => p.url === "https://example.com/blog/seo/tips");
    expect(orphanPage).toBeDefined();
    expect(orphanPage!.suggestions.length).toBeGreaterThan(0);
  });

  it("generates suggestions for weak pages", () => {
    const result = generateLinkSuggestions(pages, outboundMap);
    const weakPage = result.find((p) => p.url === "https://example.com/blog/seo/audit");
    expect(weakPage).toBeDefined();
    expect(weakPage!.suggestions.length).toBeGreaterThan(0);
  });

  it("does not generate suggestions for healthy pages", () => {
    const result = generateLinkSuggestions(pages, outboundMap);
    const healthyPage = result.find((p) => p.url === "https://example.com/blog/seo/guide");
    expect(healthyPage).toBeDefined();
    expect(healthyPage!.suggestions).toEqual([]);
  });

  it("ranks related pages higher than unrelated ones", () => {
    const result = generateLinkSuggestions(pages, outboundMap);
    const orphanPage = result.find((p) => p.url === "https://example.com/blog/seo/tips");
    expect(orphanPage!.suggestions.length).toBeGreaterThan(0);
    // The /blog/seo/* pages should rank higher than /about
    const seoSuggestions = orphanPage!.suggestions.filter((s) =>
      s.sourceUrl.includes("/blog/seo/")
    );
    expect(seoSuggestions.length).toBeGreaterThan(0);
    // First suggestion should be a /blog/seo/ page
    expect(orphanPage!.suggestions[0].sourceUrl).toContain("/blog/seo/");
  });

  it("skips candidates that already link to the target", () => {
    // /blog/seo/guide already links to /blog/seo/audit
    const result = generateLinkSuggestions(pages, outboundMap);
    const weakPage = result.find((p) => p.url === "https://example.com/blog/seo/audit");
    const guideInSuggestions = weakPage!.suggestions.find(
      (s) => s.sourceUrl === "https://example.com/blog/seo/guide"
    );
    expect(guideInSuggestions).toBeUndefined();
  });

  it("limits suggestions to maxSuggestions", () => {
    const result = generateLinkSuggestions(pages, outboundMap, 1);
    const orphanPage = result.find((p) => p.url === "https://example.com/blog/seo/tips");
    expect(orphanPage!.suggestions.length).toBeLessThanOrEqual(1);
  });

  it("filters out suggestions below minScore", () => {
    const result = generateLinkSuggestions(pages, outboundMap, 3, 999);
    const orphanPage = result.find((p) => p.url === "https://example.com/blog/seo/tips");
    expect(orphanPage!.suggestions).toEqual([]);
  });

  it("returns all pages in the result array (same length as input)", () => {
    const result = generateLinkSuggestions(pages, outboundMap);
    expect(result.length).toBe(pages.length);
  });

  it("handles empty pages array", () => {
    const result = generateLinkSuggestions([], new Map());
    expect(result).toEqual([]);
  });

  it("each suggestion has sourceUrl, reason, and score", () => {
    const result = generateLinkSuggestions(pages, outboundMap);
    const orphanPage = result.find((p) => p.url === "https://example.com/blog/seo/tips");
    for (const s of orphanPage!.suggestions) {
      expect(s).toHaveProperty("sourceUrl");
      expect(s).toHaveProperty("reason");
      expect(s).toHaveProperty("score");
      expect(typeof s.sourceUrl).toBe("string");
      expect(typeof s.reason).toBe("string");
      expect(typeof s.score).toBe("number");
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
    }
  });
});
