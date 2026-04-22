/**
 * AuditLens — PageSpeed Insights Integration
 * Fetches real Core Web Vitals (LCP, FID/INP, CLS, FCP, TTFB) from
 * Google PageSpeed Insights API v5.
 *
 * The public API allows a limited number of requests without an API key.
 * When a key is provided via env PAGESPEED_API_KEY, it is included for
 * higher quotas.
 */
import axios from "axios";

const PSI_API = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";

export interface CoreWebVitals {
  /** Performance score 0-100 from Lighthouse */
  performanceScore: number;
  /** Largest Contentful Paint in ms */
  lcp: number;
  /** First Contentful Paint in ms */
  fcp: number;
  /** Cumulative Layout Shift (unitless) */
  cls: number;
  /** Total Blocking Time in ms (lab proxy for INP) */
  tbt: number;
  /** Speed Index in ms */
  speedIndex: number;
  /** Time to Interactive in ms */
  tti: number;
  /** Whether field (CrUX) data was available */
  hasFieldData: boolean;
  /** Field LCP in ms (from CrUX), if available */
  fieldLcp?: number;
  /** Field CLS (from CrUX), if available */
  fieldCls?: number;
  /** Field INP in ms (from CrUX), if available */
  fieldInp?: number;
  /** Raw screenshot thumbnail (data URI) */
  screenshotThumbnail?: string;
}

export interface PageSpeedResult {
  url: string;
  strategy: "mobile" | "desktop";
  vitals: CoreWebVitals;
  opportunities: PageSpeedOpportunity[];
  diagnostics: PageSpeedDiagnostic[];
  fetchedAt: string;
}

export interface PageSpeedOpportunity {
  id: string;
  title: string;
  description: string;
  /** Estimated savings in ms */
  savingsMs?: number;
  /** Estimated savings in bytes */
  savingsBytes?: number;
  score: number;
}

export interface PageSpeedDiagnostic {
  id: string;
  title: string;
  description: string;
  displayValue?: string;
  score: number | null;
}

/**
 * Fetch PageSpeed Insights data for a URL.
 * @param url - The page URL to analyze
 * @param strategy - "mobile" or "desktop"
 * @returns PageSpeedResult with Core Web Vitals and opportunities
 */
export async function fetchPageSpeedInsights(
  url: string,
  strategy: "mobile" | "desktop" = "mobile"
): Promise<PageSpeedResult> {
  const apiKey = process.env.PAGESPEED_API_KEY || "";

  const params: Record<string, string> = {
    url,
    strategy,
    category: "performance",
  };
  if (apiKey) {
    params.key = apiKey;
  }

  const response = await axios.get(PSI_API, {
    params,
    timeout: 60000, // PSI can take up to 60s
  });

  const data = response.data;
  const lighthouse = data.lighthouseResult;

  if (!lighthouse) {
    throw new Error("No Lighthouse result returned from PageSpeed Insights");
  }

  // Extract lab metrics from Lighthouse audits
  const audits = lighthouse.audits || {};
  const categories = lighthouse.categories || {};

  const performanceScore = Math.round(
    (categories.performance?.score ?? 0) * 100
  );

  const lcp = audits["largest-contentful-paint"]?.numericValue ?? 0;
  const fcp = audits["first-contentful-paint"]?.numericValue ?? 0;
  const cls = audits["cumulative-layout-shift"]?.numericValue ?? 0;
  const tbt = audits["total-blocking-time"]?.numericValue ?? 0;
  const speedIndex = audits["speed-index"]?.numericValue ?? 0;
  const tti = audits["interactive"]?.numericValue ?? 0;

  // Extract field data (CrUX) if available
  const loadingExperience = data.loadingExperience;
  let hasFieldData = false;
  let fieldLcp: number | undefined;
  let fieldCls: number | undefined;
  let fieldInp: number | undefined;

  if (loadingExperience?.metrics) {
    const metrics = loadingExperience.metrics;
    hasFieldData = true;

    if (metrics.LARGEST_CONTENTFUL_PAINT_MS) {
      fieldLcp = metrics.LARGEST_CONTENTFUL_PAINT_MS.percentile;
    }
    if (metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE) {
      fieldCls = metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100; // CrUX reports CLS * 100
    }
    if (metrics.INTERACTION_TO_NEXT_PAINT) {
      fieldInp = metrics.INTERACTION_TO_NEXT_PAINT.percentile;
    }
  }

  // Extract screenshot thumbnail
  const screenshotThumbnail =
    audits["final-screenshot"]?.details?.data || undefined;

  // Extract opportunities (actionable improvements)
  const opportunities: PageSpeedOpportunity[] = [];
  const opportunityAudits = lighthouse.categories?.performance?.auditRefs
    ?.filter((ref: any) => ref.group === "load-opportunities")
    ?.map((ref: any) => ref.id) || [];

  for (const auditId of opportunityAudits) {
    const audit = audits[auditId];
    if (!audit || audit.score === 1) continue; // Skip passing audits

    opportunities.push({
      id: auditId,
      title: audit.title || auditId,
      description: audit.description || "",
      savingsMs: audit.details?.overallSavingsMs,
      savingsBytes: audit.details?.overallSavingsBytes,
      score: Math.round((audit.score ?? 0) * 100),
    });
  }

  // Sort by savings (most impactful first)
  opportunities.sort((a, b) => (b.savingsMs ?? 0) - (a.savingsMs ?? 0));

  // Extract diagnostics
  const diagnostics: PageSpeedDiagnostic[] = [];
  const diagnosticAudits = lighthouse.categories?.performance?.auditRefs
    ?.filter((ref: any) => ref.group === "diagnostics")
    ?.map((ref: any) => ref.id) || [];

  for (const auditId of diagnosticAudits) {
    const audit = audits[auditId];
    if (!audit) continue;

    diagnostics.push({
      id: auditId,
      title: audit.title || auditId,
      description: audit.description || "",
      displayValue: audit.displayValue,
      score: audit.score !== undefined ? Math.round((audit.score ?? 0) * 100) : null,
    });
  }

  return {
    url,
    strategy,
    vitals: {
      performanceScore,
      lcp: Math.round(lcp),
      fcp: Math.round(fcp),
      cls: parseFloat(cls.toFixed(3)),
      tbt: Math.round(tbt),
      speedIndex: Math.round(speedIndex),
      tti: Math.round(tti),
      hasFieldData,
      fieldLcp,
      fieldCls,
      fieldInp,
      screenshotThumbnail,
    },
    opportunities,
    diagnostics,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Get a human-readable rating for a metric value.
 */
export function getLcpRating(ms: number): "good" | "needs-improvement" | "poor" {
  if (ms <= 2500) return "good";
  if (ms <= 4000) return "needs-improvement";
  return "poor";
}

export function getClsRating(value: number): "good" | "needs-improvement" | "poor" {
  if (value <= 0.1) return "good";
  if (value <= 0.25) return "needs-improvement";
  return "poor";
}

export function getTbtRating(ms: number): "good" | "needs-improvement" | "poor" {
  if (ms <= 200) return "good";
  if (ms <= 600) return "needs-improvement";
  return "poor";
}

export function getFcpRating(ms: number): "good" | "needs-improvement" | "poor" {
  if (ms <= 1800) return "good";
  if (ms <= 3000) return "needs-improvement";
  return "poor";
}
