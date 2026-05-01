/**
 * AuditLens -- Bulk Audit Module
 * Parses sitemap XML to extract URLs, and processes them in batches
 * with concurrency control. Returns per-page summaries and overall stats.
 */
import axios from "axios";
import * as cheerio from "cheerio";
import { analyzePage, AuditResult, AuditType } from "./seoAnalyzer";

export interface BulkPageResult {
  url: string;
  overallScore: number;
  grade: string;
  passed: number;
  warnings: number;
  failed: number;
  totalChecks: number;
  fetchedAt: string;
  /** ISO date string from article:modified_time / last-modified meta tags, if present */
  contentDate?: string;
  /** Key issues — only warnings and failures */
  issues: { name: string; status: "warning" | "fail"; score: number; message: string }[];
  error?: string;
}

export interface BulkAuditSummary {
  totalPages: number;
  completedPages: number;
  failedPages: number;
  averageScore: number;
  gradeDistribution: Record<string, number>;
  topIssues: { issue: string; count: number; category: string }[];
  pages: BulkPageResult[];
  startedAt: string;
  completedAt: string;
}

/**
 * Parse a sitemap XML (supports sitemap index and regular sitemaps)
 * Returns a flat list of page URLs.
 */
export async function parseSitemap(sitemapUrl: string): Promise<string[]> {
  const response = await axios.get(sitemapUrl, {
    timeout: 15000,
    headers: {
      "User-Agent": "AuditLens-Bot/1.0",
      Accept: "application/xml, text/xml, */*",
    },
  });

  const $ = cheerio.load(response.data, { xmlMode: true });
  const urls: string[] = [];

  // Check if this is a sitemap index (contains <sitemap> elements)
  const sitemapEntries = $("sitemap > loc");
  if (sitemapEntries.length > 0) {
    // It's a sitemap index — recursively fetch each child sitemap
    const childSitemapUrls: string[] = [];
    sitemapEntries.each((_, el) => {
      const loc = $(el).text().trim();
      if (loc) childSitemapUrls.push(loc);
    });

    // Fetch child sitemaps in parallel (max 5 at a time)
    const batches = chunkArray(childSitemapUrls, 5);
    for (const batch of batches) {
      const results = await Promise.allSettled(
        batch.map((url) => parseSitemap(url))
      );
      for (const result of results) {
        if (result.status === "fulfilled") {
          urls.push(...result.value);
        }
      }
    }
  } else {
    // Regular sitemap — extract <url><loc> entries
    $("url > loc").each((_, el) => {
      const loc = $(el).text().trim();
      if (loc) urls.push(loc);
    });
  }

  return urls;
}

/**
 * Parse a newline-separated list of URLs.
 * Filters out empty lines and invalid URLs.
 */
export function parseUrlList(text: string): string[] {
  return text
    .split(/[\n\r]+/)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false;
      try {
        new URL(line);
        return true;
      } catch {
        return false;
      }
    });
}

/** Split an array into chunks of a given size */
function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

/**
 * Condense a full AuditResult into a BulkPageResult summary.
 */
function condensResult(result: AuditResult): BulkPageResult {
  const issues = result.checks
    .filter((c) => c.status === "warning" || c.status === "fail")
    .map((c) => ({
      name: c.name,
      status: c.status as "warning" | "fail",
      score: c.score,
      message: c.message,
    }));

  // Extract content date from the content-freshness check
  // The check stores the raw ISO date string in its message when found
  const freshCheck = result.checks.find((c) => c.id === "content-freshness");
  let contentDate: string | undefined;
  if (freshCheck?.details && freshCheck.details.startsWith("Last modified date:")) {
    // Parse the human-readable date back to an ISO string
    const dateStr = freshCheck.details.replace("Last modified date: ", "").trim();
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) {
      contentDate = parsed.toISOString();
    }
  }

  return {
    url: result.url,
    overallScore: result.overallScore,
    grade: result.grade,
    passed: result.passed,
    warnings: result.warnings,
    failed: result.failed,
    totalChecks: result.totalChecks,
    fetchedAt: result.fetchedAt,
    contentDate,
    issues,
  };
}

/**
 * Run a bulk audit on a list of URLs with concurrency control.
 * Calls the provided callback after each page completes for progress updates.
 */
export async function runBulkAudit(
  urls: string[],
  concurrency: number = 3,
  onProgress?: (completed: number, total: number, latest: BulkPageResult) => void,
  auditType: AuditType = "full"
): Promise<BulkAuditSummary> {
  const startedAt = new Date().toISOString();
  const pages: BulkPageResult[] = [];
  let completedCount = 0;
  let failedCount = 0;

  const batches = chunkArray(urls, concurrency);

  for (const batch of batches) {
    const results = await Promise.allSettled(
      batch.map(async (url) => {
        try {
          const result = await analyzePage(url, auditType);
          return condensResult(result);
        } catch (err: any) {
          return {
            url,
            overallScore: 0,
            grade: "F",
            passed: 0,
            warnings: 0,
            failed: 0,
            totalChecks: 0,
            fetchedAt: new Date().toISOString(),
            issues: [],
            error: err.message || "Failed to analyze page",
          } as BulkPageResult;
        }
      })
    );

    for (const result of results) {
      const pageResult =
        result.status === "fulfilled"
          ? result.value
          : ({
              url: "unknown",
              overallScore: 0,
              grade: "F",
              passed: 0,
              warnings: 0,
              failed: 0,
              totalChecks: 0,
              fetchedAt: new Date().toISOString(),
              issues: [],
              error: "Promise rejected",
            } as BulkPageResult);

      pages.push(pageResult);
      completedCount++;
      if (pageResult.error) failedCount++;

      if (onProgress) {
        onProgress(completedCount, urls.length, pageResult);
      }
    }
  }

  const completedAt = new Date().toISOString();

  // Calculate average score (excluding failed pages)
  const successfulPages = pages.filter((p) => !p.error);
  const averageScore =
    successfulPages.length > 0
      ? Math.round(
          successfulPages.reduce((sum, p) => sum + p.overallScore, 0) /
            successfulPages.length
        )
      : 0;

  // Grade distribution
  const gradeDistribution: Record<string, number> = {};
  for (const page of successfulPages) {
    gradeDistribution[page.grade] = (gradeDistribution[page.grade] || 0) + 1;
  }

  // Top issues across all pages
  const issueCounter: Map<string, { count: number; category: string }> = new Map();
  for (const page of pages) {
    for (const issue of page.issues) {
      const key = issue.name;
      const existing = issueCounter.get(key);
      if (existing) {
        existing.count++;
      } else {
        issueCounter.set(key, { count: 1, category: "" });
      }
    }
  }
  const topIssues = Array.from(issueCounter.entries())
    .map(([issue, data]) => ({ issue, count: data.count, category: data.category }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    totalPages: urls.length,
    completedPages: completedCount,
    failedPages: failedCount,
    averageScore,
    gradeDistribution,
    topIssues,
    pages,
    startedAt,
    completedAt,
  };
}
