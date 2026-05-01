/**
 * AuditLens — Bulk Audit Job Store
 * In-memory store for tracking progress of running bulk audits.
 * Each job has a unique ID, progress counter, and result accumulator.
 */
import { BulkAuditSummary, BulkPageResult, runBulkAudit } from "./bulkAudit";
import { AuditType } from "./seoAnalyzer";
import { createAuditRecord } from "./db";

export interface BulkAuditJob {
  id: string;
  status: "running" | "completed" | "failed";
  totalPages: number;
  completedPages: number;
  /** Latest page result (for live feed) */
  latestPage?: BulkPageResult;
  /** Full results once complete */
  result?: BulkAuditSummary;
  error?: string;
  createdAt: string;
}

/** In-memory job store (keyed by job ID) */
const jobs = new Map<string, BulkAuditJob>();

/** Auto-cleanup: remove completed jobs after 30 minutes */
const JOB_TTL_MS = 30 * 60 * 1000;

function generateJobId(): string {
  return `ba_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Start a new bulk audit job. Returns the job ID immediately.
 * The audit runs in the background and updates the job store as pages complete.
 */
export function startBulkAuditJob(urls: string[], concurrency: number = 3, auditType: AuditType = "full"): string {
  const jobId = generateJobId();

  const job: BulkAuditJob = {
    id: jobId,
    status: "running",
    totalPages: urls.length,
    completedPages: 0,
    createdAt: new Date().toISOString(),
  };

  jobs.set(jobId, job);

  // Run audit in background (fire-and-forget)
  runBulkAudit(urls, concurrency, (completed, total, latest) => {
    // Update progress on each page completion
    job.completedPages = completed;
    job.latestPage = latest;
  }, auditType)
    .then(async (result) => {
      job.status = "completed";
      job.result = result;
      job.completedPages = result.completedPages;

      // Record audit for dashboard
      try {
        const pages = result.pages || [];
        const scores = pages
          .filter((r) => r.overallScore !== undefined && r.overallScore > 0)
          .map((r) => r.overallScore);
        const avgScore =
          scores.length > 0
            ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
            : null;
        const totalErrors = pages.reduce((sum, r) => sum + (r.failed || 0), 0);
        const totalWarnings = pages.reduce((sum, r) => sum + (r.warnings || 0), 0);
        const totalPassed = pages.reduce((sum, r) => sum + (r.passed || 0), 0);
        await createAuditRecord({
          toolType: "bulk_audit",
          targetUrl:
            urls[0] + (urls.length > 1 ? ` (+${urls.length - 1} more)` : ""),
          score: avgScore,
          totalPages: pages.length,
          errorCount: totalErrors,
          warningCount: totalWarnings,
          passedCount: totalPassed,
        });
      } catch {
        /* don't fail if recording fails */
      }

      // Schedule cleanup
      setTimeout(() => jobs.delete(jobId), JOB_TTL_MS);
    })
    .catch((err) => {
      job.status = "failed";
      job.error = err?.message || "Unknown error";
      setTimeout(() => jobs.delete(jobId), JOB_TTL_MS);
    });

  return jobId;
}

/**
 * Get the current state of a bulk audit job.
 */
export function getBulkAuditJob(jobId: string): BulkAuditJob | undefined {
  return jobs.get(jobId);
}
