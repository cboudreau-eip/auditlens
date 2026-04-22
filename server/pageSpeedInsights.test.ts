import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import {
  fetchPageSpeedInsights,
  getLcpRating,
  getClsRating,
  getTbtRating,
  getFcpRating,
} from "./pageSpeedInsights";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, true);

beforeEach(() => {
  vi.clearAllMocks();
});

/** Build a minimal PSI API response */
function makePsiResponse(overrides: {
  performanceScore?: number;
  lcp?: number;
  fcp?: number;
  cls?: number;
  tbt?: number;
  speedIndex?: number;
  tti?: number;
  hasFieldData?: boolean;
  fieldLcp?: number;
  fieldCls?: number;
  fieldInp?: number;
  opportunities?: any[];
  diagnostics?: any[];
} = {}) {
  const {
    performanceScore = 0.85,
    lcp = 2100,
    fcp = 1200,
    cls = 0.05,
    tbt = 150,
    speedIndex = 3200,
    tti = 3500,
    hasFieldData = false,
    fieldLcp,
    fieldCls,
    fieldInp,
  } = overrides;

  const loadingExperience: any = {};
  if (hasFieldData) {
    loadingExperience.metrics = {};
    if (fieldLcp !== undefined) {
      loadingExperience.metrics.LARGEST_CONTENTFUL_PAINT_MS = { percentile: fieldLcp };
    }
    if (fieldCls !== undefined) {
      loadingExperience.metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE = { percentile: fieldCls * 100 };
    }
    if (fieldInp !== undefined) {
      loadingExperience.metrics.INTERACTION_TO_NEXT_PAINT = { percentile: fieldInp };
    }
  }

  return {
    data: {
      loadingExperience: hasFieldData ? loadingExperience : {},
      lighthouseResult: {
        categories: {
          performance: {
            score: performanceScore,
            auditRefs: [
              ...(overrides.opportunities || []).map((o: any) => ({ id: o.id, group: "load-opportunities" })),
              ...(overrides.diagnostics || []).map((d: any) => ({ id: d.id, group: "diagnostics" })),
            ],
          },
        },
        audits: {
          "largest-contentful-paint": { numericValue: lcp },
          "first-contentful-paint": { numericValue: fcp },
          "cumulative-layout-shift": { numericValue: cls },
          "total-blocking-time": { numericValue: tbt },
          "speed-index": { numericValue: speedIndex },
          interactive: { numericValue: tti },
          "final-screenshot": { details: { data: "data:image/jpeg;base64,abc" } },
          ...(overrides.opportunities || []).reduce((acc: any, o: any) => {
            acc[o.id] = {
              title: o.title,
              description: o.description || "",
              score: o.score,
              details: { overallSavingsMs: o.savingsMs, overallSavingsBytes: o.savingsBytes },
            };
            return acc;
          }, {}),
          ...(overrides.diagnostics || []).reduce((acc: any, d: any) => {
            acc[d.id] = {
              title: d.title,
              description: d.description || "",
              displayValue: d.displayValue,
              score: d.score,
            };
            return acc;
          }, {}),
        },
      },
    },
  };
}

describe("fetchPageSpeedInsights", () => {
  it("returns performance score and lab metrics", async () => {
    mockedAxios.get.mockResolvedValue(makePsiResponse({ performanceScore: 0.92, lcp: 1800, fcp: 900 }));

    const result = await fetchPageSpeedInsights("https://example.com", "mobile");

    expect(result.url).toBe("https://example.com");
    expect(result.strategy).toBe("mobile");
    expect(result.vitals.performanceScore).toBe(92);
    expect(result.vitals.lcp).toBe(1800);
    expect(result.vitals.fcp).toBe(900);
    expect(result.vitals.cls).toBe(0.05);
    expect(result.vitals.tbt).toBe(150);
    expect(result.vitals.speedIndex).toBe(3200);
    expect(result.vitals.tti).toBe(3500);
    expect(result.fetchedAt).toBeDefined();
  });

  it("includes field data when CrUX is available", async () => {
    mockedAxios.get.mockResolvedValue(
      makePsiResponse({
        hasFieldData: true,
        fieldLcp: 2400,
        fieldCls: 0.08,
        fieldInp: 180,
      })
    );

    const result = await fetchPageSpeedInsights("https://example.com");

    expect(result.vitals.hasFieldData).toBe(true);
    expect(result.vitals.fieldLcp).toBe(2400);
    expect(result.vitals.fieldCls).toBe(0.08);
    expect(result.vitals.fieldInp).toBe(180);
  });

  it("marks hasFieldData false when no CrUX data", async () => {
    mockedAxios.get.mockResolvedValue(makePsiResponse({ hasFieldData: false }));

    const result = await fetchPageSpeedInsights("https://example.com");

    expect(result.vitals.hasFieldData).toBe(false);
    expect(result.vitals.fieldLcp).toBeUndefined();
    expect(result.vitals.fieldCls).toBeUndefined();
    expect(result.vitals.fieldInp).toBeUndefined();
  });

  it("extracts opportunities sorted by savings", async () => {
    mockedAxios.get.mockResolvedValue(
      makePsiResponse({
        opportunities: [
          { id: "render-blocking-resources", title: "Eliminate render-blocking resources", score: 0.3, savingsMs: 800, savingsBytes: 50000 },
          { id: "unused-css-rules", title: "Reduce unused CSS", score: 0.5, savingsMs: 200, savingsBytes: 20000 },
        ],
      })
    );

    const result = await fetchPageSpeedInsights("https://example.com");

    expect(result.opportunities.length).toBe(2);
    // Sorted by savingsMs descending
    expect(result.opportunities[0].id).toBe("render-blocking-resources");
    expect(result.opportunities[0].savingsMs).toBe(800);
    expect(result.opportunities[1].id).toBe("unused-css-rules");
  });

  it("skips opportunities with score of 1 (passing)", async () => {
    mockedAxios.get.mockResolvedValue(
      makePsiResponse({
        opportunities: [
          { id: "passing-audit", title: "Already optimized", score: 1, savingsMs: 0 },
          { id: "failing-audit", title: "Needs work", score: 0.4, savingsMs: 500 },
        ],
      })
    );

    const result = await fetchPageSpeedInsights("https://example.com");

    expect(result.opportunities.length).toBe(1);
    expect(result.opportunities[0].id).toBe("failing-audit");
  });

  it("extracts diagnostics", async () => {
    mockedAxios.get.mockResolvedValue(
      makePsiResponse({
        diagnostics: [
          { id: "dom-size", title: "Avoid an excessive DOM size", displayValue: "1,234 elements", score: 0.6 },
        ],
      })
    );

    const result = await fetchPageSpeedInsights("https://example.com");

    expect(result.diagnostics.length).toBe(1);
    expect(result.diagnostics[0].title).toBe("Avoid an excessive DOM size");
    expect(result.diagnostics[0].displayValue).toBe("1,234 elements");
  });

  it("passes strategy parameter to API", async () => {
    mockedAxios.get.mockResolvedValue(makePsiResponse());

    await fetchPageSpeedInsights("https://example.com", "desktop");

    expect(mockedAxios.get).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        params: expect.objectContaining({ strategy: "desktop" }),
      })
    );
  });

  it("includes API key when PAGESPEED_API_KEY is set", async () => {
    process.env.PAGESPEED_API_KEY = "test-api-key";
    mockedAxios.get.mockResolvedValue(makePsiResponse());

    await fetchPageSpeedInsights("https://example.com");

    expect(mockedAxios.get).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        params: expect.objectContaining({ key: "test-api-key" }),
      })
    );

    delete process.env.PAGESPEED_API_KEY;
  });

  it("throws when no Lighthouse result is returned", async () => {
    mockedAxios.get.mockResolvedValue({ data: {} });

    await expect(fetchPageSpeedInsights("https://example.com")).rejects.toThrow(
      "No Lighthouse result returned"
    );
  });

  it("extracts screenshot thumbnail", async () => {
    mockedAxios.get.mockResolvedValue(makePsiResponse());

    const result = await fetchPageSpeedInsights("https://example.com");

    expect(result.vitals.screenshotThumbnail).toBe("data:image/jpeg;base64,abc");
  });
});

describe("Rating helpers", () => {
  it("getLcpRating returns correct ratings", () => {
    expect(getLcpRating(2000)).toBe("good");
    expect(getLcpRating(2500)).toBe("good");
    expect(getLcpRating(3000)).toBe("needs-improvement");
    expect(getLcpRating(4000)).toBe("needs-improvement");
    expect(getLcpRating(5000)).toBe("poor");
  });

  it("getClsRating returns correct ratings", () => {
    expect(getClsRating(0.05)).toBe("good");
    expect(getClsRating(0.1)).toBe("good");
    expect(getClsRating(0.15)).toBe("needs-improvement");
    expect(getClsRating(0.25)).toBe("needs-improvement");
    expect(getClsRating(0.5)).toBe("poor");
  });

  it("getTbtRating returns correct ratings", () => {
    expect(getTbtRating(100)).toBe("good");
    expect(getTbtRating(200)).toBe("good");
    expect(getTbtRating(400)).toBe("needs-improvement");
    expect(getTbtRating(600)).toBe("needs-improvement");
    expect(getTbtRating(800)).toBe("poor");
  });

  it("getFcpRating returns correct ratings", () => {
    expect(getFcpRating(1000)).toBe("good");
    expect(getFcpRating(1800)).toBe("good");
    expect(getFcpRating(2500)).toBe("needs-improvement");
    expect(getFcpRating(3000)).toBe("needs-improvement");
    expect(getFcpRating(4000)).toBe("poor");
  });
});
