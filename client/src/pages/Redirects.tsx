/**
 * AuditLens — Redirect Map Manager Page
 * Upload/paste old→new URL pairs, validate, detect chains/loops,
 * live-test redirects, and export vercel.json or _redirects config.
 */
import { useState, useMemo } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { trpc } from "@/lib/trpc";
import {
  ArrowRight,
  Upload,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  Loader2,
  Download,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
  Link2,
  Shuffle,
  RotateCcw,
  HelpCircle,
  FileJson,
  FileText,
  Filter,
  Copy,
  Check,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  Types (mirror backend)                                             */
/* ------------------------------------------------------------------ */
type RedirectStatus = "valid" | "mismatch" | "missing" | "chain" | "loop" | "error" | "untested";

interface ValidationIssue {
  type: string;
  index: number;
  message: string;
}

interface RedirectResult {
  source: string;
  destination: string;
  status: RedirectStatus;
  actualDestination?: string;
  redirectChain?: string[];
  statusCode?: number;
  message: string;
}

interface RedirectAnalysis {
  results: RedirectResult[];
  summary: {
    total: number;
    valid: number;
    mismatch: number;
    missing: number;
    chain: number;
    loop: number;
    error: number;
    untested: number;
  };
  validationIssues: ValidationIssue[];
}

/* ------------------------------------------------------------------ */
/*  Status config                                                      */
/* ------------------------------------------------------------------ */
const STATUS_CONFIG: Record<RedirectStatus, { label: string; color: string; bg: string; icon: any }> = {
  valid:    { label: "Valid",    color: "#00E5A0", bg: "rgba(0,229,160,0.12)", icon: CheckCircle2 },
  mismatch: { label: "Mismatch", color: "#FF6B6B", bg: "rgba(255,107,107,0.12)", icon: XCircle },
  missing:  { label: "Missing",  color: "#FF6B6B", bg: "rgba(255,107,107,0.12)", icon: XCircle },
  chain:    { label: "Chain",    color: "#FFB84D", bg: "rgba(255,184,77,0.12)", icon: Shuffle },
  loop:     { label: "Loop",     color: "#FF6B6B", bg: "rgba(255,107,107,0.12)", icon: RotateCcw },
  error:    { label: "Error",    color: "#FF6B6B", bg: "rgba(255,107,107,0.12)", icon: AlertTriangle },
  untested: { label: "Untested", color: "#8B95A5", bg: "rgba(139,149,165,0.12)", icon: HelpCircle },
};

/* ------------------------------------------------------------------ */
/*  Helper: CSV example                                                */
/* ------------------------------------------------------------------ */
const CSV_EXAMPLE = `# Example format (CSV, TSV, or space-separated)
# source, destination, status_code (optional)
https://old-site.com/blog/post-1, https://new-site.com/blog/post-1, 301
https://old-site.com/about, https://new-site.com/about-us
https://old-site.com/services, https://new-site.com/our-services`;

/* ================================================================== */
/*  Component                                                          */
/* ================================================================== */
export default function Redirects() {
  const [inputText, setInputText] = useState("");
  const [analysis, setAnalysis] = useState<RedirectAnalysis | null>(null);
  const [filterStatus, setFilterStatus] = useState<RedirectStatus | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<"source" | "destination" | "status">("source");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const analyzeMut = trpc.seo.analyzeRedirects.useMutation({
    onSuccess: (data) => setAnalysis(data),
  });

  const exportMut = trpc.seo.exportRedirects.useMutation();

  /* ── Actions ──────────────────────────────────────────────────── */
  const handleAnalyze = (liveTest: boolean) => {
    if (!inputText.trim()) return;
    setAnalysis(null);
    setExpandedRow(null);
    analyzeMut.mutate({ input: inputText, liveTest });
  };

  const handleExport = async (format: "vercel" | "netlify") => {
    if (!inputText.trim()) return;
    const result = await exportMut.mutateAsync({ input: inputText, format });
    // Download the file
    const blob = new Blob([result.content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = result.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      if (text) setInputText(text);
    };
    reader.readAsText(file);
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  /* ── Filtered & sorted results ────────────────────────────────── */
  const filteredResults = useMemo(() => {
    if (!analysis) return [];
    let results = analysis.results;

    if (filterStatus !== "all") {
      results = results.filter(r => r.status === filterStatus);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      results = results.filter(
        r => r.source.toLowerCase().includes(q) || r.destination.toLowerCase().includes(q)
      );
    }

    results = [...results].sort((a, b) => {
      let cmp = 0;
      if (sortField === "source") cmp = a.source.localeCompare(b.source);
      else if (sortField === "destination") cmp = a.destination.localeCompare(b.destination);
      else cmp = a.status.localeCompare(b.status);
      return sortDir === "asc" ? cmp : -cmp;
    });

    return results;
  }, [analysis, filterStatus, searchQuery, sortField, sortDir]);

  const handleSort = (field: "source" | "destination" | "status") => {
    if (sortField === field) {
      setSortDir(d => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field) return null;
    return sortDir === "asc" ? (
      <ChevronUp size={14} style={{ display: "inline", marginLeft: 4 }} />
    ) : (
      <ChevronDown size={14} style={{ display: "inline", marginLeft: 4 }} />
    );
  };

  /* ── Render ───────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
          {/* Page header */}
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <Link2 size={28} style={{ color: "#00F0FF" }} />
              Redirect Map Manager
            </h1>
            <p className="text-sm mt-1" style={{ color: "#8B95A5" }}>
              Upload or paste your old→new URL pairs to validate redirects, detect chains and loops, and export configs.
            </p>
          </div>

          {/* Input section */}
          <div
            className="rounded-xl p-6 mb-6"
            style={{
              background: "#111A2E",
              border: "1px solid rgba(0,240,255,0.08)",
            }}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">Redirect Pairs</h2>
              <div className="flex gap-3">
                {/* File upload */}
                <label
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition-colors"
                  style={{
                    background: "rgba(0,240,255,0.08)",
                    color: "#00F0FF",
                    border: "1px solid rgba(0,240,255,0.2)",
                  }}
                >
                  <Upload size={16} />
                  Upload CSV
                  <input
                    type="file"
                    accept=".csv,.txt,.tsv"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>
                {/* Load example */}
                <button
                  onClick={() => setInputText(CSV_EXAMPLE)}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  style={{
                    background: "rgba(139,149,165,0.1)",
                    color: "#8B95A5",
                    border: "1px solid rgba(139,149,165,0.2)",
                  }}
                >
                  <Info size={16} />
                  Load Example
                </button>
              </div>
            </div>

            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Paste your redirect pairs here (one per line):\nold-url, new-url\nor\nold-url  new-url  301`}
              rows={10}
              className="w-full rounded-lg px-4 py-3 text-sm font-mono focus:outline-none focus:ring-2 resize-y"
              style={{
                background: "#0B1120",
                color: "#E0E6ED",
                border: "1px solid rgba(0,240,255,0.15)",

              }}
            />

            <div className="flex items-center gap-3 mt-4">
              <button
                onClick={() => handleAnalyze(false)}
                disabled={!inputText.trim() || analyzeMut.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-40"
                style={{
                  background: "rgba(0,240,255,0.12)",
                  color: "#00F0FF",
                  border: "1px solid rgba(0,240,255,0.3)",
                }}
              >
                {analyzeMut.isPending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                Validate Map
              </button>

              <button
                onClick={() => handleAnalyze(true)}
                disabled={!inputText.trim() || analyzeMut.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-40"
                style={{
                  background: "#00F0FF",
                  color: "#0B1120",
                }}
              >
                {analyzeMut.isPending ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                Live Test Redirects
              </button>

              {/* Export buttons */}
              <div className="ml-auto flex gap-2">
                <button
                  onClick={() => handleExport("vercel")}
                  disabled={!inputText.trim() || exportMut.isPending}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-40"
                  style={{
                    background: "rgba(139,149,165,0.1)",
                    color: "#8B95A5",
                    border: "1px solid rgba(139,149,165,0.2)",
                  }}
                >
                  <FileJson size={16} />
                  Export vercel.json
                </button>
                <button
                  onClick={() => handleExport("netlify")}
                  disabled={!inputText.trim() || exportMut.isPending}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-40"
                  style={{
                    background: "rgba(139,149,165,0.1)",
                    color: "#8B95A5",
                    border: "1px solid rgba(139,149,165,0.2)",
                  }}
                >
                  <FileText size={16} />
                  Export _redirects
                </button>
              </div>
            </div>
          </div>

          {/* Loading state */}
          {analyzeMut.isPending && (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 size={48} className="animate-spin mb-4" style={{ color: "#00F0FF" }} />
              <p className="text-sm" style={{ color: "#8B95A5" }}>
                Analyzing redirect map...
              </p>
            </div>
          )}

          {/* Error state */}
          {analyzeMut.isError && (
            <div
              className="rounded-xl p-6 mb-6"
              style={{ background: "rgba(255,107,107,0.08)", border: "1px solid rgba(255,107,107,0.2)" }}
            >
              <p className="text-sm font-medium" style={{ color: "#FF6B6B" }}>
                Error: {analyzeMut.error?.message || "Something went wrong"}
              </p>
            </div>
          )}

          {/* Results */}
          {analysis && !analyzeMut.isPending && (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-4 gap-4 mb-6">
                {/* Total */}
                <div
                  className="rounded-xl p-5"
                  style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.08)" }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: "#8B95A5" }}>
                    Total Redirects
                  </p>
                  <p className="text-3xl font-bold text-white">{analysis.summary.total}</p>
                </div>
                {/* Valid */}
                <div
                  className="rounded-xl p-5"
                  style={{ background: "#111A2E", border: "1px solid rgba(0,229,160,0.15)" }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: "#00E5A0" }}>
                    Valid
                  </p>
                  <p className="text-3xl font-bold" style={{ color: "#00E5A0" }}>
                    {analysis.summary.valid}
                  </p>
                </div>
                {/* Issues */}
                <div
                  className="rounded-xl p-5"
                  style={{ background: "#111A2E", border: "1px solid rgba(255,107,107,0.15)" }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: "#FF6B6B" }}>
                    Issues
                  </p>
                  <p className="text-3xl font-bold" style={{ color: "#FF6B6B" }}>
                    {analysis.summary.mismatch + analysis.summary.missing + analysis.summary.loop + analysis.summary.error}
                  </p>
                </div>
                {/* Chains */}
                <div
                  className="rounded-xl p-5"
                  style={{ background: "#111A2E", border: "1px solid rgba(255,184,77,0.15)" }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: "#FFB84D" }}>
                    Chains / Loops
                  </p>
                  <p className="text-3xl font-bold" style={{ color: "#FFB84D" }}>
                    {analysis.summary.chain + analysis.summary.loop}
                  </p>
                </div>
              </div>

              {/* Validation issues */}
              {analysis.validationIssues.length > 0 && (
                <div
                  className="rounded-xl p-5 mb-6"
                  style={{ background: "#111A2E", border: "1px solid rgba(255,184,77,0.15)" }}
                >
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: "#FFB84D" }}>
                    <AlertTriangle size={16} />
                    Validation Issues ({analysis.validationIssues.length})
                  </h3>
                  <div className="space-y-2">
                    {analysis.validationIssues.map((issue, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 text-sm px-3 py-2 rounded-lg"
                        style={{ background: "rgba(255,184,77,0.06)" }}
                      >
                        <AlertTriangle size={14} style={{ color: "#FFB84D", flexShrink: 0 }} />
                        <span style={{ color: "#E0E6ED" }}>{issue.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Filter bar */}
              <div
                className="rounded-xl p-4 mb-4 flex items-center gap-4"
                style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.08)" }}
              >
                <Filter size={16} style={{ color: "#8B95A5" }} />
                <div className="flex gap-2">
                  {(["all", "valid", "mismatch", "missing", "chain", "loop", "error", "untested"] as const).map(
                    (status) => {
                      const isActive = filterStatus === status;
                      const count =
                        status === "all"
                          ? analysis.summary.total
                          : analysis.summary[status as keyof typeof analysis.summary];
                      if (status !== "all" && count === 0) return null;

                      const cfg = status === "all" ? null : STATUS_CONFIG[status];
                      return (
                        <button
                          key={status}
                          onClick={() => setFilterStatus(status)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                          style={{
                            background: isActive
                              ? cfg?.bg || "rgba(0,240,255,0.12)"
                              : "rgba(139,149,165,0.06)",
                            color: isActive ? cfg?.color || "#00F0FF" : "#8B95A5",
                            border: `1px solid ${
                              isActive ? (cfg?.color || "#00F0FF") + "33" : "transparent"
                            }`,
                          }}
                        >
                          {status === "all" ? "All" : cfg?.label} ({count})
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="ml-auto relative">
                  <Search
                    size={14}
                    style={{ color: "#8B95A5", position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }}
                  />
                  <input
                    type="text"
                    placeholder="Search URLs..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-lg text-xs focus:outline-none"
                    style={{
                      background: "#0B1120",
                      color: "#E0E6ED",
                      border: "1px solid rgba(0,240,255,0.15)",
                      width: 200,
                    }}
                  />
                </div>
              </div>

              {/* Results table */}
              <div
                className="rounded-xl overflow-hidden"
                style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.08)" }}
              >
                <table className="w-full">
                  <thead>
                    <tr style={{ borderBottom: "1px solid rgba(0,240,255,0.08)" }}>
                      <th
                        className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider cursor-pointer select-none"
                        style={{ color: "#8B95A5" }}
                        onClick={() => handleSort("source")}
                      >
                        Source URL <SortIcon field="source" />
                      </th>
                      <th className="px-2 py-3 w-8"></th>
                      <th
                        className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider cursor-pointer select-none"
                        style={{ color: "#8B95A5" }}
                        onClick={() => handleSort("destination")}
                      >
                        Destination URL <SortIcon field="destination" />
                      </th>
                      <th
                        className="text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider cursor-pointer select-none"
                        style={{ color: "#8B95A5" }}
                        onClick={() => handleSort("status")}
                      >
                        Status <SortIcon field="status" />
                      </th>
                      <th
                        className="text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider"
                        style={{ color: "#8B95A5" }}
                      >
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredResults.map((result, idx) => {
                      const cfg = STATUS_CONFIG[result.status];
                      const StatusIcon = cfg.icon;
                      const isExpanded = expandedRow === idx;

                      return (
                        <tr key={idx}>
                          <td colSpan={5} className="p-0">
                            <div
                              className="cursor-pointer transition-colors"
                              style={{
                                borderBottom: "1px solid rgba(0,240,255,0.05)",
                              }}
                              onClick={() => setExpandedRow(isExpanded ? null : idx)}
                            >
                              <div className="flex items-center">
                                {/* Source */}
                                <div className="flex-1 px-5 py-3">
                                  <p
                                    className="text-sm font-mono truncate"
                                    style={{ color: "#E0E6ED", maxWidth: 320 }}
                                    title={result.source}
                                  >
                                    {result.source}
                                  </p>
                                </div>
                                {/* Arrow */}
                                <div className="px-2">
                                  <ArrowRight size={16} style={{ color: "#8B95A5" }} />
                                </div>
                                {/* Destination */}
                                <div className="flex-1 px-5 py-3">
                                  <p
                                    className="text-sm font-mono truncate"
                                    style={{ color: "#E0E6ED", maxWidth: 320 }}
                                    title={result.destination}
                                  >
                                    {result.destination}
                                  </p>
                                </div>
                                {/* Status badge */}
                                <div className="px-5 py-3 text-center" style={{ minWidth: 120 }}>
                                  <span
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
                                    style={{ background: cfg.bg, color: cfg.color }}
                                  >
                                    <StatusIcon size={12} />
                                    {cfg.label}
                                  </span>
                                </div>
                                {/* Expand */}
                                <div className="px-5 py-3 text-center" style={{ minWidth: 80 }}>
                                  {isExpanded ? (
                                    <ChevronUp size={16} style={{ color: "#8B95A5" }} />
                                  ) : (
                                    <ChevronDown size={16} style={{ color: "#8B95A5" }} />
                                  )}
                                </div>
                              </div>

                              {/* Expanded details */}
                              {isExpanded && (
                                <div
                                  className="px-5 pb-4 pt-1"
                                  style={{ background: "rgba(0,240,255,0.02)" }}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="grid grid-cols-2 gap-4">
                                    <div>
                                      <p className="text-xs font-semibold uppercase mb-1" style={{ color: "#8B95A5" }}>
                                        Message
                                      </p>
                                      <p className="text-sm" style={{ color: "#E0E6ED" }}>
                                        {result.message}
                                      </p>
                                    </div>
                                    {result.actualDestination && (
                                      <div>
                                        <p className="text-xs font-semibold uppercase mb-1" style={{ color: "#8B95A5" }}>
                                          Actual Destination
                                        </p>
                                        <div className="flex items-center gap-2">
                                          <p
                                            className="text-sm font-mono truncate"
                                            style={{
                                              color:
                                                result.status === "valid" ? "#00E5A0" : "#FF6B6B",
                                            }}
                                          >
                                            {result.actualDestination}
                                          </p>
                                          <button
                                            onClick={() =>
                                              handleCopy(result.actualDestination!, `actual-${idx}`)
                                            }
                                            className="p-1 rounded transition-colors"
                                            style={{ color: "#8B95A5" }}
                                          >
                                            {copied === `actual-${idx}` ? (
                                              <Check size={12} />
                                            ) : (
                                              <Copy size={12} />
                                            )}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                    {result.statusCode !== undefined && result.statusCode > 0 && (
                                      <div>
                                        <p className="text-xs font-semibold uppercase mb-1" style={{ color: "#8B95A5" }}>
                                          HTTP Status
                                        </p>
                                        <p className="text-sm font-mono" style={{ color: "#E0E6ED" }}>
                                          {result.statusCode}
                                        </p>
                                      </div>
                                    )}
                                    {result.redirectChain && result.redirectChain.length > 1 && (
                                      <div className="col-span-2">
                                        <p className="text-xs font-semibold uppercase mb-2" style={{ color: "#8B95A5" }}>
                                          Redirect Chain
                                        </p>
                                        <div className="flex items-center gap-2 flex-wrap">
                                          {result.redirectChain.map((url, ci) => (
                                            <div key={ci} className="flex items-center gap-2">
                                              <span
                                                className="text-xs font-mono px-2 py-1 rounded"
                                                style={{
                                                  background: "rgba(0,240,255,0.06)",
                                                  color: "#E0E6ED",
                                                }}
                                              >
                                                {url}
                                              </span>
                                              {ci < result.redirectChain!.length - 1 && (
                                                <ArrowRight size={12} style={{ color: "#8B95A5" }} />
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {filteredResults.length === 0 && (
                  <div className="py-12 text-center">
                    <p className="text-sm" style={{ color: "#8B95A5" }}>
                      {analysis.results.length === 0
                        ? "No redirect pairs found. Check your input format."
                        : "No results match the current filter."}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
