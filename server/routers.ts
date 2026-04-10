import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { analyzePage } from "./seoAnalyzer";
import { parseSitemap, parseUrlList, runBulkAudit } from "./bulkAudit";
import { analyzeRobotsTxt, testUrl, parseRobotsTxt } from "./robotsAnalyzer";

export const appRouter = router({
  system: systemRouter,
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

  seo: router({
    audit: publicProcedure
      .input(z.object({ url: z.string().url() }))
      .mutation(async ({ input }) => {
        return await analyzePage(input.url);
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

    /** Run a bulk audit on a list of URLs */
    bulkAudit: publicProcedure
      .input(
        z.object({
          urls: z.array(z.string().url()).min(1).max(500),
          concurrency: z.number().min(1).max(5).default(3),
        })
      )
      .mutation(async ({ input }) => {
        return await runBulkAudit(input.urls, input.concurrency);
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
  }),
});

export type AppRouter = typeof appRouter;
