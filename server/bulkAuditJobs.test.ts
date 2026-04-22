import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the bulkAudit module
vi.mock("./bulkAudit", () => ({
  runBulkAudit: vi.fn(),
}));

// Mock the db module
vi.mock("./db", () => ({
  createAuditRecord: vi.fn().mockResolvedValue(undefined),
}));

import { runBulkAudit } from "./bulkAudit";
import { startBulkAuditJob, getBulkAuditJob } from "./bulkAuditJobs";

const mockedRunBulkAudit = vi.mocked(runBulkAudit);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Bulk Audit Job Store", () => {
  it("startBulkAuditJob returns a job ID immediately", () => {
    // Make runBulkAudit hang (never resolve) to test async behavior
    mockedRunBulkAudit.mockReturnValue(new Promise(() => {}));

    const jobId = startBulkAuditJob(["https://example.com"], 3);
    expect(typeof jobId).toBe("string");
    expect(jobId.length).toBeGreaterThan(0);
    expect(jobId.startsWith("ba_")).toBe(true);
  });

  it("getBulkAuditJob returns the job with running status initially", () => {
    mockedRunBulkAudit.mockReturnValue(new Promise(() => {}));

    const jobId = startBulkAuditJob(["https://a.com", "https://b.com"], 3);
    const job = getBulkAuditJob(jobId);

    expect(job).toBeDefined();
    expect(job!.status).toBe("running");
    expect(job!.totalPages).toBe(2);
    expect(job!.completedPages).toBe(0);
    expect(job!.result).toBeUndefined();
  });

  it("getBulkAuditJob returns undefined for unknown job ID", () => {
    const job = getBulkAuditJob("nonexistent_job_id");
    expect(job).toBeUndefined();
  });

  it("job transitions to completed when runBulkAudit resolves", async () => {
    const mockResult = {
      totalPages: 2,
      completedPages: 2,
      failedPages: 0,
      averageScore: 85,
      gradeDistribution: { A: 1, B: 1 },
      topIssues: [],
      pages: [
        {
          url: "https://a.com",
          overallScore: 90,
          grade: "A",
          passed: 20,
          warnings: 2,
          failed: 1,
          totalChecks: 23,
          fetchedAt: new Date().toISOString(),
          issues: [],
        },
        {
          url: "https://b.com",
          overallScore: 80,
          grade: "B",
          passed: 18,
          warnings: 3,
          failed: 2,
          totalChecks: 23,
          fetchedAt: new Date().toISOString(),
          issues: [],
        },
      ],
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };

    mockedRunBulkAudit.mockResolvedValue(mockResult);

    const jobId = startBulkAuditJob(["https://a.com", "https://b.com"], 3);

    // Wait for the async job to complete
    await new Promise((r) => setTimeout(r, 100));

    const job = getBulkAuditJob(jobId);
    expect(job).toBeDefined();
    expect(job!.status).toBe("completed");
    expect(job!.result).toBeDefined();
    expect(job!.result!.totalPages).toBe(2);
    expect(job!.completedPages).toBe(2);
  });

  it("job transitions to failed when runBulkAudit rejects", async () => {
    mockedRunBulkAudit.mockRejectedValue(new Error("Network timeout"));

    const jobId = startBulkAuditJob(["https://a.com"], 3);

    // Wait for the async job to fail
    await new Promise((r) => setTimeout(r, 100));

    const job = getBulkAuditJob(jobId);
    expect(job).toBeDefined();
    expect(job!.status).toBe("failed");
    expect(job!.error).toBe("Network timeout");
    expect(job!.result).toBeUndefined();
  });

  it("onProgress callback updates job completedPages and latestPage", async () => {
    let capturedOnProgress: ((completed: number, total: number, latest: any) => void) | undefined;

    mockedRunBulkAudit.mockImplementation((_urls, _concurrency, onProgress) => {
      capturedOnProgress = onProgress;
      return new Promise((resolve) => {
        // Simulate progress
        setTimeout(() => {
          if (onProgress) {
            onProgress(1, 2, {
              url: "https://a.com",
              overallScore: 92,
              grade: "A+",
              passed: 22,
              warnings: 1,
              failed: 0,
              totalChecks: 23,
              fetchedAt: new Date().toISOString(),
              issues: [],
            });
          }
        }, 10);

        setTimeout(() => {
          if (onProgress) {
            onProgress(2, 2, {
              url: "https://b.com",
              overallScore: 75,
              grade: "B",
              passed: 18,
              warnings: 3,
              failed: 2,
              totalChecks: 23,
              fetchedAt: new Date().toISOString(),
              issues: [],
            });
          }
          resolve({
            totalPages: 2,
            completedPages: 2,
            failedPages: 0,
            averageScore: 83,
            gradeDistribution: { "A+": 1, B: 1 },
            topIssues: [],
            pages: [],
            startedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
          });
        }, 30);
      });
    });

    const jobId = startBulkAuditJob(["https://a.com", "https://b.com"], 3);

    // Wait for first progress update
    await new Promise((r) => setTimeout(r, 20));
    let job = getBulkAuditJob(jobId);
    expect(job!.completedPages).toBe(1);
    expect(job!.latestPage?.url).toBe("https://a.com");
    expect(job!.latestPage?.overallScore).toBe(92);

    // Wait for completion
    await new Promise((r) => setTimeout(r, 50));
    job = getBulkAuditJob(jobId);
    expect(job!.status).toBe("completed");
    expect(job!.completedPages).toBe(2);
  });

  it("each job gets a unique ID", () => {
    mockedRunBulkAudit.mockReturnValue(new Promise(() => {}));

    const id1 = startBulkAuditJob(["https://a.com"], 3);
    const id2 = startBulkAuditJob(["https://b.com"], 3);
    expect(id1).not.toBe(id2);
  });

  it("passes correct concurrency to runBulkAudit", () => {
    mockedRunBulkAudit.mockReturnValue(new Promise(() => {}));

    startBulkAuditJob(["https://a.com", "https://b.com"], 5);
    expect(mockedRunBulkAudit).toHaveBeenCalledWith(
      ["https://a.com", "https://b.com"],
      5,
      expect.any(Function)
    );
  });
});
