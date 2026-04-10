/**
 * Redirect Analyzer — Vitest Tests
 * Tests for parsing, validation, chain/loop detection, and export generation.
 */
import { describe, it, expect } from "vitest";
import {
  parseRedirectInput,
  validatePairs,
  detectChainsAndLoops,
  analyzeRedirects,
  generateVercelConfig,
  generateNetlifyRedirects,
} from "./redirectAnalyzer";

/* ================================================================== */
/*  parseRedirectInput                                                 */
/* ================================================================== */
describe("parseRedirectInput", () => {
  it("parses CSV format (comma-separated)", () => {
    const input = `https://old.com/page1, https://new.com/page1
https://old.com/page2, https://new.com/page2`;
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(2);
    expect(pairs[0].source).toBe("https://old.com/page1");
    expect(pairs[0].destination).toBe("https://new.com/page1");
    expect(pairs[1].source).toBe("https://old.com/page2");
    expect(pairs[1].destination).toBe("https://new.com/page2");
  });

  it("parses TSV format (tab-separated)", () => {
    const input = `https://old.com/a\thttps://new.com/a`;
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].source).toBe("https://old.com/a");
    expect(pairs[0].destination).toBe("https://new.com/a");
  });

  it("parses space-separated format", () => {
    const input = `https://old.com/x https://new.com/x`;
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].source).toBe("https://old.com/x");
    expect(pairs[0].destination).toBe("https://new.com/x");
  });

  it("parses CSV with status code column", () => {
    const input = "https://old.com/p, https://new.com/p, 302";
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].statusCode).toBe(302);
  });

  it("defaults status code to 301", () => {
    const input = "https://old.com/p, https://new.com/p";
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].statusCode).toBe(301);
  });

  it("skips header row if detected", () => {
    const input = `source, destination, status_code
https://old.com/a, https://new.com/a, 301`;
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].source).toBe("https://old.com/a");
  });

  it("skips comment lines (starting with #)", () => {
    const input = `# This is a comment
https://old.com/a, https://new.com/a
# Another comment
https://old.com/b, https://new.com/b`;
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(2);
  });

  it("skips empty lines", () => {
    const input = "https://old.com/a, https://new.com/a\n\nhttps://old.com/b, https://new.com/b\n\n";
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(2);
  });

  it("adds https:// to URLs without protocol", () => {
    const input = "old.com/page, new.com/page";
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].source).toContain("https://");
    expect(pairs[0].destination).toContain("https://");
  });

  it("preserves path-only URLs (starting with /)", () => {
    const input = "/old-page, /new-page";
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].source).toBe("/old-page");
    expect(pairs[0].destination).toBe("/new-page");
  });

  it("returns empty array for empty input", () => {
    expect(parseRedirectInput("")).toHaveLength(0);
    expect(parseRedirectInput("   ")).toHaveLength(0);
  });

  it("handles quoted CSV values", () => {
    const input = '"https://old.com/page","https://new.com/page"';
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].source).toBe("https://old.com/page");
  });

  it("handles from/to header format", () => {
    const input = `from, to
https://old.com/a, https://new.com/a`;
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
  });

  it("handles old/new header format", () => {
    const input = `old_url, new_url
https://old.com/a, https://new.com/a`;
    const pairs = parseRedirectInput(input);
    expect(pairs).toHaveLength(1);
  });
});

/* ================================================================== */
/*  validatePairs                                                      */
/* ================================================================== */
describe("validatePairs", () => {
  it("detects duplicate source URLs", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://new.com/a", statusCode: 301 },
      { source: "https://old.com/a", destination: "https://new.com/b", statusCode: 301 },
    ];
    const issues = validatePairs(pairs);
    expect(issues.some(i => i.type === "duplicate_source")).toBe(true);
  });

  it("detects same source and destination", () => {
    const pairs = [
      { source: "https://example.com/page", destination: "https://example.com/page", statusCode: 301 },
    ];
    const issues = validatePairs(pairs);
    expect(issues.some(i => i.type === "same_url")).toBe(true);
  });

  it("detects empty source URL", () => {
    const pairs = [
      { source: "", destination: "https://new.com/a", statusCode: 301 },
    ];
    const issues = validatePairs(pairs);
    expect(issues.some(i => i.type === "malformed_url")).toBe(true);
  });

  it("detects empty destination URL", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "", statusCode: 301 },
    ];
    const issues = validatePairs(pairs);
    expect(issues.some(i => i.type === "missing_destination")).toBe(true);
  });

  it("returns no issues for valid pairs", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://new.com/a", statusCode: 301 },
      { source: "https://old.com/b", destination: "https://new.com/b", statusCode: 301 },
    ];
    const issues = validatePairs(pairs);
    expect(issues).toHaveLength(0);
  });

  it("is case-insensitive for duplicate detection", () => {
    const pairs = [
      { source: "https://OLD.com/Page", destination: "https://new.com/a", statusCode: 301 },
      { source: "https://old.com/page", destination: "https://new.com/b", statusCode: 301 },
    ];
    const issues = validatePairs(pairs);
    expect(issues.some(i => i.type === "duplicate_source")).toBe(true);
  });
});

/* ================================================================== */
/*  detectChainsAndLoops                                               */
/* ================================================================== */
describe("detectChainsAndLoops", () => {
  it("detects a redirect chain (A→B→C)", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://old.com/b", statusCode: 301 },
      { source: "https://old.com/b", destination: "https://new.com/c", statusCode: 301 },
    ];
    const result = detectChainsAndLoops(pairs);
    expect(result.has("https://old.com/a")).toBe(true);
    expect(result.get("https://old.com/a")?.type).toBe("chain");
  });

  it("detects a redirect loop (A→B→A)", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://old.com/b", statusCode: 301 },
      { source: "https://old.com/b", destination: "https://old.com/a", statusCode: 301 },
    ];
    const result = detectChainsAndLoops(pairs);
    const hasLoop = Array.from(result.values()).some(r => r.type === "loop");
    expect(hasLoop).toBe(true);
  });

  it("returns empty map for simple redirects (no chains)", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://new.com/a", statusCode: 301 },
      { source: "https://old.com/b", destination: "https://new.com/b", statusCode: 301 },
    ];
    const result = detectChainsAndLoops(pairs);
    expect(result.size).toBe(0);
  });

  it("detects longer chains (A→B→C→D)", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://old.com/b", statusCode: 301 },
      { source: "https://old.com/b", destination: "https://old.com/c", statusCode: 301 },
      { source: "https://old.com/c", destination: "https://new.com/d", statusCode: 301 },
    ];
    const result = detectChainsAndLoops(pairs);
    expect(result.has("https://old.com/a")).toBe(true);
    const chain = result.get("https://old.com/a");
    expect(chain?.type).toBe("chain");
    expect(chain?.path.length).toBeGreaterThanOrEqual(4);
  });
});

/* ================================================================== */
/*  analyzeRedirects (offline mode)                                    */
/* ================================================================== */
describe("analyzeRedirects (offline)", () => {
  it("marks simple pairs as untested in offline mode", async () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://new.com/a", statusCode: 301 },
    ];
    const analysis = await analyzeRedirects(pairs, false);
    expect(analysis.results).toHaveLength(1);
    expect(analysis.results[0].status).toBe("untested");
    expect(analysis.summary.untested).toBe(1);
    expect(analysis.summary.total).toBe(1);
  });

  it("detects chains in offline mode", async () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://old.com/b", statusCode: 301 },
      { source: "https://old.com/b", destination: "https://new.com/c", statusCode: 301 },
    ];
    const analysis = await analyzeRedirects(pairs, false);
    expect(analysis.summary.chain).toBeGreaterThanOrEqual(1);
  });

  it("detects loops in offline mode", async () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://old.com/b", statusCode: 301 },
      { source: "https://old.com/b", destination: "https://old.com/a", statusCode: 301 },
    ];
    const analysis = await analyzeRedirects(pairs, false);
    expect(analysis.summary.loop).toBeGreaterThanOrEqual(1);
  });

  it("builds correct summary counts", async () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://new.com/a", statusCode: 301 },
      { source: "https://old.com/b", destination: "https://new.com/b", statusCode: 301 },
      { source: "https://old.com/c", destination: "https://old.com/d", statusCode: 301 },
      { source: "https://old.com/d", destination: "https://new.com/e", statusCode: 301 },
    ];
    const analysis = await analyzeRedirects(pairs, false);
    expect(analysis.summary.total).toBe(4);
    expect(analysis.summary.untested + analysis.summary.chain + analysis.summary.loop).toBe(4);
  });
});

/* ================================================================== */
/*  generateVercelConfig                                               */
/* ================================================================== */
describe("generateVercelConfig", () => {
  it("generates valid JSON with redirects array", () => {
    const pairs = [
      { source: "https://old.com/blog/post-1", destination: "https://old.com/articles/post-1", statusCode: 301 },
    ];
    const config = generateVercelConfig(pairs);
    const parsed = JSON.parse(config);
    expect(parsed.redirects).toBeDefined();
    expect(parsed.redirects).toHaveLength(1);
    expect(parsed.redirects[0].source).toBe("/blog/post-1");
    expect(parsed.redirects[0].destination).toBe("/articles/post-1");
    expect(parsed.redirects[0].statusCode).toBe(301);
  });

  it("uses full URL for cross-domain redirects", () => {
    const pairs = [
      { source: "https://old.com/page", destination: "https://new.com/page", statusCode: 301 },
    ];
    const config = generateVercelConfig(pairs);
    const parsed = JSON.parse(config);
    expect(parsed.redirects[0].destination).toBe("https://new.com/page");
  });

  it("handles multiple redirects", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://old.com/b", statusCode: 301 },
      { source: "https://old.com/c", destination: "https://old.com/d", statusCode: 302 },
    ];
    const config = generateVercelConfig(pairs);
    const parsed = JSON.parse(config);
    expect(parsed.redirects).toHaveLength(2);
    expect(parsed.redirects[1].statusCode).toBe(302);
  });

  it("handles path-only source URLs", () => {
    const pairs = [
      { source: "/old-page", destination: "/new-page", statusCode: 301 },
    ];
    const config = generateVercelConfig(pairs);
    const parsed = JSON.parse(config);
    expect(parsed.redirects[0].source).toBe("/old-page");
    expect(parsed.redirects[0].destination).toBe("/new-page");
  });
});

/* ================================================================== */
/*  generateNetlifyRedirects                                           */
/* ================================================================== */
describe("generateNetlifyRedirects", () => {
  it("generates _redirects format with header comment", () => {
    const pairs = [
      { source: "https://old.com/blog", destination: "https://old.com/articles", statusCode: 301 },
    ];
    const content = generateNetlifyRedirects(pairs);
    expect(content).toContain("# Redirect rules generated by AuditLens");
    expect(content).toContain("/blog");
    expect(content).toContain("/articles");
    expect(content).toContain("301");
  });

  it("uses full URL for cross-domain destinations", () => {
    const pairs = [
      { source: "https://old.com/page", destination: "https://new.com/page", statusCode: 301 },
    ];
    const content = generateNetlifyRedirects(pairs);
    expect(content).toContain("https://new.com/page");
  });

  it("handles multiple redirects", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://old.com/b", statusCode: 301 },
      { source: "https://old.com/c", destination: "https://old.com/d", statusCode: 302 },
    ];
    const content = generateNetlifyRedirects(pairs);
    const lines = content.split("\n").filter(l => l.trim() && !l.startsWith("#"));
    expect(lines).toHaveLength(2);
  });

  it("defaults to 301 status code", () => {
    const pairs = [
      { source: "https://old.com/a", destination: "https://old.com/b" } as any,
    ];
    const content = generateNetlifyRedirects(pairs);
    expect(content).toContain("301");
  });
});
