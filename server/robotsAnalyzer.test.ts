import { describe, expect, it } from "vitest";
import { parseRobotsTxt, testUrl, detectIssues, calculateScore } from "./robotsAnalyzer";

/* ------------------------------------------------------------------ */
/*  Parser Tests                                                       */
/* ------------------------------------------------------------------ */
describe("parseRobotsTxt", () => {
  it("parses basic user-agent and disallow rules", () => {
    const content = `User-agent: *
Disallow: /admin
Disallow: /private
Allow: /admin/public`;
    const { userAgentBlocks } = parseRobotsTxt(content);
    expect(userAgentBlocks).toHaveLength(1);
    expect(userAgentBlocks[0].userAgent).toBe("*");
    expect(userAgentBlocks[0].rules).toHaveLength(3);
    expect(userAgentBlocks[0].rules[0]).toMatchObject({ type: "disallow", path: "/admin" });
    expect(userAgentBlocks[0].rules[1]).toMatchObject({ type: "disallow", path: "/private" });
    expect(userAgentBlocks[0].rules[2]).toMatchObject({ type: "allow", path: "/admin/public" });
  });

  it("parses multiple user-agent blocks", () => {
    const content = `User-agent: Googlebot
Disallow: /no-google

User-agent: Bingbot
Disallow: /no-bing`;
    const { userAgentBlocks } = parseRobotsTxt(content);
    expect(userAgentBlocks).toHaveLength(2);
    expect(userAgentBlocks[0].userAgent).toBe("Googlebot");
    expect(userAgentBlocks[1].userAgent).toBe("Bingbot");
  });

  it("extracts sitemap directives", () => {
    const content = `User-agent: *
Disallow:

Sitemap: https://example.com/sitemap.xml
Sitemap: https://example.com/sitemap-news.xml`;
    const { sitemaps } = parseRobotsTxt(content);
    expect(sitemaps).toHaveLength(2);
    expect(sitemaps[0]).toBe("https://example.com/sitemap.xml");
    expect(sitemaps[1]).toBe("https://example.com/sitemap-news.xml");
  });

  it("parses crawl-delay", () => {
    const content = `User-agent: *
Crawl-delay: 5
Disallow: /slow`;
    const { userAgentBlocks } = parseRobotsTxt(content);
    expect(userAgentBlocks[0].crawlDelay).toBe(5);
  });

  it("ignores comments and empty lines", () => {
    const content = `# This is a comment
User-agent: *

# Another comment
Disallow: /secret`;
    const { userAgentBlocks, directives } = parseRobotsTxt(content);
    expect(userAgentBlocks).toHaveLength(1);
    // Should only have user-agent and disallow directives, no comment entries
    expect(directives.every(d => d.type !== "unknown")).toBe(true);
  });

  it("handles inline comments", () => {
    const content = `User-agent: * # all bots
Disallow: /admin # admin area`;
    const { userAgentBlocks } = parseRobotsTxt(content);
    expect(userAgentBlocks[0].userAgent).toBe("*");
    expect(userAgentBlocks[0].rules[0].path).toBe("/admin");
  });

  it("flags unknown directives", () => {
    const content = `User-agent: *
Disallow: /admin
FooBar: something`;
    const { directives } = parseRobotsTxt(content);
    const unknowns = directives.filter(d => d.type === "unknown");
    expect(unknowns).toHaveLength(1);
    expect(unknowns[0].value).toBe("something");
  });

  it("handles empty robots.txt", () => {
    const { userAgentBlocks, sitemaps, directives } = parseRobotsTxt("");
    expect(userAgentBlocks).toHaveLength(0);
    expect(sitemaps).toHaveLength(0);
    expect(directives).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------ */
/*  URL Tester Tests                                                   */
/* ------------------------------------------------------------------ */
describe("testUrl", () => {
  const blocks = [
    {
      userAgent: "*",
      rules: [
        { type: "disallow" as const, path: "/admin", lineNumber: 2 },
        { type: "disallow" as const, path: "/private/", lineNumber: 3 },
        { type: "allow" as const, path: "/admin/public", lineNumber: 4 },
      ],
    },
    {
      userAgent: "Googlebot",
      rules: [
        { type: "disallow" as const, path: "/no-google", lineNumber: 7 },
        { type: "allow" as const, path: "/", lineNumber: 8 },
      ],
    },
  ];

  it("allows paths not matching any disallow rule", () => {
    const result = testUrl("/about", "Bingbot", blocks);
    expect(result.allowed).toBe(true);
  });

  it("blocks paths matching a disallow rule", () => {
    const result = testUrl("/admin/settings", "Bingbot", blocks);
    expect(result.allowed).toBe(false);
  });

  it("allows paths matching a more specific allow rule", () => {
    const result = testUrl("/admin/public", "Bingbot", blocks);
    expect(result.allowed).toBe(true);
  });

  it("uses specific user-agent block when available", () => {
    const result = testUrl("/no-google", "Googlebot", blocks);
    expect(result.allowed).toBe(false);
  });

  it("falls back to wildcard block for unknown user-agents", () => {
    const result = testUrl("/admin", "YandexBot", blocks);
    expect(result.allowed).toBe(false);
  });

  it("allows everything when no matching block exists and no wildcard", () => {
    const emptyBlocks = [
      { userAgent: "Googlebot", rules: [{ type: "disallow" as const, path: "/test", lineNumber: 1 }] },
    ];
    const result = testUrl("/test", "Bingbot", emptyBlocks);
    expect(result.allowed).toBe(true);
  });

  it("handles wildcard patterns in paths", () => {
    const wildcardBlocks = [
      {
        userAgent: "*",
        rules: [
          { type: "disallow" as const, path: "/*.pdf", lineNumber: 2 },
        ],
      },
    ];
    const result = testUrl("/docs/report.pdf", "*", wildcardBlocks);
    expect(result.allowed).toBe(false);
  });

  it("returns matched rule info", () => {
    const result = testUrl("/admin/settings", "Bingbot", blocks);
    expect(result.matchedRule).toBeDefined();
    expect(result.matchedLine).toBeDefined();
  });
});

/* ------------------------------------------------------------------ */
/*  detectIssues Tests                                                 */
/* ------------------------------------------------------------------ */
describe("detectIssues", () => {
  it("flags Googlebot full-site block as error", () => {
    const content = `User-agent: Googlebot\nDisallow: /`;
    const { directives, userAgentBlocks, sitemaps } = parseRobotsTxt(content);
    const issues = detectIssues(directives, userAgentBlocks, sitemaps, content);
    const blocking = issues.filter(i => i.category === "Blocking" && i.severity === "error");
    expect(blocking.length).toBeGreaterThanOrEqual(1);
    expect(blocking[0].message).toContain("Googlebot");
  });

  it("flags non-important bot full-site block as info (not warning)", () => {
    const content = `User-agent: SomeRandomBot\nDisallow: /`;
    const { directives, userAgentBlocks, sitemaps } = parseRobotsTxt(content);
    const issues = detectIssues(directives, userAgentBlocks, sitemaps, content);
    const blocking = issues.filter(i => i.category === "Blocking" && i.message.includes("SomeRandomBot"));
    expect(blocking).toHaveLength(1);
    expect(blocking[0].severity).toBe("info");
  });

  it("flags missing sitemap directive as warning", () => {
    const content = `User-agent: *\nDisallow: /admin`;
    const { directives, userAgentBlocks, sitemaps } = parseRobotsTxt(content);
    const issues = detectIssues(directives, userAgentBlocks, sitemaps, content);
    const sitemapIssue = issues.find(i => i.message.toLowerCase().includes("sitemap"));
    expect(sitemapIssue).toBeDefined();
    expect(sitemapIssue!.severity).toBe("warning");
  });

  it("flags unknown directives as syntax error", () => {
    const content = `User-agent: *\nDisallow: /admin\nFooBar: something`;
    const { directives, userAgentBlocks, sitemaps } = parseRobotsTxt(content);
    const issues = detectIssues(directives, userAgentBlocks, sitemaps, content);
    const unknowns = issues.filter(i => i.message.includes("Unrecognized directive"));
    expect(unknowns.length).toBeGreaterThanOrEqual(1);
    expect(unknowns[0].severity).toBe("error");
    expect(unknowns[0].category).toBe("Syntax");
  });

  it("returns no errors for a well-formed robots.txt", () => {
    const content = `User-agent: *\nDisallow: /admin\nAllow: /\n\nSitemap: https://example.com/sitemap.xml`;
    const { directives, userAgentBlocks, sitemaps } = parseRobotsTxt(content);
    const issues = detectIssues(directives, userAgentBlocks, sitemaps, content);
    const errors = issues.filter(i => i.severity === "error");
    expect(errors).toHaveLength(0);
  });

  it("flags blocking of important paths for search bots", () => {
    const content = `User-agent: *\nDisallow: /css/\nDisallow: /js/\n\nSitemap: https://example.com/sitemap.xml`;
    const { directives, userAgentBlocks, sitemaps } = parseRobotsTxt(content);
    const issues = detectIssues(directives, userAgentBlocks, sitemaps, content);
    const pathIssues = issues.filter(i => i.category === "Blocking" && i.message.includes("blocks"));
    expect(pathIssues.length).toBeGreaterThanOrEqual(1);
  });
});

/* ------------------------------------------------------------------ */
/*  calculateScore Tests                                               */
/* ------------------------------------------------------------------ */
describe("calculateScore", () => {
  it("returns 0/F when robots.txt is not found", () => {
    const result = calculateScore([], false);
    expect(result.score).toBe(0);
    expect(result.grade).toBe("F");
  });

  it("returns 100/A+ for no issues", () => {
    const result = calculateScore([], true);
    expect(result.score).toBe(100);
    expect(result.grade).toBe("A+");
  });

  it("deducts 15 per error up to cap of 60", () => {
    const errors = Array.from({ length: 5 }, () => ({ severity: "error" as const, message: "err", category: "Test" }));
    const result = calculateScore(errors, true);
    // 5 errors * 15 = 75, but capped at 60 → score = 40
    expect(result.score).toBe(40);
  });

  it("deducts 7 per warning up to cap of 30", () => {
    const warnings = Array.from({ length: 6 }, () => ({ severity: "warning" as const, message: "warn", category: "Test" }));
    const result = calculateScore(warnings, true);
    // 6 warnings * 7 = 42, but capped at 30 → score = 70
    expect(result.score).toBe(70);
  });

  it("deducts 1 per info up to cap of 10", () => {
    const infos = Array.from({ length: 20 }, () => ({ severity: "info" as const, message: "info", category: "Test" }));
    const result = calculateScore(infos, true);
    // 20 infos * 1 = 20, but capped at 10 → score = 90
    expect(result.score).toBe(90);
  });

  it("assigns correct grades based on score thresholds", () => {
    expect(calculateScore([], true).grade).toBe("A+"); // 100
    const oneError = [{ severity: "error" as const, message: "e", category: "T" }];
    expect(calculateScore(oneError, true).grade).toBe("A"); // 85
    const twoErrors = Array.from({ length: 2 }, () => ({ severity: "error" as const, message: "e", category: "T" }));
    // 2 errors * 15 = 30 penalty → score = 70 → grade C (65-74 range)
    expect(calculateScore(twoErrors, true).grade).toBe("C");
  });

  it("never goes below 0", () => {
    const manyIssues = [
      ...Array.from({ length: 5 }, () => ({ severity: "error" as const, message: "e", category: "T" })),
      ...Array.from({ length: 5 }, () => ({ severity: "warning" as const, message: "w", category: "T" })),
      ...Array.from({ length: 20 }, () => ({ severity: "info" as const, message: "i", category: "T" })),
    ];
    const result = calculateScore(manyIssues, true);
    // 60 + 30 + 10 = 100 penalty → score = 0
    expect(result.score).toBe(0);
    expect(result.grade).toBe("F");
  });
});
