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

// ── Date filter helpers (mirrors BulkAudit.tsx sortedPages logic) ────────────

interface BulkPageResultWithDate extends BulkPageResult {
  contentDate?: string;
}

function applyDateFilter(
  pages: BulkPageResultWithDate[],
  dateFrom: string,
  dateTo: string,
  noDateFilter: boolean
): BulkPageResultWithDate[] {
  if (noDateFilter) {
    return pages.filter((p) => !p.contentDate);
  }
  let result = [...pages];
  if (dateFrom) {
    const from = new Date(dateFrom).getTime();
    result = result.filter((p) => p.contentDate && new Date(p.contentDate).getTime() >= from);
  }
  if (dateTo) {
    const to = new Date(dateTo).getTime() + 86400000 - 1;
    result = result.filter((p) => p.contentDate && new Date(p.contentDate).getTime() <= to);
  }
  return result;
}

// ── Date filter fixtures ─────────────────────────────────────────────────────

function makePageWithDate(url: string, contentDate?: string): BulkPageResultWithDate {
  return {
    url,
    overallScore: 80,
    grade: "A",
    passed: 20,
    warnings: 0,
    failed: 0,
    totalChecks: 24,
    fetchedAt: new Date().toISOString(),
    issues: [],
    contentDate,
  };
}

const pageOld2022 = makePageWithDate("https://example.com/old-2022", "2022-03-15T00:00:00.000Z");
const pageMid2023 = makePageWithDate("https://example.com/mid-2023", "2023-07-01T00:00:00.000Z");
const pageNew2024 = makePageWithDate("https://example.com/new-2024", "2024-11-20T00:00:00.000Z");
const pageNoDate  = makePageWithDate("https://example.com/no-date", undefined);

const datedPages = [pageOld2022, pageMid2023, pageNew2024, pageNoDate];

// ── Date filter tests ────────────────────────────────────────────────────────

describe("applyDateFilter — no filter active", () => {
  it("returns all pages when no date filter is set", () => {
    expect(applyDateFilter(datedPages, "", "", false)).toHaveLength(4);
  });
});

describe("applyDateFilter — noDateFilter chip", () => {
  it("returns only pages without a contentDate", () => {
    const result = applyDateFilter(datedPages, "", "", true);
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/no-date");
  });

  it("noDateFilter excludes pages with a contentDate", () => {
    const result = applyDateFilter(datedPages, "", "", true);
    expect(result.every((p) => !p.contentDate)).toBe(true);
  });
});

describe("applyDateFilter — dateFrom only", () => {
  it("returns pages on or after the from date", () => {
    const result = applyDateFilter(datedPages, "2023-01-01", "", false);
    const urls = result.map((p) => p.url);
    expect(urls).toContain("https://example.com/mid-2023");
    expect(urls).toContain("https://example.com/new-2024");
    expect(urls).not.toContain("https://example.com/old-2022");
    expect(urls).not.toContain("https://example.com/no-date");
  });

  it("includes pages exactly on the from date", () => {
    const result = applyDateFilter(datedPages, "2022-03-15", "", false);
    expect(result.map((p) => p.url)).toContain("https://example.com/old-2022");
  });
});

describe("applyDateFilter — dateTo only", () => {
  it("returns pages on or before the to date (inclusive full day)", () => {
    const result = applyDateFilter(datedPages, "", "2023-12-31", false);
    const urls = result.map((p) => p.url);
    expect(urls).toContain("https://example.com/old-2022");
    expect(urls).toContain("https://example.com/mid-2023");
    expect(urls).not.toContain("https://example.com/new-2024");
    expect(urls).not.toContain("https://example.com/no-date");
  });
});

describe("applyDateFilter — dateFrom + dateTo range", () => {
  it("returns only pages within the date range", () => {
    const result = applyDateFilter(datedPages, "2023-01-01", "2023-12-31", false);
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/mid-2023");
  });

  it("returns empty when no pages fall in the range", () => {
    const result = applyDateFilter(datedPages, "2020-01-01", "2021-12-31", false);
    expect(result).toHaveLength(0);
  });

  it("returns all dated pages when range spans all dates", () => {
    const result = applyDateFilter(datedPages, "2020-01-01", "2025-12-31", false);
    // pageNoDate has no contentDate so it's excluded even with a wide range
    expect(result).toHaveLength(3);
    expect(result.map((p) => p.url)).not.toContain("https://example.com/no-date");
  });
});

describe("applyDateFilter — combined with issue filters", () => {
  it("date filter and issue filter can be chained", () => {
    const pageWithIssueAndDate: BulkPageResultWithDate = {
      ...makePageWithDate("https://example.com/issue-and-date", "2023-05-10T00:00:00.000Z"),
      issues: [{ name: "Title Tag", status: "fail", score: 0, message: "Missing title" }],
    };
    const pages = [...datedPages, pageWithIssueAndDate];
    // First apply date filter (2023 range), then issue filter
    const dateFiltered = applyDateFilter(pages, "2023-01-01", "2023-12-31", false);
    const issueFiltered = applyIssueFilters(dateFiltered as BulkPageResult[], ["Missing Title"]);
    expect(issueFiltered).toHaveLength(1);
    expect(issueFiltered[0].url).toBe("https://example.com/issue-and-date");
  });
});

// ── Failed-only filter helper (mirrors BulkAudit.tsx sortedPages logic) ──────

function applyFailedOnlyFilter(pages: BulkPageResult[], onlyFailed: boolean): BulkPageResult[] {
  if (!onlyFailed) return pages;
  return pages.filter((p) => p.failed > 0);
}

// ── Failed-only filter tests ─────────────────────────────────────────────────

describe("applyFailedOnlyFilter", () => {
  it("returns all pages when onlyFailed is false", () => {
    expect(applyFailedOnlyFilter(allPages, false)).toHaveLength(allPages.length);
  });

  it("returns only pages with at least one failed check", () => {
    const result = applyFailedOnlyFilter(allPages, true);
    expect(result.every((p) => p.failed > 0)).toBe(true);
  });

  it("excludes the clean page (failed = 0)", () => {
    const result = applyFailedOnlyFilter(allPages, true);
    expect(result.map((p) => p.url)).not.toContain("https://example.com/clean");
  });

  it("includes pages with failed > 0", () => {
    const result = applyFailedOnlyFilter(allPages, true);
    const urls = result.map((p) => p.url);
    expect(urls).toContain("https://example.com/no-title");
    expect(urls).toContain("https://example.com/no-schema");
    expect(urls).toContain("https://example.com/no-h1");
    expect(urls).toContain("https://example.com/multi");
  });

  it("returns empty array when no pages have failures", () => {
    const nofailPages = allPages.map((p) => ({ ...p, failed: 0 }));
    expect(applyFailedOnlyFilter(nofailPages, true)).toHaveLength(0);
  });

  it("combines with grade filter correctly", () => {
    const gradeFiltered = applyGradeFilter(allPages, "B");
    const result = applyFailedOnlyFilter(gradeFiltered, true);
    expect(result.every((p) => p.grade === "B" && p.failed > 0)).toBe(true);
  });

  it("combines with issue filter correctly", () => {
    const issueFiltered = applyIssueFilters(allPages, ["No Schema"]);
    const result = applyFailedOnlyFilter(issueFiltered, true);
    // All results must have failed > 0 AND have a No Schema issue
    expect(result.every((p) => p.failed > 0)).toBe(true);
    expect(result.every((p) => p.issues.some((i) => i.name === "Schema / JSON-LD"))).toBe(true);
  });
});

// ── Min failed-count filter helper ───────────────────────────────────────────

function applyMinFailedFilter(pages: BulkPageResult[], minFailed: number): BulkPageResult[] {
  if (minFailed <= 0) return pages;
  return pages.filter((p) => p.failed >= minFailed);
}

// ── Min failed-count filter tests ────────────────────────────────────────────

describe("applyMinFailedFilter", () => {
  // Build pages with specific failed counts for testing
  const p0 = { ...cleanPage, url: "https://example.com/f0", failed: 0 };
  const p1 = { ...cleanPage, url: "https://example.com/f1", failed: 1 };
  const p3 = { ...cleanPage, url: "https://example.com/f3", failed: 3 };
  const p5 = { ...cleanPage, url: "https://example.com/f5", failed: 5 };
  const p10 = { ...cleanPage, url: "https://example.com/f10", failed: 10 };
  const countPages = [p0, p1, p3, p5, p10];

  it("returns all pages when minFailed is 0", () => {
    expect(applyMinFailedFilter(countPages, 0)).toHaveLength(5);
  });

  it("returns all pages when minFailed is negative", () => {
    expect(applyMinFailedFilter(countPages, -1)).toHaveLength(5);
  });

  it("filters pages with failed >= 1", () => {
    const result = applyMinFailedFilter(countPages, 1);
    const urls = result.map((p) => p.url);
    expect(urls).not.toContain("https://example.com/f0");
    expect(urls).toContain("https://example.com/f1");
    expect(urls).toContain("https://example.com/f3");
    expect(urls).toContain("https://example.com/f5");
    expect(urls).toContain("https://example.com/f10");
  });

  it("filters pages with failed >= 3", () => {
    const result = applyMinFailedFilter(countPages, 3);
    const urls = result.map((p) => p.url);
    expect(urls).not.toContain("https://example.com/f0");
    expect(urls).not.toContain("https://example.com/f1");
    expect(urls).toContain("https://example.com/f3");
    expect(urls).toContain("https://example.com/f5");
    expect(urls).toContain("https://example.com/f10");
  });

  it("filters pages with failed >= 5", () => {
    const result = applyMinFailedFilter(countPages, 5);
    expect(result).toHaveLength(2);
    const urls = result.map((p) => p.url);
    expect(urls).toContain("https://example.com/f5");
    expect(urls).toContain("https://example.com/f10");
  });

  it("returns empty when minFailed exceeds all pages' failed counts", () => {
    expect(applyMinFailedFilter(countPages, 24)).toHaveLength(0);
  });

  it("includes page with exactly minFailed failures (boundary)", () => {
    const result = applyMinFailedFilter(countPages, 10);
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/f10");
  });

  it("combines with grade filter correctly", () => {
    const gradeFiltered = applyGradeFilter(allPages, "B");
    const result = applyMinFailedFilter(gradeFiltered, 2);
    expect(result.every((p) => p.grade === "B" && p.failed >= 2)).toBe(true);
  });
});

// ── ERR-only filter helper ────────────────────────────────────────────────────

function applyOnlyErrFilter(pages: BulkPageResult[], onlyErr: boolean): BulkPageResult[] {
  if (!onlyErr) return pages;
  return pages.filter((p) => !!p.error);
}

// ── ERR-only filter tests ─────────────────────────────────────────────────────

describe("applyOnlyErrFilter", () => {
  const errPage1: BulkPageResult = { ...cleanPage, url: "https://example.com/err1", error: "fetch failed: 404" };
  const errPage2: BulkPageResult = { ...cleanPage, url: "https://example.com/err2", error: "timeout" };
  const okPage: BulkPageResult = { ...cleanPage, url: "https://example.com/ok" };
  const mixed = [errPage1, okPage, errPage2];

  it("returns all pages when onlyErr is false", () => {
    expect(applyOnlyErrFilter(mixed, false)).toHaveLength(3);
  });

  it("returns only ERR pages when onlyErr is true", () => {
    const result = applyOnlyErrFilter(mixed, true);
    expect(result).toHaveLength(2);
    expect(result.every((p) => !!p.error)).toBe(true);
  });

  it("returns empty when no pages have errors and onlyErr is true", () => {
    expect(applyOnlyErrFilter([okPage], true)).toHaveLength(0);
  });

  it("returns all pages when all pages have errors and onlyErr is true", () => {
    expect(applyOnlyErrFilter([errPage1, errPage2], true)).toHaveLength(2);
  });

  it("does not include pages with empty string error when onlyErr is true", () => {
    const emptyErrPage: BulkPageResult = { ...cleanPage, url: "https://example.com/empty-err", error: "" };
    const result = applyOnlyErrFilter([emptyErrPage, errPage1], true);
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/err1");
  });

  it("combines with URL search filter correctly", () => {
    const urlFiltered = mixed.filter((p) => p.url.includes("err"));
    const result = applyOnlyErrFilter(urlFiltered, true);
    expect(result.every((p) => !!p.error && p.url.includes("err"))).toBe(true);
  });
});
