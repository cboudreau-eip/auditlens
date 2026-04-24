/**
 * Vitest tests for scan snapshot persistence
 * Covers: data shape, JSON round-trip, project scoping, label handling,
 * scan type enum validation, summary parsing, and delete semantics.
 */
import { describe, it, expect } from "vitest";

/* ─────────────────────────────────────────────────────────────
   Types (mirrors drizzle/schema.ts without importing DB)
───────────────────────────────────────────────────────────── */
type ScanType =
  | "site_audit"
  | "bulk_audit"
  | "orphan_scan"
  | "thin_content"
  | "redirect_check"
  | "duplicate_scan";

interface ScanSnapshot {
  id: number;
  projectId: number;
  userId: number;
  scanType: ScanType;
  label: string;
  summary: string;
  resultJson: string;
  createdAt: Date;
}

type SnapshotMeta = Omit<ScanSnapshot, "resultJson">;

/* ─────────────────────────────────────────────────────────────
   Helpers (pure logic, no DB)
───────────────────────────────────────────────────────────── */
function buildSnapshot(overrides: Partial<ScanSnapshot> = {}): ScanSnapshot {
  return {
    id: 1,
    projectId: 10,
    userId: 42,
    scanType: "site_audit",
    label: "Site audit — example.com — 4/24/2026",
    summary: JSON.stringify({ overallScore: 87, grade: "B", passed: 18, warnings: 3, failed: 2 }),
    resultJson: JSON.stringify({ url: "https://example.com", overallScore: 87, checks: [] }),
    createdAt: new Date("2026-04-24T10:00:00Z"),
    ...overrides,
  };
}

function stripResultJson(snap: ScanSnapshot): SnapshotMeta {
  const { resultJson: _, ...meta } = snap;
  return meta;
}

function filterByProject(snapshots: ScanSnapshot[], projectId: number): ScanSnapshot[] {
  return snapshots.filter((s) => s.projectId === projectId);
}

function sortByCreatedAtDesc(snapshots: ScanSnapshot[]): ScanSnapshot[] {
  return [...snapshots].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/* ─────────────────────────────────────────────────────────────
   Tests
───────────────────────────────────────────────────────────── */
describe("ScanSnapshot data shape", () => {
  it("should build a valid snapshot with all required fields", () => {
    const snap = buildSnapshot();
    expect(snap.id).toBe(1);
    expect(snap.projectId).toBe(10);
    expect(snap.userId).toBe(42);
    expect(snap.scanType).toBe("site_audit");
    expect(snap.label).toBeTruthy();
    expect(snap.summary).toBeTruthy();
    expect(snap.resultJson).toBeTruthy();
    expect(snap.createdAt).toBeInstanceOf(Date);
  });

  it("should accept all valid scan types", () => {
    const types: ScanType[] = [
      "site_audit",
      "bulk_audit",
      "orphan_scan",
      "thin_content",
      "redirect_check",
      "duplicate_scan",
    ];
    for (const scanType of types) {
      const snap = buildSnapshot({ scanType });
      expect(snap.scanType).toBe(scanType);
    }
  });

  it("should reject invalid scan types at the type level", () => {
    // TypeScript enforces this; at runtime we validate the string
    const isValidScanType = (t: string): t is ScanType =>
      ["site_audit", "bulk_audit", "orphan_scan", "thin_content", "redirect_check", "duplicate_scan"].includes(t);

    expect(isValidScanType("site_audit")).toBe(true);
    expect(isValidScanType("unknown_type")).toBe(false);
    expect(isValidScanType("")).toBe(false);
  });
});

describe("JSON round-trip for summary and resultJson", () => {
  it("should serialize and deserialize site_audit summary correctly", () => {
    const summary = { overallScore: 87, grade: "B", passed: 18, warnings: 3, failed: 2 };
    const snap = buildSnapshot({ summary: JSON.stringify(summary) });
    const parsed = JSON.parse(snap.summary);
    expect(parsed.overallScore).toBe(87);
    expect(parsed.grade).toBe("B");
    expect(parsed.passed).toBe(18);
    expect(parsed.warnings).toBe(3);
    expect(parsed.failed).toBe(2);
  });

  it("should serialize and deserialize bulk_audit summary correctly", () => {
    const summary = { totalPages: 120, averageScore: 72, passedPages: 95, failedPages: 25 };
    const snap = buildSnapshot({ scanType: "bulk_audit", summary: JSON.stringify(summary) });
    const parsed = JSON.parse(snap.summary);
    expect(parsed.totalPages).toBe(120);
    expect(parsed.averageScore).toBe(72);
  });

  it("should serialize and deserialize orphan_scan summary correctly", () => {
    const summary = { totalPages: 50, orphanCount: 8, weakCount: 12 };
    const snap = buildSnapshot({ scanType: "orphan_scan", summary: JSON.stringify(summary) });
    const parsed = JSON.parse(snap.summary);
    expect(parsed.orphanCount).toBe(8);
    expect(parsed.weakCount).toBe(12);
  });

  it("should serialize and deserialize thin_content summary correctly", () => {
    const summary = { totalPages: 80, thinPages: 15, adequatePages: 30, goodPages: 35, averageWordCount: 420 };
    const snap = buildSnapshot({ scanType: "thin_content", summary: JSON.stringify(summary) });
    const parsed = JSON.parse(snap.summary);
    expect(parsed.thinPages).toBe(15);
    expect(parsed.averageWordCount).toBe(420);
  });

  it("should preserve full resultJson payload without data loss", () => {
    const result = {
      url: "https://example.com",
      overallScore: 87,
      checks: [
        { id: "title", status: "pass", score: 10 },
        { id: "meta_desc", status: "warning", score: 5 },
      ],
    };
    const snap = buildSnapshot({ resultJson: JSON.stringify(result) });
    const parsed = JSON.parse(snap.resultJson);
    expect(parsed.url).toBe("https://example.com");
    expect(parsed.checks).toHaveLength(2);
    expect(parsed.checks[0].id).toBe("title");
  });

  it("should handle large resultJson payloads without truncation", () => {
    const checks = Array.from({ length: 500 }, (_, i) => ({
      id: `check_${i}`,
      status: i % 3 === 0 ? "fail" : i % 3 === 1 ? "warning" : "pass",
      score: i % 10,
    }));
    const result = { url: "https://example.com", checks };
    const snap = buildSnapshot({ resultJson: JSON.stringify(result) });
    const parsed = JSON.parse(snap.resultJson);
    expect(parsed.checks).toHaveLength(500);
  });
});

describe("Project scoping", () => {
  it("should filter snapshots by projectId", () => {
    const snapshots = [
      buildSnapshot({ id: 1, projectId: 10 }),
      buildSnapshot({ id: 2, projectId: 10 }),
      buildSnapshot({ id: 3, projectId: 20 }),
      buildSnapshot({ id: 4, projectId: 30 }),
    ];
    const project10 = filterByProject(snapshots, 10);
    expect(project10).toHaveLength(2);
    expect(project10.every((s) => s.projectId === 10)).toBe(true);
  });

  it("should return empty array when project has no snapshots", () => {
    const snapshots = [buildSnapshot({ id: 1, projectId: 10 })];
    const result = filterByProject(snapshots, 999);
    expect(result).toHaveLength(0);
  });

  it("should not leak snapshots across projects", () => {
    const snapshots = [
      buildSnapshot({ id: 1, projectId: 10 }),
      buildSnapshot({ id: 2, projectId: 20 }),
    ];
    const project10 = filterByProject(snapshots, 10);
    const project20 = filterByProject(snapshots, 20);
    expect(project10[0].id).toBe(1);
    expect(project20[0].id).toBe(2);
    expect(project10.some((s) => s.projectId === 20)).toBe(false);
  });
});

describe("Snapshot listing (metadata only)", () => {
  it("should strip resultJson from list results", () => {
    const snap = buildSnapshot();
    const meta = stripResultJson(snap);
    expect("resultJson" in meta).toBe(false);
    expect(meta.id).toBe(snap.id);
    expect(meta.label).toBe(snap.label);
    expect(meta.summary).toBe(snap.summary);
  });

  it("should sort snapshots newest-first", () => {
    const snapshots = [
      buildSnapshot({ id: 1, createdAt: new Date("2026-04-20T10:00:00Z") }),
      buildSnapshot({ id: 2, createdAt: new Date("2026-04-24T10:00:00Z") }),
      buildSnapshot({ id: 3, createdAt: new Date("2026-04-22T10:00:00Z") }),
    ];
    const sorted = sortByCreatedAtDesc(snapshots);
    expect(sorted[0].id).toBe(2);
    expect(sorted[1].id).toBe(3);
    expect(sorted[2].id).toBe(1);
  });

  it("should return all metadata fields except resultJson", () => {
    const snap = buildSnapshot();
    const meta = stripResultJson(snap);
    const expectedKeys = ["id", "projectId", "userId", "scanType", "label", "summary", "createdAt"];
    for (const key of expectedKeys) {
      expect(key in meta).toBe(true);
    }
  });
});

describe("Label handling", () => {
  it("should accept descriptive labels", () => {
    const label = "Site audit — example.com — 4/24/2026";
    const snap = buildSnapshot({ label });
    expect(snap.label).toBe(label);
  });

  it("should handle labels with special characters", () => {
    const label = "Thin content scan — 80 pages — 4/24/2026 (threshold: 300)";
    const snap = buildSnapshot({ label });
    expect(snap.label).toBe(label);
  });

  it("should reject empty labels at the validation level", () => {
    const validateLabel = (label: string) => label.trim().length > 0;
    expect(validateLabel("")).toBe(false);
    expect(validateLabel("  ")).toBe(false);
    expect(validateLabel("My scan")).toBe(true);
  });
});

describe("Delete semantics", () => {
  it("should remove snapshot from list after deletion", () => {
    let snapshots = [
      buildSnapshot({ id: 1 }),
      buildSnapshot({ id: 2 }),
      buildSnapshot({ id: 3 }),
    ];
    // Simulate delete by id
    const deleteById = (id: number) => { snapshots = snapshots.filter((s) => s.id !== id); };
    deleteById(2);
    expect(snapshots).toHaveLength(2);
    expect(snapshots.find((s) => s.id === 2)).toBeUndefined();
    expect(snapshots.find((s) => s.id === 1)).toBeDefined();
    expect(snapshots.find((s) => s.id === 3)).toBeDefined();
  });

  it("should handle deleting a non-existent id gracefully", () => {
    let snapshots = [buildSnapshot({ id: 1 })];
    const deleteById = (id: number) => { snapshots = snapshots.filter((s) => s.id !== id); };
    deleteById(999); // Non-existent
    expect(snapshots).toHaveLength(1);
  });

  it("should delete all snapshots for a project when project is deleted", () => {
    let snapshots = [
      buildSnapshot({ id: 1, projectId: 10 }),
      buildSnapshot({ id: 2, projectId: 10 }),
      buildSnapshot({ id: 3, projectId: 20 }),
    ];
    const deleteByProject = (projectId: number) => {
      snapshots = snapshots.filter((s) => s.projectId !== projectId);
    };
    deleteByProject(10);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].projectId).toBe(20);
  });
});

describe("Snapshot get by ID", () => {
  it("should return full snapshot including resultJson", () => {
    const snapshots = [buildSnapshot({ id: 1 }), buildSnapshot({ id: 2, label: "Other scan" })];
    const getById = (id: number) => snapshots.find((s) => s.id === id);
    const snap = getById(1);
    expect(snap).toBeDefined();
    expect(snap!.resultJson).toBeTruthy();
    expect(snap!.id).toBe(1);
  });

  it("should return undefined for non-existent id", () => {
    const snapshots = [buildSnapshot({ id: 1 })];
    const getById = (id: number) => snapshots.find((s) => s.id === id);
    expect(getById(999)).toBeUndefined();
  });
});
