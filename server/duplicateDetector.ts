/**
 * AuditLens — Duplicate Content Detector
 *
 * Crawls a set of URLs, extracts main body text (stripping nav/footer/boilerplate),
 * generates n-gram shingles, computes Jaccard similarity between all page pairs,
 * and clusters near-duplicate pages together.
 */
import axios from "axios";
import * as cheerio from "cheerio";
import { parseSitemap } from "./bulkAudit";

// ─── Types ───────────────────────────────────────────────────

export type DuplicateSeverity = "exact" | "near-duplicate" | "similar" | "unique";

export interface PageText {
  url: string;
  title: string;
  wordCount: number;
  text: string;          // cleaned body text
  shingles: Set<string>; // n-gram shingle set
  error?: string;
}

export interface PagePair {
  urlA: string;
  urlB: string;
  titleA: string;
  titleB: string;
  similarity: number;    // 0-100 percentage
  severity: DuplicateSeverity;
  sharedShingles: number;
  totalShingles: number;
}

export interface DuplicateGroup {
  id: number;
  severity: DuplicateSeverity;
  highestSimilarity: number;
  pages: { url: string; title: string; wordCount: number }[];
  pairs: PagePair[];
}

export interface DuplicateAnalysis {
  totalPages: number;
  crawledPages: number;
  failedCrawls: number;
  duplicateGroups: number;
  exactDuplicates: number;
  nearDuplicates: number;
  similarPages: number;
  uniquePages: number;
  groups: DuplicateGroup[];
  failedUrls: { url: string; error: string }[];
  startedAt: string;
  completedAt: string;
}

// ─── Configuration ──────────────────────────────────────────

const SHINGLE_SIZE = 5;            // 5-word shingles
const EXACT_THRESHOLD = 95;        // ≥95% = exact duplicate
const NEAR_DUPLICATE_THRESHOLD = 70; // ≥70% = near-duplicate
const SIMILAR_THRESHOLD = 50;      // ≥50% = similar
const CONCURRENCY = 5;
const REQUEST_TIMEOUT = 12_000;

// ─── Text Extraction ────────────────────────────────────────

/**
 * Extract main body text from HTML, stripping boilerplate elements
 * (nav, header, footer, sidebar, scripts, styles, ads, etc.)
 */
export function extractBodyText(html: string): { title: string; text: string } {
  const $ = cheerio.load(html);

  // Extract title
  const title = $("title").first().text().trim() || $("h1").first().text().trim() || "";

  // Remove boilerplate elements
  const removeSelectors = [
    "script", "style", "noscript", "iframe",
    "nav", "header", "footer",
    "[role='navigation']", "[role='banner']", "[role='contentinfo']",
    ".nav", ".navbar", ".header", ".footer", ".sidebar",
    ".menu", ".breadcrumb", ".pagination",
    ".cookie-banner", ".cookie-consent",
    ".ad", ".ads", ".advertisement", "[class*='ad-']",
    ".social-share", ".social-links",
    ".comment", ".comments", "#comments",
    "form",
  ];

  removeSelectors.forEach((sel) => $(sel).remove());

  // Try to find main content area first
  let text = "";
  const mainSelectors = [
    "main", "article", "[role='main']",
    ".content", ".post-content", ".entry-content",
    ".article-body", ".page-content", "#content",
  ];

  for (const sel of mainSelectors) {
    const el = $(sel).first();
    if (el.length && el.text().trim().length > 100) {
      text = el.text();
      break;
    }
  }

  // Fallback to body
  if (!text) {
    text = $("body").text();
  }

  // Clean up whitespace
  text = text
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  return { title, text };
}

// ─── Shingling ──────────────────────────────────────────────

/**
 * Generate a set of n-gram word shingles from text.
 * Each shingle is a sequence of SHINGLE_SIZE consecutive words.
 */
export function generateShingles(text: string, shingleSize: number = SHINGLE_SIZE): Set<string> {
  const shingles = new Set<string>();
  if (!text || text.trim().length === 0) return shingles;

  // Tokenize: split on whitespace, keep only alphanumeric words
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 0);

  if (words.length < shingleSize) {
    // If fewer words than shingle size, use all words as one shingle
    if (words.length > 0) {
      shingles.add(words.join(" "));
    }
    return shingles;
  }

  for (let i = 0; i <= words.length - shingleSize; i++) {
    const shingle = words.slice(i, i + shingleSize).join(" ");
    shingles.add(shingle);
  }

  return shingles;
}

// ─── Similarity ─────────────────────────────────────────────

/**
 * Compute Jaccard similarity between two shingle sets.
 * Returns a percentage (0-100).
 */
export function jaccardSimilarity(setA: Set<string>, setB: Set<string>): { similarity: number; shared: number; total: number } {
  if (setA.size === 0 && setB.size === 0) return { similarity: 100, shared: 0, total: 0 };
  if (setA.size === 0 || setB.size === 0) return { similarity: 0, shared: 0, total: Math.max(setA.size, setB.size) };

  let intersection = 0;
  // Iterate over the smaller set for efficiency
  const [smaller, larger] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const shingle of Array.from(smaller)) {
    if (larger.has(shingle)) intersection++;
  }

  const union = setA.size + setB.size - intersection;
  const similarity = union === 0 ? 0 : Math.round((intersection / union) * 10000) / 100;

  return { similarity, shared: intersection, total: union };
}

/**
 * Classify similarity into severity level.
 */
export function classifySimilarity(similarity: number): DuplicateSeverity {
  if (similarity >= EXACT_THRESHOLD) return "exact";
  if (similarity >= NEAR_DUPLICATE_THRESHOLD) return "near-duplicate";
  if (similarity >= SIMILAR_THRESHOLD) return "similar";
  return "unique";
}

// ─── Page Crawling ──────────────────────────────────────────

/**
 * Fetch a page and extract its text content + shingles.
 */
async function crawlPageText(url: string): Promise<PageText> {
  try {
    const resp = await axios.get(url, {
      timeout: REQUEST_TIMEOUT,
      headers: {
        "User-Agent": "AuditLens-DuplicateDetector/1.0",
        Accept: "text/html",
      },
      maxRedirects: 5,
      validateStatus: (s) => s < 400,
    });

    const html = typeof resp.data === "string" ? resp.data : String(resp.data);
    const { title, text } = extractBodyText(html);
    const words = text.split(/\s+/).filter((w) => w.length > 0);
    const shingles = generateShingles(text);

    return { url, title, wordCount: words.length, text, shingles };
  } catch (err: any) {
    const msg = err.code === "ECONNABORTED" ? "Timeout" : err.message || "Fetch failed";
    return { url, title: "", wordCount: 0, text: "", shingles: new Set(), error: msg };
  }
}

// ─── Clustering ─────────────────────────────────────────────

/**
 * Build duplicate groups using Union-Find.
 * Pages connected by similarity ≥ SIMILAR_THRESHOLD are grouped together.
 */
function clusterDuplicates(
  pages: PageText[],
  pairs: PagePair[]
): DuplicateGroup[] {
  // Union-Find
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    if (parent.get(x) !== x) parent.set(x, find(parent.get(x)!));
    return parent.get(x)!;
  };
  const union = (a: string, b: string) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  // Initialize all pages
  for (const p of pages) {
    if (!p.error) parent.set(p.url, p.url);
  }

  // Union pages that are similar
  for (const pair of pairs) {
    if (pair.severity !== "unique") {
      union(pair.urlA, pair.urlB);
    }
  }

  // Group by root
  const groupMap = new Map<string, Set<string>>();
  for (const p of pages) {
    if (p.error) continue;
    const root = find(p.url);
    if (!groupMap.has(root)) groupMap.set(root, new Set());
    groupMap.get(root)!.add(p.url);
  }

  // Build group objects (only groups with 2+ pages)
  const pageMap = new Map(pages.map((p) => [p.url, p]));
  const groups: DuplicateGroup[] = [];
  let groupId = 1;

  for (const [, members] of Array.from(groupMap.entries())) {
    if (members.size < 2) continue;

    const groupPairs = pairs.filter(
      (p) => members.has(p.urlA) && members.has(p.urlB) && p.severity !== "unique"
    );

    const highestSimilarity = Math.max(...groupPairs.map((p) => p.similarity), 0);
    const worstSeverity = groupPairs.reduce<DuplicateSeverity>((worst, p) => {
      const order: DuplicateSeverity[] = ["exact", "near-duplicate", "similar", "unique"];
      return order.indexOf(p.severity) < order.indexOf(worst) ? p.severity : worst;
    }, "unique" as DuplicateSeverity);

    groups.push({
      id: groupId++,
      severity: worstSeverity,
      highestSimilarity,
      pages: Array.from(members).map((url: string) => {
        const pg = pageMap.get(url)!;
        return { url: pg.url, title: pg.title, wordCount: pg.wordCount };
      }),
      pairs: groupPairs.sort((a, b) => b.similarity - a.similarity),
    });
  }

  // Sort: exact first, then near-duplicate, then similar
  const severityOrder: Record<DuplicateSeverity, number> = { exact: 0, "near-duplicate": 1, similar: 2, unique: 3 };
  groups.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || b.highestSimilarity - a.highestSimilarity);

  return groups;
}

// ─── Main Analysis ──────────────────────────────────────────

/**
 * Run duplicate content analysis on a list of URLs.
 * Crawls each page, extracts text, generates shingles,
 * compares all pairs, and clusters duplicates.
 */
export async function detectDuplicates(urls: string[]): Promise<DuplicateAnalysis> {
  const startedAt = new Date().toISOString();

  // Deduplicate URLs
  const urlSet = new Set(urls.map((u) => u.trim()).filter(Boolean));
  const uniqueUrls = Array.from(urlSet);

  // Crawl with concurrency control
  const pages: PageText[] = [];
  for (let i = 0; i < uniqueUrls.length; i += CONCURRENCY) {
    const batch = uniqueUrls.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map(crawlPageText));
    pages.push(...results);
  }

  const successPages = pages.filter((p) => !p.error);
  const failedPages = pages.filter((p) => !!p.error);

  // Compare all pairs
  const pairs: PagePair[] = [];
  for (let i = 0; i < successPages.length; i++) {
    for (let j = i + 1; j < successPages.length; j++) {
      const a = successPages[i];
      const b = successPages[j];
      const { similarity, shared, total } = jaccardSimilarity(a.shingles, b.shingles);
      const severity = classifySimilarity(similarity);

      // Only store pairs that are at least "similar"
      if (severity !== "unique") {
        pairs.push({
          urlA: a.url,
          urlB: b.url,
          titleA: a.title,
          titleB: b.title,
          similarity,
          severity,
          sharedShingles: shared,
          totalShingles: total,
        });
      }
    }
  }

  // Cluster
  const groups = clusterDuplicates(successPages, pairs);

  // Count pages in duplicate groups
  const pagesInGroupsSet = new Set<string>();
  groups.forEach((g) => g.pages.forEach((p) => pagesInGroupsSet.add(p.url)));

  const exactDuplicates = groups.filter((g) => g.severity === "exact").length;
  const nearDuplicates = groups.filter((g) => g.severity === "near-duplicate").length;
  const similarPages = groups.filter((g) => g.severity === "similar").length;
  const uniquePages = successPages.length - pagesInGroupsSet.size;

  return {
    totalPages: uniqueUrls.length,
    crawledPages: successPages.length,
    failedCrawls: failedPages.length,
    duplicateGroups: groups.length,
    exactDuplicates,
    nearDuplicates,
    similarPages,
    uniquePages,
    groups,
    failedUrls: failedPages.map((p) => ({ url: p.url, error: p.error! })),
    startedAt,
    completedAt: new Date().toISOString(),
  };
}

/**
 * Run duplicate detection from a sitemap URL.
 */
export async function detectDuplicatesFromSitemap(sitemapUrl: string): Promise<DuplicateAnalysis> {
  const urls = await parseSitemap(sitemapUrl);
  if (urls.length === 0) {
    throw new Error("No URLs found in sitemap");
  }
  return detectDuplicates(urls);
}

/**
 * Run duplicate detection from a newline-separated URL list.
 */
export async function detectDuplicatesFromList(urlText: string): Promise<DuplicateAnalysis> {
  const urls = urlText
    .split(/[\n\r]+/)
    .map((u) => u.trim())
    .filter((u) => u.length > 0 && (u.startsWith("http://") || u.startsWith("https://")));

  if (urls.length < 2) {
    throw new Error("At least 2 valid URLs are required for duplicate detection");
  }
  return detectDuplicates(urls);
}

/**
 * Get the extracted text for two URLs for side-by-side comparison.
 */
export async function getPageTexts(urlA: string, urlB: string): Promise<{ a: PageText; b: PageText; similarity: number; severity: DuplicateSeverity }> {
  const [a, b] = await Promise.all([crawlPageText(urlA), crawlPageText(urlB)]);
  const { similarity } = jaccardSimilarity(a.shingles, b.shingles);
  return { a, b, similarity, severity: classifySimilarity(similarity) };
}
