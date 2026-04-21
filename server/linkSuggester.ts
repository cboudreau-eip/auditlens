/**
 * AuditLens — Link Suggestion Engine
 * For each orphan or weak page, suggests 2–3 existing pages on the site
 * that could reasonably add an internal link to it.
 *
 * Scoring is based on:
 *  1. URL path similarity (shared directory segments, slug keyword overlap)
 *  2. Outbound link capacity (pages with many outbound links are natural hubs)
 *  3. Topical affinity (keyword tokens extracted from URL slugs)
 */

import type { PageLinkData, OrphanSeverity } from "./orphanDetector";

// ─── Types ───────────────────────────────────────────────────

export interface LinkSuggestion {
  /** The URL of the page that should add a link */
  sourceUrl: string;
  /** Human-readable reason for the suggestion */
  reason: string;
  /** Relevance score (0–100, higher = better match) */
  score: number;
}

export interface PageWithSuggestions extends PageLinkData {
  suggestions: LinkSuggestion[];
}

// ─── Helpers ─────────────────────────────────────────────────

/** Extract the pathname from a URL, lowercased, without trailing slash */
export function extractPath(url: string): string {
  try {
    const u = new URL(url);
    let p = u.pathname.toLowerCase();
    if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
    return p;
  } catch {
    return url.toLowerCase();
  }
}

/** Split a URL path into directory segments (non-empty) */
export function getPathSegments(path: string): string[] {
  return path.split("/").filter(Boolean);
}

/**
 * Extract keyword tokens from a URL slug.
 * Splits on hyphens, underscores, dots, and slashes.
 * Filters out very short tokens and common stop words.
 */
const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "of", "in", "on", "at", "to", "for",
  "is", "it", "by", "with", "from", "as", "this", "that", "www", "com",
  "html", "htm", "php", "asp", "aspx", "jsp", "index", "page", "pages",
]);

export function extractKeywords(url: string): Set<string> {
  const path = extractPath(url);
  const tokens = path.split(/[-_./]+/).filter(Boolean);
  const keywords = new Set<string>();
  for (const t of tokens) {
    const lower = t.toLowerCase();
    if (lower.length >= 3 && !STOP_WORDS.has(lower) && !/^\d+$/.test(lower)) {
      keywords.add(lower);
    }
  }
  return keywords;
}

/**
 * Count shared path prefix segments between two paths.
 * e.g. /blog/seo/tips vs /blog/seo/guide → 2 shared segments
 */
export function sharedPrefixDepth(segmentsA: string[], segmentsB: string[]): number {
  let shared = 0;
  const len = Math.min(segmentsA.length, segmentsB.length);
  for (let i = 0; i < len; i++) {
    if (segmentsA[i] === segmentsB[i]) {
      shared++;
    } else {
      break;
    }
  }
  return shared;
}

/**
 * Compute keyword overlap between two sets.
 * Returns a value between 0 and 1 (Jaccard similarity).
 */
export function keywordOverlap(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 && setB.size === 0) return 0;
  let intersection = 0;
  const arrA = Array.from(setA);
  for (const w of arrA) {
    if (setB.has(w)) intersection++;
  }
  const union = new Set(arrA.concat(Array.from(setB))).size;
  return union > 0 ? intersection / union : 0;
}

// ─── Scoring ─────────────────────────────────────────────────

interface CandidateInfo {
  url: string;
  path: string;
  segments: string[];
  keywords: Set<string>;
  outboundCount: number;
  alreadyLinksTo: Set<string>;
}

/**
 * Score a candidate page as a potential link source for a target orphan page.
 * Returns a score from 0–100.
 */
export function scoreCandidate(
  target: { path: string; segments: string[]; keywords: Set<string> },
  candidate: CandidateInfo
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;

  // 1. Shared path prefix (max 40 points)
  //    Each shared segment is worth up to 15 points, capped at 40
  const shared = sharedPrefixDepth(target.segments, candidate.segments);
  if (shared > 0) {
    const pathScore = Math.min(shared * 15, 40);
    score += pathScore;
    reasons.push(`${shared} shared path segment${shared > 1 ? "s" : ""}`);
  }

  // 2. Keyword overlap (max 40 points)
  const kwOverlap = keywordOverlap(target.keywords, candidate.keywords);
  if (kwOverlap > 0) {
    const kwScore = Math.round(kwOverlap * 40);
    score += kwScore;
    // Find the actual overlapping keywords for the reason
    const overlapping: string[] = [];
    Array.from(target.keywords).forEach((w) => {
      if (candidate.keywords.has(w)) overlapping.push(w);
    });
    if (overlapping.length > 0) {
      reasons.push(`keyword match: ${overlapping.slice(0, 3).join(", ")}`);
    }
  }

  // 3. Hub bonus — pages with many outbound links get a small bonus (max 20 points)
  //    Idea: pages that already link to many pages are natural "hub" or "index" pages
  if (candidate.outboundCount >= 10) {
    score += 20;
    reasons.push("hub page (many outbound links)");
  } else if (candidate.outboundCount >= 5) {
    score += 12;
    reasons.push("well-connected page");
  } else if (candidate.outboundCount >= 2) {
    score += 5;
  }

  return { score: Math.min(score, 100), reasons };
}

// ─── Main Engine ─────────────────────────────────────────────

/**
 * Generate link suggestions for orphan and weak pages.
 *
 * @param pages - All pages from the orphan analysis
 * @param outboundMap - Map of source URL → list of internal links found on that page
 * @param maxSuggestions - Maximum suggestions per orphan page (default 3)
 * @param minScore - Minimum score threshold for a suggestion (default 10)
 */
export function generateLinkSuggestions(
  pages: PageLinkData[],
  outboundMap: Map<string, string[]>,
  maxSuggestions: number = 3,
  minScore: number = 10
): PageWithSuggestions[] {
  // Separate targets (orphan + weak) from candidates (all pages)
  const targets = pages.filter((p) => p.severity === "orphan" || p.severity === "weak");
  
  // Build candidate info for ALL pages (healthy pages are the best candidates,
  // but weak pages can also suggest links to orphans)
  const candidates: CandidateInfo[] = pages.map((p) => {
    const path = extractPath(p.url);
    const outbound = outboundMap.get(p.url) || [];
    return {
      url: p.url,
      path,
      segments: getPathSegments(path),
      keywords: extractKeywords(p.url),
      outboundCount: p.outboundInternalCount,
      alreadyLinksTo: new Set(outbound),
    };
  });

  // Pre-compute target info
  const targetInfoMap = new Map<string, { path: string; segments: string[]; keywords: Set<string> }>();
  for (const t of targets) {
    const path = extractPath(t.url);
    targetInfoMap.set(t.url, {
      path,
      segments: getPathSegments(path),
      keywords: extractKeywords(t.url),
    });
  }

  // For each page, compute suggestions if it's orphan or weak
  return pages.map((page) => {
    if (page.severity !== "orphan" && page.severity !== "weak") {
      return { ...page, suggestions: [] };
    }

    const targetInfo = targetInfoMap.get(page.url)!;
    const scored: LinkSuggestion[] = [];

    for (const candidate of candidates) {
      // Skip self
      if (candidate.url === page.url) continue;
      // Skip if candidate already links to this page
      if (candidate.alreadyLinksTo.has(page.url)) continue;

      const { score, reasons } = scoreCandidate(targetInfo, candidate);
      if (score >= minScore) {
        scored.push({
          sourceUrl: candidate.url,
          reason: reasons.join(" · "),
          score,
        });
      }
    }

    // Sort by score descending, take top N
    scored.sort((a, b) => b.score - a.score);
    const suggestions = scored.slice(0, maxSuggestions);

    return { ...page, suggestions };
  });
}
