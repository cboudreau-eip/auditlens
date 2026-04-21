/**
 * AuditLens — Orphan Page Detector
 * Crawls sitemap URLs, extracts internal links from each page,
 * builds an inbound link graph, and identifies orphan pages
 * (0 inbound links) and near-orphan pages (1-2 inbound links).
 */
import axios from "axios";
import * as cheerio from "cheerio";
import { parseSitemap } from "./bulkAudit";

// ─── Types ───────────────────────────────────────────────────

export type OrphanSeverity = "orphan" | "weak" | "healthy";

export interface PageLinkData {
  url: string;
  inboundCount: number;
  inboundLinks: string[];
  outboundInternalCount: number;
  severity: OrphanSeverity;
  inSitemap: boolean;
  error?: string;
}

export interface OrphanAnalysis {
  totalPages: number;
  crawledPages: number;
  failedCrawls: number;
  orphanCount: number;
  weakCount: number;
  healthyCount: number;
  pages: PageLinkData[];
  /** Raw outbound link map — used by the link suggestion engine */
  outboundMap: Record<string, string[]>;
  startedAt: string;
  completedAt: string;
}

export interface CrawlProgress {
  completed: number;
  total: number;
  currentUrl: string;
}

// ─── Helpers ─────────────────────────────────────────────────

/** Normalize a URL for comparison (strip trailing slash, lowercase host, remove fragment) */
export function normalizeUrlForGraph(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    // Remove fragment
    u.hash = "";
    // Lowercase host
    u.hostname = u.hostname.toLowerCase();
    // Remove trailing slash (but keep root "/")
    let path = u.pathname;
    if (path.length > 1 && path.endsWith("/")) {
      path = path.slice(0, -1);
    }
    u.pathname = path;
    return u.toString();
  } catch {
    return rawUrl;
  }
}

/** Extract the domain (origin) from a URL */
function getOrigin(url: string): string {
  try {
    return new URL(url).origin.toLowerCase();
  } catch {
    return "";
  }
}

/** Split an array into chunks */
function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

// ─── Core Logic ──────────────────────────────────────────────

/**
 * Fetch a page and extract all internal links (same origin).
 * Returns the set of normalized internal URLs found on the page.
 */
export async function extractInternalLinks(
  pageUrl: string,
  allowedOrigin: string
): Promise<{ links: string[]; error?: string }> {
  try {
    const response = await axios.get(pageUrl, {
      timeout: 15000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; AuditLens-Bot/1.0; +https://auditlens.app)",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      maxRedirects: 5,
      validateStatus: (status) => status < 400,
    });

    const contentType = response.headers["content-type"] || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return { links: [] };
    }

    const $ = cheerio.load(response.data);
    const links = new Set<string>();

    $("a[href]").each((_, el) => {
      const href = $(el).attr("href");
      if (!href) return;

      // Skip non-http links
      if (
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        href.startsWith("javascript:") ||
        href.startsWith("#")
      ) {
        return;
      }

      let absoluteUrl: string;
      try {
        absoluteUrl = new URL(href, pageUrl).toString();
      } catch {
        return;
      }

      const normalized = normalizeUrlForGraph(absoluteUrl);
      const linkOrigin = getOrigin(normalized);

      // Only keep internal links (same origin)
      if (linkOrigin === allowedOrigin) {
        links.add(normalized);
      }
    });

    return { links: Array.from(links) };
  } catch (err: any) {
    return {
      links: [],
      error: err.message || "Failed to fetch page",
    };
  }
}

/**
 * Build an inbound link graph from a set of URLs.
 * Crawls each URL, extracts internal links, and counts inbound references.
 */
export async function buildLinkGraph(
  urls: string[],
  concurrency: number = 3,
  onProgress?: (progress: CrawlProgress) => void
): Promise<{
  inboundMap: Map<string, Set<string>>;
  outboundMap: Map<string, string[]>;
  errors: Map<string, string>;
}> {
  // Determine the allowed origin from the first URL
  const allowedOrigin = getOrigin(urls[0]);

  // Normalize all sitemap URLs
  const normalizedUrls = urls.map(normalizeUrlForGraph);
  const urlSet = new Set(normalizedUrls);

  // inboundMap: target URL → set of source URLs that link to it
  const inboundMap = new Map<string, Set<string>>();
  // outboundMap: source URL → list of internal links found
  const outboundMap = new Map<string, string[]>();
  // errors: URL → error message
  const errors = new Map<string, string>();

  // Initialize inbound map for all known URLs
  for (const url of normalizedUrls) {
    inboundMap.set(url, new Set());
  }

  let completed = 0;
  const batches = chunkArray(normalizedUrls, concurrency);

  for (const batch of batches) {
    const results = await Promise.allSettled(
      batch.map(async (url) => {
        const result = await extractInternalLinks(url, allowedOrigin);
        return { url, ...result };
      })
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        const { url, links, error } = result.value;

        if (error) {
          errors.set(url, error);
        }

        outboundMap.set(url, links);

        // Register inbound links — only count links to pages in our URL set
        for (const targetUrl of links) {
          const normalizedTarget = normalizeUrlForGraph(targetUrl);
          if (urlSet.has(normalizedTarget)) {
            let inbound = inboundMap.get(normalizedTarget);
            if (!inbound) {
              inbound = new Set();
              inboundMap.set(normalizedTarget, inbound);
            }
            // Don't count self-links
            if (normalizedTarget !== url) {
              inbound.add(url);
            }
          }
        }
      }

      completed++;
      if (onProgress) {
        const currentUrl =
          result.status === "fulfilled" ? result.value.url : "unknown";
        onProgress({ completed, total: normalizedUrls.length, currentUrl });
      }
    }
  }

  return { inboundMap, outboundMap, errors };
}

/**
 * Classify a page's orphan severity based on inbound link count.
 */
export function classifySeverity(inboundCount: number): OrphanSeverity {
  if (inboundCount === 0) return "orphan";
  if (inboundCount <= 2) return "weak";
  return "healthy";
}

/**
 * Run a full orphan page analysis.
 * 1. Parse sitemap to get all URLs
 * 2. Crawl each page and extract internal links
 * 3. Build inbound link graph
 * 4. Identify orphan and near-orphan pages
 */
export async function detectOrphanPages(
  sitemapUrl: string,
  concurrency: number = 3,
  onProgress?: (progress: CrawlProgress) => void
): Promise<OrphanAnalysis> {
  const startedAt = new Date().toISOString();

  // Step 1: Parse sitemap
  const rawUrls = await parseSitemap(sitemapUrl);
  if (rawUrls.length === 0) {
    return {
      totalPages: 0,
      crawledPages: 0,
      failedCrawls: 0,
      orphanCount: 0,
      weakCount: 0,
      healthyCount: 0,
      pages: [],
      outboundMap: {},
      startedAt,
      completedAt: new Date().toISOString(),
    };
  }

  // Step 2 & 3: Crawl and build link graph
  const { inboundMap, outboundMap, errors } = await buildLinkGraph(
    rawUrls,
    concurrency,
    onProgress
  );

  // Step 4: Classify each page
  const pages: PageLinkData[] = [];
  let orphanCount = 0;
  let weakCount = 0;
  let healthyCount = 0;
  let failedCrawls = 0;

  const normalizedUrls = rawUrls.map(normalizeUrlForGraph);

  for (const url of normalizedUrls) {
    const inbound = inboundMap.get(url);
    const inboundCount = inbound ? inbound.size : 0;
    const inboundLinks = inbound ? Array.from(inbound) : [];
    const outbound = outboundMap.get(url);
    const outboundInternalCount = outbound ? outbound.length : 0;
    const severity = classifySeverity(inboundCount);
    const error = errors.get(url);

    if (error) failedCrawls++;

    if (severity === "orphan") orphanCount++;
    else if (severity === "weak") weakCount++;
    else healthyCount++;

    pages.push({
      url,
      inboundCount,
      inboundLinks,
      outboundInternalCount,
      severity,
      inSitemap: true,
      error,
    });
  }

  // Sort: orphans first, then weak, then healthy; within each group sort by inbound count ascending
  pages.sort((a, b) => {
    const severityOrder: Record<OrphanSeverity, number> = {
      orphan: 0,
      weak: 1,
      healthy: 2,
    };
    const sDiff = severityOrder[a.severity] - severityOrder[b.severity];
    if (sDiff !== 0) return sDiff;
    return a.inboundCount - b.inboundCount;
  });

  // Convert outboundMap from Map to plain object for serialization
  const outboundObj: Record<string, string[]> = {};
  outboundMap.forEach((links, url) => { outboundObj[url] = links; });

  return {
    totalPages: normalizedUrls.length,
    crawledPages: normalizedUrls.length - failedCrawls,
    failedCrawls,
    orphanCount,
    weakCount,
    healthyCount,
    pages,
    outboundMap: outboundObj,
    startedAt,
    completedAt: new Date().toISOString(),
  };
}

/**
 * Run orphan detection from a manually provided list of URLs (no sitemap).
 * Crawls each URL and builds the link graph.
 */
export async function detectOrphanPagesFromList(
  urls: string[],
  concurrency: number = 3,
  onProgress?: (progress: CrawlProgress) => void
): Promise<OrphanAnalysis> {
  const startedAt = new Date().toISOString();

  if (urls.length === 0) {
    return {
      totalPages: 0,
      crawledPages: 0,
      failedCrawls: 0,
      orphanCount: 0,
      weakCount: 0,
      healthyCount: 0,
      pages: [],
      outboundMap: {},
      startedAt,
      completedAt: new Date().toISOString(),
    };
  }

  const { inboundMap, outboundMap, errors } = await buildLinkGraph(
    urls,
    concurrency,
    onProgress
  );

  const pages: PageLinkData[] = [];
  let orphanCount = 0;
  let weakCount = 0;
  let healthyCount = 0;
  let failedCrawls = 0;

  const normalizedUrls = urls.map(normalizeUrlForGraph);

  for (const url of normalizedUrls) {
    const inbound = inboundMap.get(url);
    const inboundCount = inbound ? inbound.size : 0;
    const inboundLinks = inbound ? Array.from(inbound) : [];
    const outbound = outboundMap.get(url);
    const outboundInternalCount = outbound ? outbound.length : 0;
    const severity = classifySeverity(inboundCount);
    const error = errors.get(url);

    if (error) failedCrawls++;

    if (severity === "orphan") orphanCount++;
    else if (severity === "weak") weakCount++;
    else healthyCount++;

    pages.push({
      url,
      inboundCount,
      inboundLinks,
      outboundInternalCount,
      severity,
      inSitemap: false,
      error,
    });
  }

  pages.sort((a, b) => {
    const severityOrder: Record<OrphanSeverity, number> = {
      orphan: 0,
      weak: 1,
      healthy: 2,
    };
    const sDiff = severityOrder[a.severity] - severityOrder[b.severity];
    if (sDiff !== 0) return sDiff;
    return a.inboundCount - b.inboundCount;
  });

  // Convert outboundMap from Map to plain object for serialization
  const outboundObj: Record<string, string[]> = {};
  outboundMap.forEach((links, url) => { outboundObj[url] = links; });

  return {
    totalPages: normalizedUrls.length,
    crawledPages: normalizedUrls.length - failedCrawls,
    failedCrawls,
    orphanCount,
    weakCount,
    healthyCount,
    pages,
    outboundMap: outboundObj,
    startedAt,
    completedAt: new Date().toISOString(),
  };
}
