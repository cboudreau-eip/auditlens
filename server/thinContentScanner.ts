/**
 * AuditLens -- Thin Content Scanner
 * Fetches pages and extracts content metrics: word count, reading time,
 * content-to-HTML ratio, heading count, image count, and link count.
 * Classifies pages as Thin / Adequate / Good based on a configurable threshold.
 */
import axios from "axios";
import * as cheerio from "cheerio";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type ContentStatus = "thin" | "adequate" | "good";

export interface ThinContentPage {
  url: string;
  wordCount: number;
  readingTimeMinutes: number;
  /** Ratio of visible text bytes to total HTML bytes (0-100%) */
  contentRatio: number;
  headingCount: number;
  imageCount: number;
  linkCount: number;
  title: string;
  status: ContentStatus;
  /** The first ~200 chars of body text as a snippet */
  snippet: string;
  error?: string;
  fetchedAt: string;
}

export interface ThinContentSummary {
  totalPages: number;
  completedPages: number;
  failedPages: number;
  thinPages: number;
  adequatePages: number;
  goodPages: number;
  averageWordCount: number;
  medianWordCount: number;
  /** Threshold used for classification */
  thinThreshold: number;
  adequateThreshold: number;
  pages: ThinContentPage[];
  startedAt: string;
  completedAt: string;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const WORDS_PER_MINUTE = 238; // average adult reading speed

function classifyContent(
  wordCount: number,
  thinThreshold: number,
  adequateThreshold: number
): ContentStatus {
  if (wordCount < thinThreshold) return "thin";
  if (wordCount < adequateThreshold) return "adequate";
  return "good";
}

function median(numbers: number[]): number {
  if (numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/* ------------------------------------------------------------------ */
/*  Single page scanner                                                */
/* ------------------------------------------------------------------ */

export async function scanPageContent(url: string): Promise<Omit<ThinContentPage, "status">> {
  try {
    const response = await axios.get(url, {
      timeout: 15000,
      headers: {
        "User-Agent": "AuditLens-Bot/1.0",
        Accept: "text/html, application/xhtml+xml, */*",
      },
      maxRedirects: 5,
      validateStatus: (s) => s < 400,
    });

    const html: string = typeof response.data === "string" ? response.data : String(response.data);
    const $ = cheerio.load(html);

    // Remove non-content elements
    $("script, style, noscript, svg, nav, footer, header, iframe, [aria-hidden='true']").remove();

    const bodyText = $("body").text().replace(/\s+/g, " ").trim();
    const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
    const readingTimeMinutes = Math.max(1, Math.round(wordCount / WORDS_PER_MINUTE));

    // Content-to-HTML ratio
    const textBytes = Buffer.byteLength(bodyText, "utf8");
    const htmlBytes = Buffer.byteLength(html, "utf8");
    const contentRatio = htmlBytes > 0 ? Math.round((textBytes / htmlBytes) * 100 * 10) / 10 : 0;

    // Heading count
    const headingCount = $("h1, h2, h3, h4, h5, h6").length;

    // Image count (in body)
    const imageCount = $("img").length;

    // Internal + external link count
    const linkCount = $("a[href]").length;

    // Title
    const title = $("title").first().text().trim() || "(No title)";

    // Snippet — first ~200 chars of body text
    const snippet = bodyText.substring(0, 200) + (bodyText.length > 200 ? "..." : "");

    return {
      url,
      wordCount,
      readingTimeMinutes,
      contentRatio,
      headingCount,
      imageCount,
      linkCount,
      title,
      snippet,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err: any) {
    return {
      url,
      wordCount: 0,
      readingTimeMinutes: 0,
      contentRatio: 0,
      headingCount: 0,
      imageCount: 0,
      linkCount: 0,
      title: "(Error)",
      snippet: "",
      error: err.message || "Failed to fetch page",
      fetchedAt: new Date().toISOString(),
    };
  }
}

/* ------------------------------------------------------------------ */
/*  Batch scanner                                                      */
/* ------------------------------------------------------------------ */

export async function scanThinContent(
  urls: string[],
  options: {
    thinThreshold?: number;
    adequateThreshold?: number;
    concurrency?: number;
  } = {}
): Promise<ThinContentSummary> {
  const thinThreshold = options.thinThreshold ?? 300;
  const adequateThreshold = options.adequateThreshold ?? 600;
  const concurrency = options.concurrency ?? 5;
  const startedAt = new Date().toISOString();

  const pages: ThinContentPage[] = [];

  // Process in batches with concurrency control
  for (let i = 0; i < urls.length; i += concurrency) {
    const batch = urls.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((url) => scanPageContent(url)));

    for (const result of results) {
      const status = result.error
        ? ("thin" as ContentStatus) // errored pages are treated as thin
        : classifyContent(result.wordCount, thinThreshold, adequateThreshold);

      pages.push({ ...result, status });
    }
  }

  // Aggregate stats
  const completedPages = pages.filter((p) => !p.error).length;
  const failedPages = pages.filter((p) => !!p.error).length;
  const successfulWordCounts = pages.filter((p) => !p.error).map((p) => p.wordCount);

  const thinPages = pages.filter((p) => p.status === "thin").length;
  const adequatePages = pages.filter((p) => p.status === "adequate").length;
  const goodPages = pages.filter((p) => p.status === "good").length;

  const averageWordCount =
    successfulWordCounts.length > 0
      ? Math.round(successfulWordCounts.reduce((a, b) => a + b, 0) / successfulWordCounts.length)
      : 0;

  const medianWordCount = median(successfulWordCounts);

  return {
    totalPages: pages.length,
    completedPages,
    failedPages,
    thinPages,
    adequatePages,
    goodPages,
    averageWordCount,
    medianWordCount,
    thinThreshold,
    adequateThreshold,
    pages,
    startedAt,
    completedAt: new Date().toISOString(),
  };
}
