/**
 * AuditLens — PageSpeed Insights Page
 * Fetches real Core Web Vitals from Google PageSpeed Insights API
 * and displays performance score, metrics, opportunities, and diagnostics.
 */
import React, { useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { trpc } from "@/lib/trpc";
import {
  Gauge,
  Globe,
  Smartphone,
  Monitor,
  Loader2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Zap,
  LayoutDashboard,
  ArrowRight,
} from "lucide-react";

type Strategy = "mobile" | "desktop";

interface CoreWebVitals {
  performanceScore: number;
  lcp: number;
  fcp: number;
  cls: number;
  tbt: number;
  speedIndex: number;
  tti: number;
  hasFieldData: boolean;
  fieldLcp?: number;
  fieldCls?: number;
  fieldInp?: number;
  screenshotThumbnail?: string;
}

interface Opportunity {
  id: string;
  title: string;
  description: string;
  savingsMs?: number;
  savingsBytes?: number;
  score: number;
}

interface Diagnostic {
  id: string;
  title: string;
  description: string;
  displayValue?: string;
  score: number | null;
}

interface PageSpeedResult {
  url: string;
  strategy: Strategy;
  vitals: CoreWebVitals;
  opportunities: Opportunity[];
  diagnostics: Diagnostic[];
  fetchedAt: string;
}

function getScoreColor(score: number): string {
  if (score >= 90) return "#00F0FF";
  if (score >= 50) return "#FBBF24";
  return "#EF4444";
}

function getMetricRating(metric: string, value: number): { label: string; color: string } {
  const thresholds: Record<string, [number, number]> = {
    lcp: [2500, 4000],
    fcp: [1800, 3000],
    cls: [0.1, 0.25],
    tbt: [200, 600],
    speedIndex: [3400, 5800],
    tti: [3800, 7300],
    inp: [200, 500],
  };
  const [good, poor] = thresholds[metric] || [0, 0];
  if (value <= good) return { label: "Good", color: "#34D399" };
  if (value <= poor) return { label: "Needs Improvement", color: "#FBBF24" };
  return { label: "Poor", color: "#EF4444" };
}

function formatMs(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.round(ms)} ms`;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

export default function PageSpeed() {
  const [url, setUrl] = useState("");
  const [strategy, setStrategy] = useState<Strategy>("mobile");
  const [result, setResult] = useState<PageSpeedResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedOpp, setExpandedOpp] = useState<string | null>(null);
  const [expandedDiag, setExpandedDiag] = useState<string | null>(null);

  const analyzeMutation = trpc.pageSpeed.analyze.useMutation();

  const handleAnalyze = async () => {
    if (!url.trim()) return;
    let normalizedUrl = url.trim();
    if (!normalizedUrl.startsWith("http")) {
      normalizedUrl = "https://" + normalizedUrl;
    }
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await analyzeMutation.mutateAsync({
        url: normalizedUrl,
        strategy,
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message || "Failed to fetch PageSpeed data");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Gauge size={24} style={{ color: "#00F0FF" }} />
              PageSpeed Insights
            </h1>
            <p className="text-[#64748B] text-sm mt-1">
              Measure real Core Web Vitals using Google PageSpeed Insights API
            </p>
          </div>

          {/* Input Section */}
          <div
            className="rounded-xl p-6 mb-6"
            style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
          >
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <label className="text-sm text-[#94A3B8] mb-1 block">Page URL</label>
                <div className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: "#0B1120", border: "1px solid rgba(0,240,255,0.12)" }}>
                  <Globe size={16} className="text-[#64748B]" />
                  <input
                    type="text"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                    placeholder="https://example.com"
                    className="flex-1 bg-transparent text-white text-sm outline-none placeholder:text-[#475569]"
                  />
                </div>
              </div>

              {/* Strategy Toggle */}
              <div>
                <label className="text-sm text-[#94A3B8] mb-1 block">Device</label>
                <div className="flex rounded-lg overflow-hidden" style={{ border: "1px solid rgba(0,240,255,0.12)" }}>
                  <button
                    onClick={() => setStrategy("mobile")}
                    className="flex items-center gap-1.5 px-3 py-2 text-sm transition-colors"
                    style={{
                      background: strategy === "mobile" ? "rgba(0,240,255,0.15)" : "#0B1120",
                      color: strategy === "mobile" ? "#00F0FF" : "#64748B",
                    }}
                  >
                    <Smartphone size={14} /> Mobile
                  </button>
                  <button
                    onClick={() => setStrategy("desktop")}
                    className="flex items-center gap-1.5 px-3 py-2 text-sm transition-colors"
                    style={{
                      background: strategy === "desktop" ? "rgba(0,240,255,0.15)" : "#0B1120",
                      color: strategy === "desktop" ? "#00F0FF" : "#64748B",
                    }}
                  >
                    <Monitor size={14} /> Desktop
                  </button>
                </div>
              </div>

              <button
                onClick={handleAnalyze}
                disabled={isLoading || !url.trim()}
                className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-opacity disabled:opacity-50"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                {isLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Zap size={16} />
                )}
                {isLoading ? "Analyzing..." : "Analyze"}
              </button>
            </div>

            {/* Loading State */}
            {isLoading && (
              <div className="mt-4 flex items-center gap-3 text-[#64748B] text-sm">
                <Loader2 size={16} className="animate-spin" style={{ color: "#00F0FF" }} />
                Running Lighthouse audit via Google PageSpeed Insights API. This typically takes 15-30 seconds...
              </div>
            )}

            {/* Error State */}
            {error && (
              <div className="mt-4 flex items-center gap-2 text-red-400 text-sm">
                <XCircle size={16} />
                {error}
              </div>
            )}
          </div>

          {/* Results */}
          {result && (
            <>
              {/* Performance Score + Core Metrics */}
              <div className="grid grid-cols-5 gap-4 mb-6">
                {/* Performance Score Circle */}
                <div
                  className="rounded-xl p-6 flex flex-col items-center justify-center"
                  style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
                >
                  <svg width="120" height="120" viewBox="0 0 120 120">
                    <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="8" />
                    <circle
                      cx="60" cy="60" r="52" fill="none"
                      stroke={getScoreColor(result.vitals.performanceScore)}
                      strokeWidth="8" strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 52}
                      strokeDashoffset={2 * Math.PI * 52 * (1 - result.vitals.performanceScore / 100)}
                      style={{ transform: "rotate(-90deg)", transformOrigin: "center", transition: "stroke-dashoffset 1s ease" }}
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center" style={{ marginTop: "-72px" }}>
                    <span className="text-3xl font-bold" style={{ color: getScoreColor(result.vitals.performanceScore) }}>
                      {result.vitals.performanceScore}
                    </span>
                  </div>
                  <span className="text-xs text-[#64748B] mt-2">Performance</span>
                  <span className="text-xs mt-1" style={{ color: getScoreColor(result.vitals.performanceScore) }}>
                    {result.vitals.performanceScore >= 90 ? "Good" : result.vitals.performanceScore >= 50 ? "Needs Work" : "Poor"}
                  </span>
                </div>

                {/* LCP */}
                <MetricCard
                  label="LCP"
                  sublabel="Largest Contentful Paint"
                  value={formatMs(result.vitals.lcp)}
                  rating={getMetricRating("lcp", result.vitals.lcp)}
                  fieldValue={result.vitals.fieldLcp ? formatMs(result.vitals.fieldLcp) : undefined}
                />

                {/* FCP */}
                <MetricCard
                  label="FCP"
                  sublabel="First Contentful Paint"
                  value={formatMs(result.vitals.fcp)}
                  rating={getMetricRating("fcp", result.vitals.fcp)}
                />

                {/* TBT */}
                <MetricCard
                  label="TBT"
                  sublabel="Total Blocking Time"
                  value={formatMs(result.vitals.tbt)}
                  rating={getMetricRating("tbt", result.vitals.tbt)}
                />

                {/* CLS */}
                <MetricCard
                  label="CLS"
                  sublabel="Cumulative Layout Shift"
                  value={result.vitals.cls.toFixed(3)}
                  rating={getMetricRating("cls", result.vitals.cls)}
                  fieldValue={result.vitals.fieldCls !== undefined ? result.vitals.fieldCls.toFixed(3) : undefined}
                />
              </div>

              {/* Additional Metrics Row */}
              <div className="grid grid-cols-3 gap-4 mb-6">
                <MetricCard
                  label="Speed Index"
                  sublabel="Visual completeness"
                  value={formatMs(result.vitals.speedIndex)}
                  rating={getMetricRating("speedIndex", result.vitals.speedIndex)}
                />
                <MetricCard
                  label="TTI"
                  sublabel="Time to Interactive"
                  value={formatMs(result.vitals.tti)}
                  rating={getMetricRating("tti", result.vitals.tti)}
                />
                {result.vitals.fieldInp !== undefined && (
                  <MetricCard
                    label="INP (Field)"
                    sublabel="Interaction to Next Paint"
                    value={formatMs(result.vitals.fieldInp)}
                    rating={getMetricRating("inp", result.vitals.fieldInp)}
                  />
                )}
                {result.vitals.fieldInp === undefined && (
                  <div
                    className="rounded-xl p-5 flex flex-col items-center justify-center"
                    style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
                  >
                    <span className="text-xs text-[#64748B] mb-1">INP (Field)</span>
                    <span className="text-lg text-[#475569]">N/A</span>
                    <span className="text-xs text-[#475569] mt-1">No CrUX data</span>
                  </div>
                )}
              </div>

              {/* Opportunities */}
              {result.opportunities.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                    <Zap size={18} style={{ color: "#FBBF24" }} />
                    Opportunities ({result.opportunities.length})
                  </h2>
                  <div className="space-y-2">
                    {result.opportunities.map((opp) => (
                      <div
                        key={opp.id}
                        className="rounded-lg overflow-hidden"
                        style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.06)" }}
                      >
                        <button
                          onClick={() => setExpandedOpp(expandedOpp === opp.id ? null : opp.id)}
                          className="w-full flex items-center justify-between px-4 py-3 text-left"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className="w-2 h-2 rounded-full"
                              style={{ background: opp.score < 50 ? "#EF4444" : "#FBBF24" }}
                            />
                            <span className="text-sm text-white">{opp.title}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            {opp.savingsMs !== undefined && opp.savingsMs > 0 && (
                              <span className="text-xs px-2 py-0.5 rounded" style={{ background: "rgba(251,191,36,0.1)", color: "#FBBF24" }}>
                                <Clock size={10} className="inline mr-1" />
                                {formatMs(opp.savingsMs)}
                              </span>
                            )}
                            {opp.savingsBytes !== undefined && opp.savingsBytes > 0 && (
                              <span className="text-xs px-2 py-0.5 rounded" style={{ background: "rgba(0,240,255,0.1)", color: "#00F0FF" }}>
                                {formatBytes(opp.savingsBytes)}
                              </span>
                            )}
                            {expandedOpp === opp.id ? (
                              <ChevronUp size={14} className="text-[#64748B]" />
                            ) : (
                              <ChevronDown size={14} className="text-[#64748B]" />
                            )}
                          </div>
                        </button>
                        {expandedOpp === opp.id && (
                          <div className="px-4 pb-3 text-xs text-[#94A3B8] border-t" style={{ borderColor: "rgba(0,240,255,0.06)" }}>
                            <p className="mt-2">{stripMarkdownLinks(opp.description)}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Diagnostics */}
              {result.diagnostics.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                    <LayoutDashboard size={18} style={{ color: "#00F0FF" }} />
                    Diagnostics ({result.diagnostics.length})
                  </h2>
                  <div className="space-y-2">
                    {result.diagnostics.map((diag) => (
                      <div
                        key={diag.id}
                        className="rounded-lg overflow-hidden"
                        style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.06)" }}
                      >
                        <button
                          onClick={() => setExpandedDiag(expandedDiag === diag.id ? null : diag.id)}
                          className="w-full flex items-center justify-between px-4 py-3 text-left"
                        >
                          <div className="flex items-center gap-3">
                            {diag.score !== null && diag.score >= 90 ? (
                              <CheckCircle2 size={14} className="text-emerald-400" />
                            ) : diag.score !== null && diag.score >= 50 ? (
                              <AlertTriangle size={14} className="text-amber-400" />
                            ) : (
                              <XCircle size={14} className="text-red-400" />
                            )}
                            <span className="text-sm text-white">{diag.title}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            {diag.displayValue && (
                              <span className="text-xs text-[#94A3B8]">{diag.displayValue}</span>
                            )}
                            {expandedDiag === diag.id ? (
                              <ChevronUp size={14} className="text-[#64748B]" />
                            ) : (
                              <ChevronDown size={14} className="text-[#64748B]" />
                            )}
                          </div>
                        </button>
                        {expandedDiag === diag.id && (
                          <div className="px-4 pb-3 text-xs text-[#94A3B8] border-t" style={{ borderColor: "rgba(0,240,255,0.06)" }}>
                            <p className="mt-2">{stripMarkdownLinks(diag.description)}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Field Data Notice */}
              <div
                className="rounded-xl p-4 text-sm"
                style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle size={16} className="text-[#64748B] mt-0.5 flex-shrink-0" />
                  <div className="text-[#64748B]">
                    <p className="font-medium text-[#94A3B8] mb-1">About the data</p>
                    <p>
                      Lab metrics are from a simulated Lighthouse audit. 
                      {result.vitals.hasFieldData
                        ? " Field data (CrUX) is available for this origin and shown where applicable."
                        : " No field data (CrUX) is available for this URL. Only lab metrics are shown."}
                    </p>
                    <p className="mt-1">
                      Analyzed on <strong className="text-[#94A3B8]">{strategy}</strong> at{" "}
                      {new Date(result.fetchedAt).toLocaleString()}.
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/** Metric card component */
function MetricCard({
  label,
  sublabel,
  value,
  rating,
  fieldValue,
}: {
  label: string;
  sublabel: string;
  value: string;
  rating: { label: string; color: string };
  fieldValue?: string;
}) {
  return (
    <div
      className="rounded-xl p-5 flex flex-col items-center justify-center"
      style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
    >
      <span className="text-xs text-[#64748B] mb-1">{label}</span>
      <span className="text-2xl font-bold" style={{ color: rating.color }}>
        {value}
      </span>
      <span className="text-xs mt-1" style={{ color: rating.color }}>
        {rating.label}
      </span>
      <span className="text-[10px] text-[#475569] mt-0.5">{sublabel}</span>
      {fieldValue && (
        <span className="text-[10px] text-[#64748B] mt-1">
          Field: {fieldValue}
        </span>
      )}
    </div>
  );
}

/** Strip markdown-style links from PSI descriptions */
function stripMarkdownLinks(text: string): string {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}
