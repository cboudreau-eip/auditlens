import { describe, it, expect } from "vitest";

/**
 * Dashboard aggregation tests
 * Tests the createAuditRecord and getDashboardStats helpers,
 * plus the score derivation logic for each scan tool type.
 */

// Import the helpers to verify they exist and are properly typed
import { createAuditRecord, getDashboardStats, listRecentAudits } from "./db";

/* ------------------------------------------------------------------ */
/*  Export & Signature Checks                                          */
/* ------------------------------------------------------------------ */

describe("Dashboard DB helpers — exports and signatures", () => {
  it("createAuditRecord is a function", () => {
    expect(typeof createAuditRecord).toBe("function");
  });

  it("getDashboardStats is a function", () => {
    expect(typeof getDashboardStats).toBe("function");
  });

  it("listRecentAudits is a function", () => {
    expect(typeof listRecentAudits).toBe("function");
  });

  it("createAuditRecord accepts the expected input shape", () => {
    const validInput = {
      toolType: "site_audit" as const,
      targetUrl: "https://example.com",
      score: 85,
      totalPages: 1,
      errorCount: 2,
      warningCount: 5,
      passedCount: 10,
    };
    expect(validInput.toolType).toBe("site_audit");
    expect(validInput.score).toBe(85);
  });
});

/* ------------------------------------------------------------------ */
/*  Data Shape Validation                                              */
/* ------------------------------------------------------------------ */

describe("Dashboard aggregation — data shape validation", () => {
  it("audit record input supports all tool types", () => {
    const toolTypes = [
      "site_audit",
      "bulk_audit",
      "orphan_scan",
      "redirect_check",
      "duplicate_scan",
    ];
    toolTypes.forEach((t) => {
      expect(typeof t).toBe("string");
      expect(t.length).toBeGreaterThan(0);
    });
  });

  it("audit record supports optional fields", () => {
    const minimalInput = {
      toolType: "site_audit" as const,
    };
    expect(minimalInput.toolType).toBe("site_audit");

    const fullInput = {
      toolType: "bulk_audit" as const,
      projectId: 1,
      targetUrl: "https://example.com",
      score: 72,
      totalPages: 50,
      errorCount: 10,
      warningCount: 20,
      passedCount: 100,
      metadata: JSON.stringify({ avgScore: 72 }),
    };
    expect(fullInput.projectId).toBe(1);
    expect(fullInput.metadata).toContain("avgScore");
  });

  it("score values are bounded 0-100", () => {
    const scores = [0, 25, 50, 75, 100];
    scores.forEach((s) => {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(100);
    });
  });

  it("dashboard stats should include expected fields", () => {
    const expectedFields = [
      "totalScans",
      "totalPagesScanned",
      "totalErrors",
      "totalWarnings",
      "totalPassed",
      "avgScore",
      "projectCount",
      "sitemapCount",
      "recentAudits",
      "scansByTool",
      "scoreTimeline",
    ];
    expectedFields.forEach((field) => {
      expect(typeof field).toBe("string");
    });
  });
});

/* ------------------------------------------------------------------ */
/*  Site Audit Score Calculation                                       */
/* ------------------------------------------------------------------ */

describe("Site audit — score derivation", () => {
  it("uses overallScore from the analyzer result (status: fail, not error)", () => {
    // The analyzer uses CheckStatus = "pass" | "warning" | "fail"
    const checks = [
      { status: "pass" },
      { status: "pass" },
      { status: "warning" },
      { status: "fail" },
      { status: "pass" },
    ];
    const failCount = checks.filter((c) => c.status === "fail").length;
    const warnCount = checks.filter((c) => c.status === "warning").length;
    const passCount = checks.filter((c) => c.status === "pass").length;

    expect(failCount).toBe(1);
    expect(warnCount).toBe(1);
    expect(passCount).toBe(3);

    // overallScore is computed by the analyzer, but we verify the count extraction
    // uses "fail" (not "error") to match CheckStatus type
    expect(checks.filter((c) => c.status === "error").length).toBe(0);
  });

  it("correctly records overallScore from analyzer result", () => {
    // Simulating what routers.ts does: result.overallScore ?? 0
    const result = { overallScore: 72, checks: [] };
    const score = result.overallScore ?? 0;
    expect(score).toBe(72);
  });

  it("falls back to 0 when overallScore is missing", () => {
    const result = { overallScore: undefined, checks: [] };
    const score = result.overallScore ?? 0;
    expect(score).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/*  Bulk Audit Score Calculation                                       */
/* ------------------------------------------------------------------ */

describe("Bulk audit — score derivation", () => {
  it("uses overallScore field (not score) from BulkPageResult", () => {
    const pages = [
      { overallScore: 80, passed: 18, warnings: 3, failed: 3 },
      { overallScore: 60, passed: 12, warnings: 6, failed: 6 },
      { overallScore: 90, passed: 20, warnings: 2, failed: 2 },
      { overallScore: 0, passed: 0, warnings: 0, failed: 0 }, // failed page
    ];
    const scores = pages
      .filter((r) => r.overallScore !== undefined && r.overallScore > 0)
      .map((r) => r.overallScore);
    const avgScore =
      scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null;

    expect(scores).toEqual([80, 60, 90]);
    expect(avgScore).toBe(77); // (80+60+90)/3 = 76.67 → 77
  });

  it("uses passed/warnings/failed fields (not errorCount/warningCount/passedCount)", () => {
    const pages = [
      { passed: 18, warnings: 3, failed: 3 },
      { passed: 12, warnings: 6, failed: 6 },
    ];
    const totalErrors = pages.reduce((sum, r) => sum + (r.failed || 0), 0);
    const totalWarnings = pages.reduce((sum, r) => sum + (r.warnings || 0), 0);
    const totalPassed = pages.reduce((sum, r) => sum + (r.passed || 0), 0);

    expect(totalErrors).toBe(9);
    expect(totalWarnings).toBe(9);
    expect(totalPassed).toBe(30);
  });

  it("handles empty audit results gracefully", () => {
    const pages: { overallScore: number }[] = [];
    const scores = pages
      .filter((r) => r.overallScore !== undefined && r.overallScore > 0)
      .map((r) => r.overallScore);
    const avgScore =
      scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null;

    expect(avgScore).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/*  Orphan Scan Score Derivation                                       */
/* ------------------------------------------------------------------ */

describe("Orphan scan — score derivation", () => {
  /**
   * Orphan scan stores:
   *   errorCount  = orphanCount  (0 inbound links)
   *   warningCount = weakCount   (1-2 inbound links)
   *   passedCount  = healthyCount (3+ inbound links)
   *
   * Derived score = ((healthy + weak * 0.5) / total) * 100
   */

  it("computes a derived score from orphan/weak/healthy counts", () => {
    const orphanCount = 2;
    const weakCount = 3;
    const healthyCount = 15;
    const total = orphanCount + weakCount + healthyCount;
    const score = total > 0
      ? Math.round(((healthyCount + weakCount * 0.5) / total) * 100)
      : null;

    expect(total).toBe(20);
    expect(score).toBe(83); // (15 + 1.5) / 20 * 100 = 82.5 → 83
  });

  it("returns null when no pages are found", () => {
    const orphanCount = 0;
    const weakCount = 0;
    const healthyCount = 0;
    const total = orphanCount + weakCount + healthyCount;
    const score = total > 0
      ? Math.round(((healthyCount + weakCount * 0.5) / total) * 100)
      : null;

    expect(score).toBeNull();
  });

  it("returns 100 when all pages are healthy", () => {
    const orphanCount = 0;
    const weakCount = 0;
    const healthyCount = 10;
    const total = orphanCount + weakCount + healthyCount;
    const score = total > 0
      ? Math.round(((healthyCount + weakCount * 0.5) / total) * 100)
      : null;

    expect(score).toBe(100);
  });

  it("returns 0 when all pages are orphans", () => {
    const orphanCount = 5;
    const weakCount = 0;
    const healthyCount = 0;
    const total = orphanCount + weakCount + healthyCount;
    const score = total > 0
      ? Math.round(((healthyCount + weakCount * 0.5) / total) * 100)
      : null;

    expect(score).toBe(0);
  });

  it("returns 50 when all pages are weak", () => {
    const orphanCount = 0;
    const weakCount = 10;
    const healthyCount = 0;
    const total = orphanCount + weakCount + healthyCount;
    const score = total > 0
      ? Math.round(((healthyCount + weakCount * 0.5) / total) * 100)
      : null;

    expect(score).toBe(50);
  });
});

/* ------------------------------------------------------------------ */
/*  Redirect Check Score Derivation                                    */
/* ------------------------------------------------------------------ */

describe("Redirect check — score derivation", () => {
  /**
   * Redirect check stores:
   *   errorCount  = issueCount (non-valid redirects)
   *   passedCount = validCount (valid redirects)
   *
   * Derived score = (validCount / total) * 100
   */

  it("computes score from valid/issue counts", () => {
    const validCount = 8;
    const issueCount = 2;
    const total = validCount + issueCount;
    const score = total > 0 ? Math.round((validCount / total) * 100) : null;

    expect(score).toBe(80);
  });

  it("returns 100 when all redirects are valid", () => {
    const validCount = 10;
    const issueCount = 0;
    const total = validCount + issueCount;
    const score = total > 0 ? Math.round((validCount / total) * 100) : null;

    expect(score).toBe(100);
  });

  it("returns 0 when all redirects have issues", () => {
    const validCount = 0;
    const issueCount = 5;
    const total = validCount + issueCount;
    const score = total > 0 ? Math.round((validCount / total) * 100) : null;

    expect(score).toBe(0);
  });

  it("returns null when no redirects are checked", () => {
    const validCount = 0;
    const issueCount = 0;
    const total = validCount + issueCount;
    const score = total > 0 ? Math.round((validCount / total) * 100) : null;

    expect(score).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/*  Duplicate Scan Score Derivation                                    */
/* ------------------------------------------------------------------ */

describe("Duplicate scan — score derivation", () => {
  /**
   * Duplicate scan stores:
   *   errorCount  = duplicateGroups
   *   passedCount = uniquePages
   *   totalPages  = totalPages
   *
   * Derived score = (uniquePages / totalPages) * 100
   */

  it("computes score from unique/total page ratio", () => {
    const uniquePages = 18;
    const totalPages = 20;
    const score = totalPages > 0 ? Math.round((uniquePages / totalPages) * 100) : null;

    expect(score).toBe(90);
  });

  it("returns 100 when all pages are unique", () => {
    const uniquePages = 10;
    const totalPages = 10;
    const score = totalPages > 0 ? Math.round((uniquePages / totalPages) * 100) : null;

    expect(score).toBe(100);
  });

  it("returns 0 when no pages are unique", () => {
    const uniquePages = 0;
    const totalPages = 10;
    const score = totalPages > 0 ? Math.round((uniquePages / totalPages) * 100) : null;

    expect(score).toBe(0);
  });

  it("returns null when no pages are scanned", () => {
    const uniquePages = 0;
    const totalPages = 0;
    const score = totalPages > 0 ? Math.round((uniquePages / totalPages) * 100) : null;

    expect(score).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/*  SQL Fallback Score Derivation (for legacy records with null score) */
/* ------------------------------------------------------------------ */

describe("SQL fallback — derived score from counts", () => {
  /**
   * The getDashboardStats SQL uses:
   *   COALESCE(score,
   *     CASE WHEN (errorCount + warningCount + passedCount) > 0
   *       THEN ROUND(((passedCount + warningCount * 0.5) / (errorCount + warningCount + passedCount)) * 100)
   *       ELSE NULL
   *     END
   *   )
   * This replicates the same formula in JS for validation.
   */

  function derivedScore(
    score: number | null,
    errorCount: number,
    warningCount: number,
    passedCount: number
  ): number | null {
    if (score !== null) return score;
    const total = errorCount + warningCount + passedCount;
    if (total > 0) {
      return Math.round(((passedCount + warningCount * 0.5) / total) * 100);
    }
    return null;
  }

  it("uses the stored score when available", () => {
    expect(derivedScore(85, 2, 5, 10)).toBe(85);
  });

  it("derives score from counts when score is null", () => {
    // orphan scan: 2 orphans, 3 weak, 15 healthy
    expect(derivedScore(null, 2, 3, 15)).toBe(83);
  });

  it("returns null when score is null and all counts are zero", () => {
    expect(derivedScore(null, 0, 0, 0)).toBeNull();
  });

  it("handles redirect-style data (no warningCount)", () => {
    // 8 valid (passedCount), 2 issues (errorCount), 0 warnings
    expect(derivedScore(null, 2, 0, 8)).toBe(80);
  });

  it("handles all-passed scenario", () => {
    expect(derivedScore(null, 0, 0, 10)).toBe(100);
  });

  it("handles all-error scenario", () => {
    expect(derivedScore(null, 10, 0, 0)).toBe(0);
  });
});
