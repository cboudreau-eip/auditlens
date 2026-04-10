/**
 * AuditLens — Robots.txt Analyzer Page
 * Domain input → fetch & parse robots.txt → display rules, issues, URL tester
 */
import { useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { trpc } from "@/lib/trpc";
import {
  Globe,
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  ChevronDown,
  ChevronUp,
  Loader2,
  Shield,
  FileText,
  Bot,
  Link2,
  Zap,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  Types (mirror backend)                                             */
/* ------------------------------------------------------------------ */
interface RobotsIssue {
  severity: "error" | "warning" | "info";
  message: string;
  lineNumber?: number;
  category: string;
}

interface UserAgentBlock {
  userAgent: string;
  rules: Array<{ type: "allow" | "disallow"; path: string; lineNumber: number }>;
  crawlDelay?: number;
}

interface RobotsAnalysis {
  url: string;
  fetchedAt: string;
  found: boolean;
  statusCode: number;
  rawContent: string;
  totalLines: number;
  directives: any[];
  userAgentBlocks: UserAgentBlock[];
  sitemaps: string[];
  issues: RobotsIssue[];
  overallScore: number;
  grade: string;
}

interface UrlTestResult {
  url: string;
  userAgent: string;
  allowed: boolean;
  matchedRule?: string;
  matchedLine?: number;
}

/* ------------------------------------------------------------------ */
/*  Score Ring                                                         */
/* ------------------------------------------------------------------ */
function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const getColor = () => {
    if (score >= 80) return "#00E5FF";
    if (score >= 60) return "#FBBF24";
    return "#EF4444";
  };
  return (
    <div className="flex flex-col items-center">
      <svg width="150" height="150" viewBox="0 0 150 150">
        <circle cx="75" cy="75" r={radius} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="8" />
        <circle
          cx="75" cy="75" r={radius} fill="none"
          stroke={getColor()} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          transform="rotate(-90 75 75)"
          style={{ transition: "stroke-dashoffset 1s ease-out", filter: `drop-shadow(0 0 8px ${getColor()}50)` }}
        />
        <text x="75" y="68" textAnchor="middle" fill="white" fontSize="32" fontWeight="bold">{score}</text>
        <text x="75" y="90" textAnchor="middle" fill={getColor()} fontSize="14" fontWeight="600">{grade}</text>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Severity Badge                                                     */
/* ------------------------------------------------------------------ */
function SeverityBadge({ severity }: { severity: string }) {
  const config: Record<string, { icon: React.ReactNode; bg: string; text: string; border: string; label: string }> = {
    error: { icon: <XCircle size={12} />, bg: "rgba(239,68,68,0.1)", text: "#EF4444", border: "rgba(239,68,68,0.3)", label: "ERROR" },
    warning: { icon: <AlertTriangle size={12} />, bg: "rgba(251,191,36,0.1)", text: "#FBBF24", border: "rgba(251,191,36,0.3)", label: "WARNING" },
    info: { icon: <Info size={12} />, bg: "rgba(96,165,250,0.1)", text: "#60A5FA", border: "rgba(96,165,250,0.3)", label: "INFO" },
  };
  const c = config[severity] || config.info;
  return (
    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider" style={{ background: c.bg, color: c.text, border: `1px solid ${c.border}` }}>
      {c.icon} {c.label}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  User-Agent Block Card                                              */
/* ------------------------------------------------------------------ */
function AgentBlock({ block }: { block: UserAgentBlock }) {
  const [expanded, setExpanded] = useState(true);
  return (
    <div className="rounded-xl mb-3" style={{ background: "rgba(15, 23, 42, 0.6)", border: "1px solid rgba(255,255,255,0.06)" }}>
      <div
        className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-white/[0.02] rounded-xl transition-all"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-2">
          <Bot size={16} style={{ color: "#A78BFA" }} />
          <span className="text-sm font-semibold text-white">{block.userAgent}</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: "rgba(167,139,250,0.1)", color: "#A78BFA", border: "1px solid rgba(167,139,250,0.2)" }}>
            {block.rules.length} rule{block.rules.length !== 1 ? "s" : ""}
          </span>
          {block.crawlDelay !== undefined && (
            <span className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: "rgba(251,191,36,0.1)", color: "#FBBF24", border: "1px solid rgba(251,191,36,0.2)" }}>
              Crawl-delay: {block.crawlDelay}s
            </span>
          )}
        </div>
        {expanded ? <ChevronUp size={16} className="text-[#64748B]" /> : <ChevronDown size={16} className="text-[#64748B]" />}
      </div>
      {expanded && (
        <div className="px-4 pb-3 space-y-1">
          {block.rules.map((rule, i) => (
            <div key={i} className="flex items-center gap-3 py-1.5 px-3 rounded-lg text-sm" style={{ background: "rgba(15, 23, 42, 0.4)" }}>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded" style={{
                background: rule.type === "allow" ? "rgba(52,211,153,0.1)" : "rgba(239,68,68,0.1)",
                color: rule.type === "allow" ? "#34D399" : "#EF4444",
                border: `1px solid ${rule.type === "allow" ? "rgba(52,211,153,0.3)" : "rgba(239,68,68,0.3)"}`,
              }}>
                {rule.type.toUpperCase()}
              </span>
              <span className="font-mono text-[#E2E8F0]">{rule.path || "(empty)"}</span>
              <span className="text-[#475569] text-xs ml-auto">Line {rule.lineNumber}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  URL Tester Component                                               */
/* ------------------------------------------------------------------ */
function UrlTester({ rawContent }: { rawContent: string }) {
  const [path, setPath] = useState("");
  const [userAgent, setUserAgent] = useState("Googlebot");
  const [result, setResult] = useState<UrlTestResult | null>(null);

  const testMutation = trpc.seo.testRobotsUrl.useMutation({
    onSuccess: (data) => setResult(data),
  });

  const handleTest = () => {
    if (!path) return;
    const testPath = path.startsWith("/") ? path : `/${path}`;
    testMutation.mutate({ robotsContent: rawContent, path: testPath, userAgent });
  };

  return (
    <div className="card-dark p-5">
      <div className="flex items-center gap-2 mb-4">
        <Zap size={18} style={{ color: "#FBBF24" }} />
        <h3 className="text-base font-bold text-white">URL Tester</h3>
      </div>
      <p className="text-sm mb-4" style={{ color: "#64748B" }}>
        Test if a specific URL path is allowed or blocked by the robots.txt rules.
      </p>
      <div className="flex gap-3 mb-4">
        <div className="flex-1">
          <label className="text-xs text-[#64748B] mb-1 block">URL Path</label>
          <div className="flex items-center gap-2 rounded-xl px-4 py-2.5" style={{ background: "rgba(15, 23, 42, 0.6)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <Link2 size={16} className="text-[#475569]" />
            <input
              type="text"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="/example/page"
              className="bg-transparent outline-none text-sm text-[#E2E8F0] flex-1 placeholder:text-[#475569] font-mono"
              onKeyDown={(e) => e.key === "Enter" && handleTest()}
            />
          </div>
        </div>
        <div className="w-48">
          <label className="text-xs text-[#64748B] mb-1 block">User-Agent</label>
          <select
            value={userAgent}
            onChange={(e) => setUserAgent(e.target.value)}
            className="w-full rounded-xl px-4 py-2.5 text-sm text-[#E2E8F0] outline-none"
            style={{ background: "rgba(15, 23, 42, 0.6)", border: "1px solid rgba(255,255,255,0.08)" }}
          >
            <option value="Googlebot">Googlebot</option>
            <option value="Bingbot">Bingbot</option>
            <option value="*">* (All bots)</option>
            <option value="GPTBot">GPTBot</option>
            <option value="Applebot">Applebot</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            onClick={handleTest}
            disabled={!path || testMutation.isPending}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-40"
            style={{ background: "#00E5FF", color: "#0B1120" }}
          >
            {testMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            Test
          </button>
        </div>
      </div>

      {result && (
        <div className="rounded-xl p-4" style={{
          background: result.allowed ? "rgba(52,211,153,0.05)" : "rgba(239,68,68,0.05)",
          border: `1px solid ${result.allowed ? "rgba(52,211,153,0.2)" : "rgba(239,68,68,0.2)"}`,
        }}>
          <div className="flex items-center gap-3">
            {result.allowed ? (
              <CheckCircle2 size={20} style={{ color: "#34D399" }} />
            ) : (
              <XCircle size={20} style={{ color: "#EF4444" }} />
            )}
            <div>
              <div className="text-sm font-semibold" style={{ color: result.allowed ? "#34D399" : "#EF4444" }}>
                {result.allowed ? "ALLOWED" : "BLOCKED"}
              </div>
              <div className="text-xs text-[#94A3B8]">
                <span className="font-mono">{result.url}</span> for <span className="font-semibold">{result.userAgent}</span>
              </div>
            </div>
          </div>
          {result.matchedRule && (
            <div className="mt-2 text-xs text-[#64748B]">
              Matched rule: <span className="font-mono text-[#94A3B8]">{result.matchedRule}</span>
              {result.matchedLine && <span> (Line {result.matchedLine})</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */
export default function RobotsTxt() {
  const [domain, setDomain] = useState("");
  const [results, setResults] = useState<RobotsAnalysis | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  const analyzeMutation = trpc.seo.analyzeRobots.useMutation({
    onSuccess: (data) => setResults(data),
  });

  const handleAnalyze = () => {
    if (!domain.trim()) return;
    setResults(null);
    analyzeMutation.mutate({ domain: domain.trim() });
  };

  const errorCount = results?.issues.filter((i) => i.severity === "error").length ?? 0;
  const warningCount = results?.issues.filter((i) => i.severity === "warning").length ?? 0;
  const infoCount = results?.issues.filter((i) => i.severity === "info").length ?? 0;

  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
          {/* Domain Input */}
          <div className="card-dark p-6 mb-6">
            <h2 className="text-lg font-bold text-white mb-1">Robots.txt Analyzer</h2>
            <p className="text-sm mb-5" style={{ color: "#64748B" }}>
              Enter a domain to fetch and analyze its robots.txt file. We check syntax, validate rules, detect common issues, and let you test specific URLs.
            </p>
            <div className="flex gap-3">
              <div className="flex items-center gap-2 flex-1 rounded-xl px-4 py-3" style={{ background: "rgba(15, 23, 42, 0.6)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <Globe size={18} className="text-[#475569]" />
                <input
                  type="text"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="example.com"
                  className="bg-transparent outline-none text-sm text-[#E2E8F0] flex-1 placeholder:text-[#475569]"
                  onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                />
              </div>
              <button
                onClick={handleAnalyze}
                disabled={!domain.trim() || analyzeMutation.isPending}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-all disabled:opacity-40"
                style={{ background: "#00E5FF", color: "#0B1120" }}
              >
                {analyzeMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                Analyze
              </button>
            </div>
          </div>

          {/* Loading */}
          {analyzeMutation.isPending && (
            <div className="card-dark p-12 flex flex-col items-center justify-center gap-4">
              <Loader2 size={40} className="animate-spin" style={{ color: "#00E5FF" }} />
              <p className="text-sm text-[#64748B]">Fetching and analyzing robots.txt...</p>
            </div>
          )}

          {/* Error */}
          {analyzeMutation.isError && (
            <div className="card-dark p-6 mb-6" style={{ borderColor: "rgba(239,68,68,0.3)" }}>
              <div className="flex items-center gap-2 text-[#EF4444]">
                <XCircle size={18} />
                <span className="text-sm font-semibold">Analysis failed: {analyzeMutation.error.message}</span>
              </div>
            </div>
          )}

          {/* Results */}
          {results && !analyzeMutation.isPending && (
            <div className="space-y-5">
              {/* Summary Row */}
              <div className="grid grid-cols-4 gap-5">
                {/* Score */}
                <div className="card-dark p-5 flex flex-col items-center justify-center">
                  <ScoreRing score={results.overallScore} grade={results.grade} />
                  <div className="flex gap-6 mt-3 text-center">
                    <div>
                      <div className="text-lg font-bold" style={{ color: "#EF4444" }}>{errorCount}</div>
                      <div className="text-[10px] tracking-wider text-[#64748B]">ERRORS</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold" style={{ color: "#FBBF24" }}>{warningCount}</div>
                      <div className="text-[10px] tracking-wider text-[#64748B]">WARNINGS</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold" style={{ color: "#60A5FA" }}>{infoCount}</div>
                      <div className="text-[10px] tracking-wider text-[#64748B]">INFO</div>
                    </div>
                  </div>
                </div>

                {/* Stats */}
                <div className="card-dark p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <FileText size={16} style={{ color: "#00E5FF" }} />
                    <span className="text-xs tracking-wider text-[#64748B]">FILE INFO</span>
                  </div>
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-[#94A3B8]">Status</span>
                      <span className="font-semibold" style={{ color: results.found ? "#34D399" : "#EF4444" }}>
                        {results.found ? `Found (${results.statusCode})` : `Not Found (${results.statusCode || "N/A"})`}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-[#94A3B8]">Lines</span>
                      <span className="text-white font-semibold">{results.totalLines}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-[#94A3B8]">User-Agents</span>
                      <span className="text-white font-semibold">{results.userAgentBlocks.length}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-[#94A3B8]">Total Rules</span>
                      <span className="text-white font-semibold">
                        {results.userAgentBlocks.reduce((sum, b) => sum + b.rules.length, 0)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sitemaps */}
                <div className="card-dark p-5 col-span-2">
                  <div className="flex items-center gap-2 mb-3">
                    <Link2 size={16} style={{ color: "#A78BFA" }} />
                    <span className="text-xs tracking-wider text-[#64748B]">SITEMAPS DECLARED</span>
                  </div>
                  {results.sitemaps.length > 0 ? (
                    <div className="space-y-2">
                      {results.sitemaps.map((s, i) => (
                        <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm" style={{ background: "rgba(15, 23, 42, 0.4)" }}>
                          <Globe size={14} style={{ color: "#34D399" }} />
                          <a href={s} target="_blank" rel="noopener noreferrer" className="font-mono text-[#94A3B8] hover:text-[#00E5FF] transition-colors truncate">
                            {s}
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-[#64748B] py-4">
                      <AlertTriangle size={14} style={{ color: "#FBBF24" }} />
                      No sitemap directives found in robots.txt
                    </div>
                  )}
                </div>
              </div>

              {/* Issues Panel */}
              {results.issues.length > 0 && (
                <div className="card-dark p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Shield size={18} style={{ color: "#EF4444" }} />
                    <h3 className="text-base font-bold text-white">Issues & Recommendations</h3>
                    <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(239,68,68,0.1)", color: "#EF4444", border: "1px solid rgba(239,68,68,0.2)" }}>
                      {results.issues.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {results.issues
                      .sort((a, b) => {
                        const order = { error: 0, warning: 1, info: 2 };
                        return (order[a.severity] ?? 3) - (order[b.severity] ?? 3);
                      })
                      .map((issue, i) => (
                        <div key={i} className="flex items-start gap-3 px-4 py-3 rounded-xl" style={{ background: "rgba(15, 23, 42, 0.4)", border: "1px solid rgba(255,255,255,0.04)" }}>
                          <div className="mt-0.5">
                            <SeverityBadge severity={issue.severity} />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm text-[#E2E8F0]">{issue.message}</p>
                            <div className="flex gap-3 mt-1">
                              <span className="text-[10px] text-[#475569]">{issue.category}</span>
                              {issue.lineNumber && <span className="text-[10px] text-[#475569]">Line {issue.lineNumber}</span>}
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* User-Agent Blocks */}
              {results.userAgentBlocks.length > 0 && (
                <div className="card-dark p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Bot size={18} style={{ color: "#A78BFA" }} />
                    <h3 className="text-base font-bold text-white">Rules by User-Agent</h3>
                  </div>
                  {results.userAgentBlocks.map((block, i) => (
                    <AgentBlock key={i} block={block} />
                  ))}
                </div>
              )}

              {/* URL Tester */}
              {results.found && results.rawContent && (
                <UrlTester rawContent={results.rawContent} />
              )}

              {/* Raw Content */}
              <div className="card-dark p-5">
                <div
                  className="flex items-center justify-between cursor-pointer"
                  onClick={() => setShowRaw(!showRaw)}
                >
                  <div className="flex items-center gap-2">
                    <FileText size={18} style={{ color: "#64748B" }} />
                    <h3 className="text-base font-bold text-white">Raw robots.txt</h3>
                  </div>
                  {showRaw ? <ChevronUp size={16} className="text-[#64748B]" /> : <ChevronDown size={16} className="text-[#64748B]" />}
                </div>
                {showRaw && (
                  <pre className="mt-4 p-4 rounded-xl text-xs font-mono text-[#94A3B8] overflow-x-auto leading-relaxed" style={{ background: "rgba(15, 23, 42, 0.6)", border: "1px solid rgba(255,255,255,0.06)" }}>
                    {results.rawContent || "(empty)"}
                  </pre>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
