/**
 * Tests for the Bulk Audit client-side filter logic.
 * These tests validate the ISSUE_FILTERS preset definitions and the
 * filtering algorithm used in BulkAudit.tsx's sortedPages useMemo.
 */
import { describe, expect, it } from "vitest";

// ── Mirror the types and constants from BulkAudit.tsx ──────────────────────

interface BulkPageIssue {
  name: string;
  status: "warning" | "fail";
  score: number;
  message: string;
}

interface BulkPageResult {
  url: string;
  overallScore: number;
  grade: string;
  passed: number;
  warnings: number;
  failed: number;
  totalChecks: number;
  fetchedAt: string;
  issues: BulkPageIssue[];
  error?: string;
}

const ISSUE_FILTERS: { label: string; checkNames: string[]; severity: "fail" | "any" }[] = [
  { label: "Missing Title",       checkNames: ["Title Tag"],                         severity: "fail" },
  { label: "Bad Title",           checkNames: ["Title Tag"],                         severity: "any" },
  { label: "Missing Description", checkNames: ["Meta Description"],                  severity: "fail" },
  { label: "No Schema",           checkNames: ["Schema / JSON-LD"],                  severity: "fail" },
  { label: "Missing H1",          checkNames: ["H1 Tag"],                            severity: "fail" },
  { label: "No Canonical",        checkNames: ["Canonical Tag"],                     severity: "fail" },
  { label: "Missing Alt Text",    checkNames: ["Image Alt Text", "Image Alt Quality"], severity: "any" },
  { label: "No Open Graph",       checkNames: ["Open Graph Tags"],                   severity: "fail" },
  { label: "Heading Issues",      checkNames: ["Heading Hierarchy"],                 severity: "any" },
  { label: "Low Word Count",      checkNames: ["Word Count"],                        severity: "any" },
  { label: "Broken Links",        checkNames: ["Broken Links"],                      severity: "any" },
  { label: "No Twitter Card",     checkNames: ["Twitter Card Tags"],                 severity: "fail" },
  { label: "URL Issues",          checkNames: ["URL Structure"],                     severity: "any" },
  { label: "No HTTPS",            checkNames: ["HTTPS"],                             severity: "fail" },
  { label: "Slow Page",           checkNames: ["Page Speed Estimate"],               severity: "any" },
];

/** Mirrors the filter logic from BulkAudit.tsx sortedPages useMemo */
function applyIssueFilters(pages: BulkPageResult[], activeFilters: string[]): BulkPageResult[] {
  if (activeFilters.length === 0) return pages;
  return pages.filter((page) =>
    activeFilters.every((filterLabel) => {
      const preset = ISSUE_FILTERS.find((f) => f.label === filterLabel);
      if (!preset) return true;
      return page.issues.some(
        (issue) =>
          preset.checkNames.includes(issue.name) &&
          (preset.severity === "any" || issue.status === "fail")
      );
    })
  );
}

function applyGradeFilter(pages: BulkPageResult[], grade: string): BulkPageResult[] {
  if (grade === "all") return pages;
  return pages.filter((p) => p.grade === grade);
}

function applyUrlSearch(pages: BulkPageResult[], query: string): BulkPageResult[] {
  if (!query.trim()) return pages;
  const q = query.trim().toLowerCase();
  return pages.filter((p) => p.url.toLowerCase().includes(q));
}

// ── Fixtures ────────────────────────────────────────────────────────────────

function makePage(url: string, issues: BulkPageIssue[], grade = "B"): BulkPageResult {
  return {
    url,
    overallScore: 70,
    grade,
    passed: 18,
    warnings: issues.filter((i) => i.status === "warning").length,
    failed: issues.filter((i) => i.status === "fail").length,
    totalChecks: 24,
    fetchedAt: new Date().toISOString(),
    issues,
  };
}

const pageWithMissingTitle = makePage("https://example.com/no-title", [
  { name: "Title Tag", status: "fail", score: 0, message: "Missing title tag" },
]);

const pageWithBadTitle = makePage("https://example.com/bad-title", [
  { name: "Title Tag", status: "warning", score: 50, message: "Title too short" },
]);

const pageWithNoSchema = makePage("https://example.com/no-schema", [
  { name: "Schema / JSON-LD", status: "fail", score: 0, message: "No structured data found" },
]);

const pageWithMissingH1 = makePage("https://example.com/no-h1", [
  { name: "H1 Tag", status: "fail", score: 0, message: "No H1 tag found" },
]);

const pageWithAltIssues = makePage("https://example.com/alt-issues", [
  { name: "Image Alt Text", status: "warning", score: 40, message: "3 images missing alt" },
]);

const pageWithMultipleIssues = makePage("https://example.com/multi", [
  { name: "Title Tag", status: "fail", score: 0, message: "Missing title" },
  { name: "Schema / JSON-LD", status: "fail", score: 0, message: "No schema" },
  { name: "H1 Tag", status: "fail", score: 0, message: "No H1" },
]);

const cleanPage = makePage("https://example.com/clean", [], "A+");

const allPages = [
  pageWithMissingTitle,
  pageWithBadTitle,
  pageWithNoSchema,
  pageWithMissingH1,
  pageWithAltIssues,
  pageWithMultipleIssues,
  cleanPage,
];

// ── Tests ───────────────────────────────────────────────────────────────────

describe("ISSUE_FILTERS definitions", () => {
  it("has 15 filter presets", () => {
    expect(ISSUE_FILTERS).toHaveLength(15);
  });

  it("all presets have non-empty label and checkNames", () => {
    for (const f of ISSUE_FILTERS) {
      expect(f.label.length).toBeGreaterThan(0);
      expect(f.checkNames.length).toBeGreaterThan(0);
      expect(["fail", "any"]).toContain(f.severity);
    }
  });

  it("has no duplicate labels", () => {
    const labels = ISSUE_FILTERS.map((f) => f.label);
    const unique = new Set(labels);
    expect(unique.size).toBe(labels.length);
  });
});

describe("applyIssueFilters — single filter", () => {
  it("returns all pages when no filters are active", () => {
    expect(applyIssueFilters(allPages, [])).toHaveLength(allPages.length);
  });

  it("filters pages with missing title (fail only)", () => {
    const result = applyIssueFilters(allPages, ["Missing Title"]);
    // Should include pages where Title Tag has status=fail
    expect(result.map((p) => p.url)).toContain("https://example.com/no-title");
    expect(result.map((p) => p.url)).toContain("https://example.com/multi");
    // Should NOT include page with warning-only title
    expect(result.map((p) => p.url)).not.toContain("https://example.com/bad-title");
    // Should NOT include clean page
    expect(result.map((p) => p.url)).not.toContain("https://example.com/clean");
  });

  it("filters pages with bad title (any severity — includes warnings)", () => {
    const result = applyIssueFilters(allPages, ["Bad Title"]);
    // Should include both fail and warning title issues
    expect(result.map((p) => p.url)).toContain("https://example.com/no-title");
    expect(result.map((p) => p.url)).toContain("https://example.com/bad-title");
    expect(result.map((p) => p.url)).toContain("https://example.com/multi");
  });

  it("filters pages with no schema", () => {
    const result = applyIssueFilters(allPages, ["No Schema"]);
    expect(result.map((p) => p.url)).toContain("https://example.com/no-schema");
    expect(result.map((p) => p.url)).toContain("https://example.com/multi");
    expect(result.map((p) => p.url)).not.toContain("https://example.com/no-title");
  });

  it("filters pages with missing H1", () => {
    const result = applyIssueFilters(allPages, ["Missing H1"]);
    expect(result.map((p) => p.url)).toContain("https://example.com/no-h1");
    expect(result.map((p) => p.url)).toContain("https://example.com/multi");
    expect(result.map((p) => p.url)).not.toContain("https://example.com/no-schema");
  });

  it("filters pages with alt text issues (any severity)", () => {
    const result = applyIssueFilters(allPages, ["Missing Alt Text"]);
    expect(result.map((p) => p.url)).toContain("https://example.com/alt-issues");
    expect(result.map((p) => p.url)).not.toContain("https://example.com/clean");
  });

  it("returns empty array when no pages match", () => {
    const result = applyIssueFilters(allPages, ["No HTTPS"]);
    expect(result).toHaveLength(0);
  });
});

describe("applyIssueFilters — multiple filters (AND logic)", () => {
  it("applies AND logic: page must match ALL active filters", () => {
    // Only pageWithMultipleIssues has both Missing Title AND No Schema AND Missing H1
    const result = applyIssueFilters(allPages, ["Missing Title", "No Schema", "Missing H1"]);
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/multi");
  });

  it("returns empty when no page satisfies all filters simultaneously", () => {
    // No page has both Missing Title (fail) AND Missing Alt Text
    const result = applyIssueFilters(allPages, ["Missing Title", "Missing Alt Text"]);
    expect(result).toHaveLength(0);
  });
});

describe("applyGradeFilter", () => {
  it("returns all pages for grade=all", () => {
    expect(applyGradeFilter(allPages, "all")).toHaveLength(allPages.length);
  });

  it("filters to only A+ pages", () => {
    const result = applyGradeFilter(allPages, "A+");
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/clean");
  });

  it("returns empty for a grade with no matches", () => {
    expect(applyGradeFilter(allPages, "F")).toHaveLength(0);
  });
});

describe("applyUrlSearch", () => {
  it("returns all pages for empty query", () => {
    expect(applyUrlSearch(allPages, "")).toHaveLength(allPages.length);
    expect(applyUrlSearch(allPages, "   ")).toHaveLength(allPages.length);
  });

  it("filters pages by URL substring (case-insensitive)", () => {
    const result = applyUrlSearch(allPages, "no-schema");
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/no-schema");
  });

  it("matches partial URL fragments", () => {
    const result = applyUrlSearch(allPages, "example.com");
    expect(result).toHaveLength(allPages.length);
  });

  it("is case-insensitive", () => {
    const result = applyUrlSearch(allPages, "NO-TITLE");
    expect(result.map((p) => p.url)).toContain("https://example.com/no-title");
  });

  it("returns empty for a non-matching query", () => {
    expect(applyUrlSearch(allPages, "notfound.xyz")).toHaveLength(0);
  });
});

describe("combined filters", () => {
  it("applies grade + issue filters together", () => {
    // Grade B + Missing Title → only pageWithMissingTitle (grade B) and pageWithMultipleIssues (grade B)
    const gradeFiltered = applyGradeFilter(allPages, "B");
    const result = applyIssueFilters(gradeFiltered, ["Missing Title"]);
    expect(result.every((p) => p.grade === "B")).toBe(true);
    expect(result.every((p) => p.issues.some((i) => i.name === "Title Tag" && i.status === "fail"))).toBe(true);
  });

  it("applies URL search + issue filters together", () => {
    const urlFiltered = applyUrlSearch(allPages, "multi");
    const result = applyIssueFilters(urlFiltered, ["No Schema"]);
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/multi");
  });
});
