/**
 * AuditLens — Site Audit Page
 * URL input → server-side fetch → scrollable report card with grades
 */
import { useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { trpc } from "@/lib/trpc";
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Globe,
  Loader2,
} from "lucide-react";

type CheckStatus = "pass" | "warning" | "fail";

interface CheckResult {
  id: string;
  category: string;
  name: string;
  status: CheckStatus;
  score: number;
  message: string;
  details?: string;
}

interface AuditResult {
  url: string;
  fetchedAt: string;
  overallScore: number;
  grade: string;
  totalChecks: number;
  passed: number;
  warnings: number;
  failed: number;
  checks: CheckResult[];
}

/* ─── Score Ring ─── */
function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  const getColor = () => {
    if (score >= 80) return "#00E5FF";
    if (score >= 60) return "#FBBF24";
    return "#EF4444";
  };

  return (
    <div className="flex flex-col items-center">
      <svg width="180" height="180" viewBox="0 0 180 180">
        {/* Background ring */}
        <circle
          cx="90" cy="90" r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.05)"
          strokeWidth="10"
        />
        {/* Score arc */}
        <circle
          cx="90" cy="90" r={radius}
          fill="none"
          stroke={getColor()}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 90 90)"
          style={{
            filter: `drop-shadow(0 0 8px ${getColor()}60)`,
            transition: "stroke-dashoffset 1s ease-out",
          }}
        />
        {/* Score text */}
        <text x="90" y="82" textAnchor="middle" fill="white" fontSize="36" fontWeight="800">
          {score}
        </text>
        <text x="90" y="108" textAnchor="middle" fill={getColor()} fontSize="16" fontWeight="700">
          {grade}
        </text>
      </svg>
    </div>
  );
}

/* ─── Status Icon ─── */
function StatusIcon({ status }: { status: CheckStatus }) {
  if (status === "pass") return <CheckCircle2 size={20} className="text-emerald-400 shrink-0" />;
  if (status === "warning") return <AlertTriangle size={20} className="text-amber-400 shrink-0" />;
  return <XCircle size={20} className="text-red-400 shrink-0" />;
}

/* ─── Status Badge ─── */
function StatusBadge({ status }: { status: CheckStatus }) {
  const styles: Record<CheckStatus, string> = {
    pass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    warning: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    fail: "bg-red-500/15 text-red-400 border-red-500/30",
  };
  const labels: Record<CheckStatus, string> = {
    pass: "PASS",
    warning: "WARN",
    fail: "FAIL",
  };

  return (
    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

/* ─── Single Check Card ─── */
function CheckCard({ check }: { check: CheckResult }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="rounded-xl p-4 transition-all cursor-pointer hover:bg-white/[0.03]"
      style={{
        background: "rgba(15, 23, 42, 0.6)",
        border: "1px solid rgba(255,255,255,0.06)",
      }}
      onClick={() => setExpanded(!expanded)}
    >
      <div className="flex items-start gap-3">
        <StatusIcon status={check.status} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: "#64748B" }}>
                {check.category}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={check.status} />
              <span className="text-xs font-bold" style={{ color: check.score >= 80 ? "#00E5FF" : check.score >= 60 ? "#FBBF24" : "#EF4444" }}>
                {check.score}/100
              </span>
            </div>
          </div>
          <h3 className="text-sm font-semibold text-white mb-1">{check.name}</h3>
          <p className="text-xs leading-relaxed" style={{ color: "#94A3B8" }}>
            {check.message}
          </p>
          {check.details && (
            <div className="flex items-center gap-1 mt-2">
              {expanded ? (
                <ChevronUp size={14} style={{ color: "#64748B" }} />
              ) : (
                <ChevronDown size={14} style={{ color: "#64748B" }} />
              )}
              <span className="text-[11px]" style={{ color: "#64748B" }}>
                {expanded ? "Hide details" : "Show details"}
              </span>
            </div>
          )}
          {expanded && check.details && (
            <pre
              className="mt-3 p-3 rounded-lg text-xs leading-relaxed overflow-x-auto"
              style={{
                background: "rgba(0,0,0,0.3)",
                color: "#CBD5E1",
                border: "1px solid rgba(255,255,255,0.05)",
                whiteSpace: "pre-wrap",
                wordBreak: "break-all",
              }}
            >
              {check.details}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Main Page ─── */
export default function SiteAudit() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const auditMutation = trpc.seo.audit.useMutation({
    onSuccess: (data) => {
      setResult(data);
      setError(null);
    },
    onError: (err) => {
      setError(err.message || "Failed to audit the page. Please check the URL and try again.");
      setResult(null);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    let finalUrl = url.trim();
    if (!finalUrl.startsWith("http://") && !finalUrl.startsWith("https://")) {
      finalUrl = "https://" + finalUrl;
    }
    setUrl(finalUrl);
    setError(null);
    auditMutation.mutate({ url: finalUrl });
  };

  const isLoading = auditMutation.isPending;

  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
          {/* URL Input Section */}
          <div className="card-dark p-6 mb-6">
            <h2 className="text-lg font-bold text-white mb-1">On-Page SEO Audit</h2>
            <p className="text-sm mb-5" style={{ color: "#64748B" }}>
              Enter a URL to analyze its on-page SEO health. We check metadata, schema, headings, images, and more.
            </p>
            <form onSubmit={handleSubmit} className="flex gap-3">
              <div className="flex-1 relative">
                <Globe size={18} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: "#64748B" }} />
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com/page-to-audit"
                  className="w-full pl-11 pr-4 py-3 rounded-xl text-sm text-white placeholder-[#475569] outline-none transition-all focus:ring-2"
                  style={{
                    background: "rgba(15, 23, 42, 0.8)",
                    border: "1px solid rgba(255,255,255,0.08)",
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = "rgba(0, 229, 255, 0.4)";
                    e.target.style.boxShadow = "0 0 0 2px rgba(0, 229, 255, 0.15)";
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = "rgba(255,255,255,0.08)";
                    e.target.style.boxShadow = "none";
                  }}
                  disabled={isLoading}
                />
              </div>
              <button
                type="submit"
                disabled={isLoading || !url.trim()}
                className="px-6 py-3 rounded-xl text-sm font-semibold flex items-center gap-2 transition-all disabled:opacity-50"
                style={{
                  background: "linear-gradient(135deg, #00E5FF 0%, #0891B2 100%)",
                  color: "#0B1120",
                }}
              >
                {isLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Search size={16} />
                    Audit Page
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Error State */}
          {error && (
            <div
              className="rounded-xl p-4 mb-6 flex items-center gap-3"
              style={{
                background: "rgba(239, 68, 68, 0.1)",
                border: "1px solid rgba(239, 68, 68, 0.2)",
              }}
            >
              <XCircle size={20} className="text-red-400 shrink-0" />
              <p className="text-sm text-red-300">{error}</p>
            </div>
          )}

          {/* Loading State */}
          {isLoading && !result && (
            <div className="card-dark p-12 flex flex-col items-center justify-center gap-4">
              <div className="relative">
                <div
                  className="w-16 h-16 rounded-full border-4 border-t-transparent animate-spin"
                  style={{ borderColor: "rgba(0, 229, 255, 0.2)", borderTopColor: "#00E5FF" }}
                />
              </div>
              <p className="text-sm" style={{ color: "#94A3B8" }}>
                Fetching and analyzing the page...
              </p>
            </div>
          )}

          {/* Results */}
          {result && !isLoading && (
            <div className="space-y-6">
              {/* Score Overview */}
              <div className="card-dark p-6">
                <div className="flex items-center gap-8">
                  <ScoreRing score={result.overallScore} grade={result.grade} />
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-white mb-1">Overall SEO Score</h3>
                    <p className="text-sm mb-5" style={{ color: "#64748B" }}>
                      {result.url}
                    </p>
                    <div className="grid grid-cols-3 gap-4">
                      {/* Passed */}
                      <div
                        className="rounded-xl p-4 text-center"
                        style={{
                          background: "rgba(16, 185, 129, 0.08)",
                          border: "1px solid rgba(16, 185, 129, 0.15)",
                        }}
                      >
                        <p className="text-2xl font-extrabold text-emerald-400">{result.passed}</p>
                        <p className="text-[11px] font-semibold tracking-wider uppercase mt-1" style={{ color: "#64748B" }}>
                          Passed
                        </p>
                      </div>
                      {/* Warnings */}
                      <div
                        className="rounded-xl p-4 text-center"
                        style={{
                          background: "rgba(251, 191, 36, 0.08)",
                          border: "1px solid rgba(251, 191, 36, 0.15)",
                        }}
                      >
                        <p className="text-2xl font-extrabold text-amber-400">{result.warnings}</p>
                        <p className="text-[11px] font-semibold tracking-wider uppercase mt-1" style={{ color: "#64748B" }}>
                          Warnings
                        </p>
                      </div>
                      {/* Failed */}
                      <div
                        className="rounded-xl p-4 text-center"
                        style={{
                          background: "rgba(239, 68, 68, 0.08)",
                          border: "1px solid rgba(239, 68, 68, 0.15)",
                        }}
                      >
                        <p className="text-2xl font-extrabold text-red-400">{result.failed}</p>
                        <p className="text-[11px] font-semibold tracking-wider uppercase mt-1" style={{ color: "#64748B" }}>
                          Failed
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] mt-4 text-right" style={{ color: "#475569" }}>
                  Audited at {new Date(result.fetchedAt).toLocaleString()}
                </p>
              </div>

              {/* Individual Checks */}
              <div className="card-dark p-6">
                <h3 className="text-lg font-bold text-white mb-1">Detailed Results</h3>
                <p className="text-sm mb-5" style={{ color: "#64748B" }}>
                  {result.totalChecks} checks performed — click any item to expand details
                </p>
                <div className="space-y-3">
                  {result.checks.map((check) => (
                    <CheckCard key={check.id} check={check} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Empty State */}
          {!result && !isLoading && !error && (
            <div className="card-dark p-12 flex flex-col items-center justify-center gap-4">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center"
                style={{ background: "rgba(0, 229, 255, 0.08)" }}
              >
                <Search size={28} style={{ color: "#00E5FF" }} />
              </div>
              <h3 className="text-base font-semibold text-white">Enter a URL to get started</h3>
              <p className="text-sm text-center max-w-md" style={{ color: "#64748B" }}>
                Paste any page URL above and we will analyze its on-page SEO health including meta tags, schema markup, heading structure, and image optimization.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
