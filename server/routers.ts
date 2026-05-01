import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { analyzePage, AuditType } from "./seoAnalyzer";
import { parseSitemap, parseUrlList, runBulkAudit } from "./bulkAudit";
import { startBulkAuditJob, getBulkAuditJob } from "./bulkAuditJobs";
import { analyzeRobotsTxt, testUrl, parseRobotsTxt } from "./robotsAnalyzer";
import { parseRedirectInput, validatePairs, analyzeRedirects, generateVercelConfig, generateNetlifyRedirects } from "./redirectAnalyzer";
import { detectOrphanPages, detectOrphanPagesFromList } from "./orphanDetector";
import { generateLinkSuggestions } from "./linkSuggester";
import { generateOrphanPDF, generateOrphanXLSX } from "./orphanExport";
import { detectDuplicates, detectDuplicatesFromSitemap, detectDuplicatesFromList, getPageTexts } from "./duplicateDetector";
import { scanThinContent } from "./thinContentScanner";
import { fetchPageSpeedInsights } from "./pageSpeedInsights";
import { migrateSitemapProjects } from "./migrateSitemapProjects";
import {
  listSitemapProjects,
  getSitemapProject,
  createSitemapProject,
  updateSitemapProject,
  deleteSitemapProject,
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  listProjectSitemaps,
  listAllProjectSitemaps,
  getProjectSitemap,
  createProjectSitemap,
  updateProjectSitemap,
  deleteProjectSitemap,
  createAuditRecord,
  getDashboardStats,
  listRecentAudits,
  createScanSnapshot,
  listScanSnapshots,
  getScanSnapshot,
  deleteScanSnapshot,
  addIgnoredUrl,
  bulkAddIgnoredUrls,
  listIgnoredUrls,
  removeIgnoredUrl,
  bulkRemoveIgnoredUrls,
} from "./db";

const projectRouter = router({
  /** List all projects */
  list: publicProcedure.query(async () => {
    return await listProjects();
  }),

  /** Get a single project by ID */
  get: publicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      return await getProject(input.id);
    }),

  /** Create a new project */
  create: publicProcedure
    .input(z.object({
      name: z.string().min(1).max(255),
      description: z.string().max(1000).optional(),
    }))
    .mutation(async ({ input }) => {
      const id = await createProject(input);
      return { id };
    }),

  /** Update a project's name and/or description */
  update: publicProcedure
    .input(z.object({
      id: z.number().int().positive(),
      name: z.string().min(1).max(255).optional(),
      description: z.string().max(1000).nullable().optional(),
    }))
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      await updateProject(id, data);
      return { success: true };
    }),

  /** Delete a project and all its sitemaps */
  delete: publicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await deleteProject(input.id);
      return { success: true };
    }),

  /** List sitemaps for a specific project */
  listSitemaps: publicProcedure
    .input(z.object({ projectId: z.number().int().positive() }))
    .query(async ({ input }) => {
      return await listProjectSitemaps(input.projectId);
    }),

  /** List all sitemaps across all projects (for Load from Project dropdown) */
  listAllSitemaps: publicProcedure.query(async () => {
    return await listAllProjectSitemaps();
  }),

  /** Get a single sitemap by ID */
  getSitemap: publicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      return await getProjectSitemap(input.id);
    }),

  /** Create a new sitemap in a project */
  createSitemap: publicProcedure
    .input(z.object({
      projectId: z.number().int().positive(),
      name: z.string().min(1).max(255),
      type: z.enum(["sitemap_url", "url_list"]),
      content: z.string().min(1),
    }))
    .mutation(async ({ input }) => {
      const id = await createProjectSitemap(input);
      return { id };
    }),

  /** Update a sitemap's name, content, or type */
  updateSitemap: publicProcedure
    .input(z.object({
      id: z.number().int().positive(),
      name: z.string().min(1).max(255).optional(),
      content: z.string().min(1).optional(),
      type: z.enum(["sitemap_url", "url_list"]).optional(),
    }))
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      await updateProjectSitemap(id, data);
      return { success: true };
    }),

  /** Delete a sitemap */
  deleteSitemap: publicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await deleteProjectSitemap(input.id);
      return { success: true };
    }),

  /** Migrate legacy sitemapProjects into the new projects system */
  migrateLegacy: publicProcedure
    .input(z.object({ dryRun: z.boolean().default(false) }))
    .mutation(async ({ input }) => {
      return await migrateSitemapProjects(input.dryRun);
    }),
});

export const appRouter = router({
  system: systemRouter,
  project: projectRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  dashboard: router({
    /** Get aggregated dashboard stats */
    stats: publicProcedure.query(async () => {
      return await getDashboardStats();
    }),

    /** Get recent audit history */
    recentAudits: publicProcedure
      .input(z.object({ limit: z.number().min(1).max(50).default(20) }).optional())
      .query(async ({ input }) => {
        return await listRecentAudits(input?.limit ?? 20);
      }),

    /** Record a completed audit */
    recordAudit: publicProcedure
      .input(z.object({
        toolType: z.enum(['site_audit', 'bulk_audit', 'orphan_scan', 'redirect_check', 'duplicate_scan']),
        projectId: z.number().int().positive().nullable().optional(),
        targetUrl: z.string().optional(),
        score: z.number().int().min(0).max(100).nullable().optional(),
        totalPages: z.number().int().min(0).nullable().optional(),
        errorCount: z.number().int().min(0).nullable().optional(),
        warningCount: z.number().int().min(0).nullable().optional(),
        passedCount: z.number().int().min(0).nullable().optional(),
        metadata: z.string().nullable().optional(),
      }))
      .mutation(async ({ input }) => {
        const id = await createAuditRecord(input);
        return { id };
      }),
  }),

  seo: router({
    audit: publicProcedure
      .input(z.object({ url: z.string().url() }))
      .mutation(async ({ input }) => {
        const result = await analyzePage(input.url);
        // Record audit for dashboard
        try {
          const checks = result.checks || [];
          const failCount = checks.filter((c: any) => c.status === 'fail').length;
          const warnCount = checks.filter((c: any) => c.status === 'warning').length;
          const passCount = checks.filter((c: any) => c.status === 'pass').length;
          await createAuditRecord({
            toolType: 'site_audit',
            targetUrl: input.url,
            score: result.overallScore ?? 0,
            totalPages: 1,
            errorCount: failCount,
            warningCount: warnCount,
            passedCount: passCount,
          });
        } catch (e) { /* don't fail the audit if recording fails */ }
        return result;
      }),

    /** Parse a sitemap URL and return the list of page URLs */
    parseSitemap: publicProcedure
      .input(z.object({ sitemapUrl: z.string().url() }))
      .mutation(async ({ input }) => {
        const urls = await parseSitemap(input.sitemapUrl);
        return { urls, count: urls.length };
      }),

    /** Parse a newline-separated list of URLs */
    parseUrlList: publicProcedure
      .input(z.object({ text: z.string() }))
      .mutation(async ({ input }) => {
        const urls = parseUrlList(input.text);
        return { urls, count: urls.length };
      }),

    /** Run a bulk audit on a list of URLs (legacy — synchronous, no progress) */
    bulkAudit: publicProcedure
      .input(
        z.object({
          urls: z.array(z.string().url()).min(1).max(600),
          concurrency: z.number().min(1).max(5).default(3),
        })
      )
      .mutation(async ({ input }) => {
        const result = await runBulkAudit(input.urls, input.concurrency);
        // Record audit for dashboard
        try {
          const pages = result.pages || [];
          const scores = pages.filter((r: any) => r.overallScore !== undefined && r.overallScore > 0).map((r: any) => r.overallScore);
          const avgScore = scores.length > 0 ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length) : null;
          const totalErrors = pages.reduce((sum: number, r: any) => sum + (r.failed || 0), 0);
          const totalWarnings = pages.reduce((sum: number, r: any) => sum + (r.warnings || 0), 0);
          const totalPassed = pages.reduce((sum: number, r: any) => sum + (r.passed || 0), 0);
          await createAuditRecord({
            toolType: 'bulk_audit',
            targetUrl: input.urls[0] + (input.urls.length > 1 ? ` (+${input.urls.length - 1} more)` : ''),
            score: avgScore,
            totalPages: pages.length,
            errorCount: totalErrors,
            warningCount: totalWarnings,
            passedCount: totalPassed,
          });
        } catch (e) { /* don't fail the audit if recording fails */ }
        return result;
      }),

    /** Start a bulk audit job (returns job ID immediately, runs in background) */
    startBulkAuditJob: publicProcedure
      .input(
        z.object({
          urls: z.array(z.string().url()).min(1).max(600),
          concurrency: z.number().min(1).max(5).default(3),
          auditType: z.enum(["full", "metadata", "content", "links", "images", "technical"]).default("full"),
        })
      )
      .mutation(({ input }) => {
        const jobId = startBulkAuditJob(input.urls, input.concurrency, input.auditType as AuditType);
        return { jobId, totalPages: input.urls.length };
      }),

    /** Poll the progress of a running bulk audit job */
    bulkAuditProgress: publicProcedure
      .input(z.object({ jobId: z.string().min(1) }))
      .query(({ input }) => {
        const job = getBulkAuditJob(input.jobId);
        if (!job) {
          return { found: false as const };
        }
        return {
          found: true as const,
          status: job.status,
          totalPages: job.totalPages,
          completedPages: job.completedPages,
          latestPageUrl: job.latestPage?.url,
          latestPageScore: job.latestPage?.overallScore,
          result: job.status === "completed" ? job.result : undefined,
          error: job.error,
        };
      }),

    /** Analyze robots.txt for a domain */
    analyzeRobots: publicProcedure
      .input(z.object({ domain: z.string().min(1) }))
      .mutation(async ({ input }) => {
        return await analyzeRobotsTxt(input.domain);
      }),

    /** Test a URL path against parsed robots.txt rules */
    testRobotsUrl: publicProcedure
      .input(
        z.object({
          robotsContent: z.string(),
          path: z.string(),
          userAgent: z.string().default("Googlebot"),
        })
      )
      .mutation(async ({ input }) => {
        const { userAgentBlocks } = parseRobotsTxt(input.robotsContent);
        return testUrl(input.path, input.userAgent, userAgentBlocks);
      }),

    /** Parse redirect input (CSV/text) and validate pairs */
    parseRedirects: publicProcedure
      .input(z.object({ input: z.string().min(1) }))
      .mutation(async ({ input }) => {
        const pairs = parseRedirectInput(input.input);
        const validationIssues = validatePairs(pairs);
        return { pairs, validationIssues };
      }),

    /** Analyze redirects — validate, detect chains/loops, optionally live-test */
    analyzeRedirects: publicProcedure
      .input(
        z.object({
          input: z.string().min(1),
          liveTest: z.boolean().default(false),
          concurrency: z.number().min(1).max(10).default(5),
        })
      )
      .mutation(async ({ input }) => {
        const pairs = parseRedirectInput(input.input);
        const validationIssues = validatePairs(pairs);
        const analysis = await analyzeRedirects(pairs, input.liveTest, input.concurrency);
        // Record audit for dashboard
        try {
          const results = analysis.results || [];
          const validCount = results.filter((r: any) => r.status === 'valid').length;
          const issueCount = results.filter((r: any) => r.status !== 'valid').length;
          const redirectTotal = validCount + issueCount;
          const redirectScore = redirectTotal > 0 ? Math.round((validCount / redirectTotal) * 100) : null;
          await createAuditRecord({
            toolType: 'redirect_check',
            targetUrl: `${pairs.length} redirect pair${pairs.length !== 1 ? 's' : ''}`,
            score: redirectScore,
            totalPages: pairs.length,
            errorCount: issueCount,
            passedCount: validCount,
          });
        } catch (e) { /* don't fail if recording fails */ }
        return { ...analysis, validationIssues };
      }),

    /** Generate export configs from redirect pairs */
    exportRedirects: publicProcedure
      .input(
        z.object({
          input: z.string().min(1),
          format: z.enum(["vercel", "netlify"]),
        })
      )
      .mutation(async ({ input }) => {
        const pairs = parseRedirectInput(input.input);
        if (input.format === "vercel") {
          return { content: generateVercelConfig(pairs), filename: "vercel.json" };
        } else {
          return { content: generateNetlifyRedirects(pairs), filename: "_redirects" };
        }
      }),

    /** Detect orphan pages from a sitemap URL */
    detectOrphans: publicProcedure
      .input(
        z.object({
          sitemapUrl: z.string().url(),
          concurrency: z.number().min(1).max(5).default(3),
        })
      )
      .mutation(async ({ input }) => {
        const result = await detectOrphanPages(input.sitemapUrl, input.concurrency);
        // Generate link suggestions for orphan/weak pages
        const outboundMapObj = new Map(Object.entries(result.outboundMap));
        const pagesWithSuggestions = generateLinkSuggestions(result.pages, outboundMapObj);
        // Record audit for dashboard
        try {
          const total = result.orphanCount + result.weakCount + result.healthyCount;
          const orphanScore = total > 0 ? Math.round(((result.healthyCount + result.weakCount * 0.5) / total) * 100) : null;
          await createAuditRecord({
            toolType: 'orphan_scan',
            targetUrl: input.sitemapUrl,
            score: orphanScore,
            totalPages: result.totalPages,
            errorCount: result.orphanCount,
            warningCount: result.weakCount,
            passedCount: result.healthyCount,
          });
        } catch (e) { /* don't fail if recording fails */ }
        return { ...result, pages: pagesWithSuggestions };
      }),

    /** Detect orphan pages from a pasted URL list */
    detectOrphansFromList: publicProcedure
      .input(
        z.object({
          urls: z.string().min(1),
          concurrency: z.number().min(1).max(5).default(3),
        })
      )
      .mutation(async ({ input }) => {
        const urls = parseUrlList(input.urls);
        if (urls.length === 0) {
          throw new Error("No valid URLs found in the input. Each line should be a full URL (e.g., https://example.com/page).");
        }
        const result = await detectOrphanPagesFromList(urls, input.concurrency);
        // Generate link suggestions for orphan/weak pages
        const outboundMapObj = new Map(Object.entries(result.outboundMap));
        const pagesWithSuggestions = generateLinkSuggestions(result.pages, outboundMapObj);
        // Record audit for dashboard
        try {
          const total = result.orphanCount + result.weakCount + result.healthyCount;
          const orphanScore = total > 0 ? Math.round(((result.healthyCount + result.weakCount * 0.5) / total) * 100) : null;
          await createAuditRecord({
            toolType: 'orphan_scan',
            targetUrl: urls[0] + (urls.length > 1 ? ` (+${urls.length - 1} more)` : ''),
            score: orphanScore,
            totalPages: result.totalPages,
            errorCount: result.orphanCount,
            warningCount: result.weakCount,
            passedCount: result.healthyCount,
          });
        } catch (e) { /* don't fail if recording fails */ }
        return { ...result, pages: pagesWithSuggestions };
      }),

    /** List all saved sitemap projects */
    listSitemapProjects: publicProcedure.query(async () => {
      return await listSitemapProjects();
    }),

    /** Create a new sitemap project */
    createSitemapProject: publicProcedure
      .input(
        z.object({
          name: z.string().min(1).max(255),
          type: z.enum(["sitemap_url", "url_list"]),
          content: z.string().min(1),
        })
      )
      .mutation(async ({ input }) => {
        const id = await createSitemapProject(input);
        return { id };
      }),

    /** Update a sitemap project's name and/or content */
    updateSitemapProject: publicProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          name: z.string().min(1).max(255).optional(),
          content: z.string().min(1).optional(),
          type: z.enum(["sitemap_url", "url_list"]).optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        await updateSitemapProject(id, data);
        return { success: true };
      }),

    /** Update scan stats on a project after a scan completes */
    updateSitemapProjectStats: publicProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          orphanCount: z.number().int().min(0),
          weakCount: z.number().int().min(0),
          totalPages: z.number().int().min(0),
        })
      )
      .mutation(async ({ input }) => {
        await updateSitemapProject(input.id, {
          lastScannedAt: new Date(),
          lastOrphanCount: input.orphanCount,
          lastWeakCount: input.weakCount,
          lastTotalPages: input.totalPages,
        });
        return { success: true };
      }),

    /** Delete a sitemap project */
    deleteSitemapProject: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        await deleteSitemapProject(input.id);
        return { success: true };
      }),

    /** Export orphan analysis as PDF (returns base64) */
    exportOrphanPDF: publicProcedure
      .input(
        z.object({
          analysis: z.any(),
          projectName: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const buffer = await generateOrphanPDF(input.analysis, input.projectName);
        return { base64: buffer.toString("base64"), filename: `orphan-report-${Date.now()}.pdf` };
      }),

    /** Export orphan analysis as XLSX (returns base64) */
    exportOrphanXLSX: publicProcedure
      .input(
        z.object({
          analysis: z.any(),
          projectName: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const buffer = await generateOrphanXLSX(input.analysis, input.projectName);
        return { base64: buffer.toString("base64"), filename: `orphan-report-${Date.now()}.xlsx` };
      }),

    /** Detect duplicate content from a sitemap URL */
    detectDuplicatesFromSitemap: publicProcedure
      .input(z.object({ sitemapUrl: z.string().url() }))
      .mutation(async ({ input }) => {
        const result = await detectDuplicatesFromSitemap(input.sitemapUrl);
        // Record audit for dashboard
        try {
          const dupScore = result.totalPages > 0 ? Math.round((result.uniquePages / result.totalPages) * 100) : null;
          await createAuditRecord({
            toolType: 'duplicate_scan',
            targetUrl: input.sitemapUrl,
            score: dupScore,
            totalPages: result.totalPages,
            errorCount: result.duplicateGroups || 0,
            passedCount: result.uniquePages || 0,
          });
        } catch (e) { /* don't fail if recording fails */ }
        return result;
      }),

    /** Detect duplicate content from a pasted URL list */
    detectDuplicatesFromList: publicProcedure
      .input(z.object({ urls: z.string().min(1) }))
      .mutation(async ({ input }) => {
        const result = await detectDuplicatesFromList(input.urls);
        // Record audit for dashboard
        try {
          const dupScore = result.totalPages > 0 ? Math.round((result.uniquePages / result.totalPages) * 100) : null;
          await createAuditRecord({
            toolType: 'duplicate_scan',
            targetUrl: `URL list (${result.totalPages} pages)`,
            score: dupScore,
            totalPages: result.totalPages,
            errorCount: result.duplicateGroups || 0,
            passedCount: result.uniquePages || 0,
          });
        } catch (e) { /* don't fail if recording fails */ }
        return result;
      }),

    /** Get page texts for side-by-side comparison */
    comparePageTexts: publicProcedure
      .input(z.object({ urlA: z.string().url(), urlB: z.string().url() }))
      .mutation(async ({ input }) => {
        return await getPageTexts(input.urlA, input.urlB);
      }),
  }),

  /** ── Thin Content Scanner ─────────────────────────────── */
  thinContent: router({
    /** Scan a list of URLs for thin content */
    scan: publicProcedure
      .input(z.object({
        urls: z.array(z.string().url()).min(1).max(600),
        thinThreshold: z.number().int().min(1).max(10000).default(300),
        adequateThreshold: z.number().int().min(1).max(10000).default(600),
      }))
      .mutation(async ({ input }) => {
        const result = await scanThinContent(input.urls, {
          thinThreshold: input.thinThreshold,
          adequateThreshold: input.adequateThreshold,
          concurrency: 5,
        });
        return result;
      }),

    /** Scan from a sitemap URL */
    scanSitemap: publicProcedure
      .input(z.object({
        sitemapUrl: z.string().url(),
        thinThreshold: z.number().int().min(1).max(10000).default(300),
        adequateThreshold: z.number().int().min(1).max(10000).default(600),
        maxPages: z.number().int().min(1).max(600).default(600),
      }))
      .mutation(async ({ input }) => {
        const allUrls = await parseSitemap(input.sitemapUrl);
        const urls = allUrls.slice(0, input.maxPages);
        const result = await scanThinContent(urls, {
          thinThreshold: input.thinThreshold,
          adequateThreshold: input.adequateThreshold,
          concurrency: 5,
        });
        return result;
      }),
  }),

  /** ── PageSpeed Insights ─────────────────────────────── */
  pageSpeed: router({
    /** Fetch Core Web Vitals for a URL */
    analyze: publicProcedure
      .input(z.object({
        url: z.string().url(),
        strategy: z.enum(["mobile", "desktop"]).default("mobile"),
      }))
      .mutation(async ({ input }) => {
        return await fetchPageSpeedInsights(input.url, input.strategy);
      }),
  }),

  /** ── Scan Snapshots ─────────────────────────────────── */
  scans: router({
    /** Save a scan result to a project */
    save: publicProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        scanType: z.enum(["site_audit", "bulk_audit", "orphan_scan", "thin_content", "redirect_check", "duplicate_scan"]),
        label: z.string().min(1).max(255),
        summary: z.string(), // JSON string of compact stats
        resultJson: z.string(), // Full result JSON
      }))
      .mutation(async ({ input, ctx }) => {
        // Use userId from session if available, fall back to 0 for unauthenticated saves
        const userId = ctx.user?.id ?? 0;
        const id = await createScanSnapshot({ ...input, userId });
        return { id };
      }),

    /** List all snapshots for a project (no resultJson — lightweight) */
    list: publicProcedure
      .input(z.object({ projectId: z.number().int().positive() }))
      .query(async ({ input }) => {
        return await listScanSnapshots(input.projectId);
      }),

    /** Get a single snapshot including full result JSON */
    get: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ input }) => {
        const snapshot = await getScanSnapshot(input.id);
        if (!snapshot) throw new Error('Snapshot not found');
        return snapshot;
      }),

    /** Delete a snapshot */
    delete: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        await deleteScanSnapshot(input.id);
        return { success: true };
      }),
  }),

  /* ── Ignored URLs ── */
  ignored: router({
    /** Add a URL to the ignore list */
    add: publicProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        url: z.string().min(1),
        scanType: z.enum(["site_audit", "bulk_audit", "orphan_scan", "thin_content", "redirect_check", "duplicate_scan"]).nullable().optional(),
        reason: z.string().max(500).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const userId = ctx.user?.id ?? 0;
        const id = await addIgnoredUrl({
          projectId: input.projectId,
          userId,
          url: input.url,
          scanType: input.scanType ?? null,
          reason: input.reason ?? null,
        });
        return { id };
      }),

    /** Bulk-add multiple URLs to the ignore list */
    bulkAdd: publicProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        urls: z.array(z.string().min(1)).min(1).max(500),
        scanType: z.enum(["site_audit", "bulk_audit", "orphan_scan", "thin_content", "redirect_check", "duplicate_scan"]).nullable().optional(),
        reason: z.string().max(500).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const userId = ctx.user?.id ?? 0;
        const rows = input.urls.map(url => ({
          projectId: input.projectId,
          userId,
          url,
          scanType: input.scanType ?? null,
          reason: input.reason ?? null,
        }));
        const count = await bulkAddIgnoredUrls(rows);
        return { count };
      }),

    /** List all ignored URLs for a project, optionally filtered by scanType */
    list: publicProcedure
      .input(z.object({
        projectId: z.number().int().positive(),
        scanType: z.string().optional(),
      }))
      .query(async ({ input }) => {
        return await listIgnoredUrls(input.projectId, input.scanType);
      }),

    /** Remove a single ignored URL by id */
    remove: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        await removeIgnoredUrl(input.id);
        return { success: true };
      }),

    /** Bulk-remove ignored URLs by ids */
    bulkRemove: publicProcedure
      .input(z.object({ ids: z.array(z.number().int().positive()).min(1) }))
      .mutation(async ({ input }) => {
        await bulkRemoveIgnoredUrls(input.ids);
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
