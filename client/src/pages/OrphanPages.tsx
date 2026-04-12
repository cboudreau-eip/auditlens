/**
 * AuditLens — Orphan Page Detector Page
 * Crawl sitemap URLs, build an internal link graph,
 * and identify pages with zero or few inbound internal links.
 */
import { useState, useMemo } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { trpc } from "@/lib/trpc";
import {
  Search,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Filter,
  Unlink,
  Link as LinkIcon,
  ArrowUpRight,
  Globe,
  FileText,
  Layers,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  Types (mirror backend)                                             */
/* ------------------------------------------------------------------ */
type OrphanSeverity = "orphan" | "weak" | "healthy";

interface PageLinkData {
  url: string;
  inboundCount: number;
  inboundLinks: string[];
  outboundInternalCount: number;
  severity: OrphanSeverity;
  inSitemap: boolean;
  error?: string;
}

interface OrphanAnalysis {
  totalPages: number;
  crawledPages: number;
  failedCrawls: number;
  orphanCount: number;
  weakCount: number;
  healthyCount: number;
  pages: PageLinkData[];
  startedAt: string;
  completedAt: string;
}

/* ------------------------------------------------------------------ */
/*  Severity config                                                    */
/* ------------------------------------------------------------------ */
const SEVERITY_CONFIG: Record<
  OrphanSeverity,
  { label: string; color: string; bg: string; border: string; icon: any; description: string }
> = {
  orphan: {
    label: "Orphan",
    color: "#FF6B6B",
    bg: "rgba(255,107,107,0.12)",
    border: "rgba(255,107,107,0.25)",
    icon: XCircle,
    description: "No internal pages link to this page",
  },
  weak: {
    label: "Weak",
    color: "#FFB84D",
    bg: "rgba(255,184,77,0.12)",
    border: "rgba(255,184,77,0.25)",
    icon: AlertTriangle,
    description: "Only 1-2 internal pages link here",
  },
  healthy: {
    label: "Healthy",
    color: "#00E5A0",
    bg: "rgba(0,229,160,0.12)",
    border: "rgba(0,229,160,0.25)",
    icon: CheckCircle2,
    description: "3+ internal pages link here",
  },
};

/* ================================================================== */
/*  Component                                                          */
/* ================================================================== */
export default function OrphanPages() {
  const [sitemapUrl, setSitemapUrl] = useState("");
  const [urlListText, setUrlListText] = useState("");
  const [inputMode, setInputMode] = useState<"sitemap" | "urls">("sitemap");
  const [analysis, setAnalysis] = useState<OrphanAnalysis | null>(null);
  const [filterSeverity, setFilterSeverity] = useState<OrphanSeverity | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<"url" | "inbound" | "outbound" | "severity">("severity");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  const detectMut = trpc.seo.detectOrphans.useMutation({
    onSuccess: (data) => setAnalysis(data),
  });

  const detectFromListMut = trpc.seo.detectOrphansFromList.useMutation({
    onSuccess: (data) => setAnalysis(data),
  });

  const isPending = detectMut.isPending || detectFromListMut.isPending;
  const isError = detectMut.isError || detectFromListMut.isError;
  const errorMessage = detectMut.error?.message || detectFromListMut.error?.message;

  /* ── Actions ──────────────────────────────────────────────────── */
  const handleScan = () => {
    setAnalysis(null);
    setExpandedRow(null);
    setFilterSeverity("all");
    setSearchQuery("");

    if (inputMode === "sitemap") {
      if (!sitemapUrl.trim()) return;
      detectMut.mutate({ sitemapUrl: sitemapUrl.trim() });
    } else {
      if (!urlListText.trim()) return;
      detectFromListMut.mutate({ urls: urlListText.trim() });
    }
  };

  /* ── Filtered & sorted results ────────────────────────────────── */
  const filteredResults = useMemo(() => {
    if (!analysis) return [];
    let pages = analysis.pages;

    if (filterSeverity !== "all") {
      pages = pages.filter((p) => p.severity === filterSeverity);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      pages = pages.filter((p) => p.url.toLowerCase().includes(q));
    }

    pages = [...pages].sort((a, b) => {
      let cmp = 0;
      if (sortField === "url") cmp = a.url.localeCompare(b.url);
      else if (sortField === "inbound") cmp = a.inboundCount - b.inboundCount;
      else if (sortField === "outbound") cmp = a.outboundInternalCount - b.outboundInternalCount;
      else {
        const order: Record<OrphanSeverity, number> = { orphan: 0, weak: 1, healthy: 2 };
        cmp = order[a.severity] - order[b.severity];
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return pages;
  }, [analysis, filterSeverity, searchQuery, sortField, sortDir]);

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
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
              <Unlink size={28} style={{ color: "#00F0FF" }} />
              Orphan Page Detector
            </h1>
            <p className="text-sm mt-1" style={{ color: "#8B95A5" }}>
              Crawl your sitemap to find pages with no internal links pointing to them. Orphan pages are invisible to search engines.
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
            {/* Mode toggle */}
            <div className="flex items-center gap-3 mb-5">
              <button
                onClick={() => setInputMode("sitemap")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                style={{
                  background: inputMode === "sitemap" ? "rgba(0,240,255,0.12)" : "rgba(139,149,165,0.06)",
                  color: inputMode === "sitemap" ? "#00F0FF" : "#8B95A5",
                  border: `1px solid ${inputMode === "sitemap" ? "rgba(0,240,255,0.3)" : "transparent"}`,
                }}
              >
                <Globe size={16} />
                Sitemap URL
              </button>
              <button
                onClick={() => setInputMode("urls")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                style={{
                  background: inputMode === "urls" ? "rgba(0,240,255,0.12)" : "rgba(139,149,165,0.06)",
                  color: inputMode === "urls" ? "#00F0FF" : "#8B95A5",
                  border: `1px solid ${inputMode === "urls" ? "rgba(0,240,255,0.3)" : "transparent"}`,
                }}
              >
                <FileText size={16} />
                Paste URLs
              </button>
            </div>

            {/* Sitemap URL input */}
            {inputMode === "sitemap" && (
              <div className="flex gap-3">
                <input
                  type="text"
                  value={sitemapUrl}
                  onChange={(e) => setSitemapUrl(e.target.value)}
                  placeholder="https://example.com/sitemap.xml"
                  className="flex-1 rounded-lg px-4 py-3 text-sm font-mono focus:outline-none focus:ring-2"
                  style={{
                    background: "#0B1120",
                    color: "#E0E6ED",
                    border: "1px solid rgba(0,240,255,0.15)",
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleScan()}
                />
                <button
                  onClick={handleScan}
                  disabled={!sitemapUrl.trim() || isPending}
                  className="flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold transition-all disabled:opacity-40"
                  style={{
                    background: "#00F0FF",
                    color: "#0B1120",
                  }}
                >
                  {isPending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  Scan for Orphans
                </button>
              </div>
            )}

            {/* URL list input */}
            {inputMode === "urls" && (
              <>
                <textarea
                  value={urlListText}
                  onChange={(e) => setUrlListText(e.target.value)}
                  placeholder={`Paste one URL per line:\nhttps://example.com/page-1\nhttps://example.com/page-2\nhttps://example.com/about`}
                  rows={8}
                  className="w-full rounded-lg px-4 py-3 text-sm font-mono focus:outline-none focus:ring-2 resize-y mb-4"
                  style={{
                    background: "#0B1120",
                    color: "#E0E6ED",
                    border: "1px solid rgba(0,240,255,0.15)",
                  }}
                />
                <button
                  onClick={handleScan}
                  disabled={!urlListText.trim() || isPending}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-40"
                  style={{
                    background: "#00F0FF",
                    color: "#0B1120",
                  }}
                >
                  {isPending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  Scan for Orphans
                </button>
              </>
            )}

            {/* Info note */}
            <div className="mt-4 flex items-start gap-2">
              <AlertTriangle size={14} style={{ color: "#FFB84D", marginTop: 2, flexShrink: 0 }} />
              <p className="text-xs" style={{ color: "#8B95A5" }}>
                This tool crawls every page in your sitemap to extract internal links. For large sites (200+ pages), this may take several minutes.
                Sites with bot protection may block some requests.
              </p>
            </div>
          </div>

          {/* Loading state */}
          {isPending && (
            <div className="flex flex-col items-center justify-center py-16">
              <div className="relative mb-6">
                <Loader2 size={56} className="animate-spin" style={{ color: "#00F0FF" }} />
                <Layers size={24} style={{ color: "#00F0FF", position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)" }} />
              </div>
              <p className="text-base font-semibold text-white mb-1">Crawling pages & building link graph...</p>
              <p className="text-sm" style={{ color: "#8B95A5" }}>
                Fetching each page and extracting internal links. This may take a few minutes for larger sites.
              </p>
            </div>
          )}

          {/* Error state */}
          {isError && (
            <div
              className="rounded-xl p-6 mb-6"
              style={{ background: "rgba(255,107,107,0.08)", border: "1px solid rgba(255,107,107,0.2)" }}
            >
              <p className="text-sm font-medium" style={{ color: "#FF6B6B" }}>
                Error: {errorMessage || "Something went wrong"}
              </p>
            </div>
          )}

          {/* Results */}
          {analysis && !isPending && (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-4 gap-4 mb-6">
                {/* Total Pages */}
                <div
                  className="rounded-xl p-5"
                  style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.08)" }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: "#8B95A5" }}>
                    Total Pages
                  </p>
                  <p className="text-3xl font-bold text-white">{analysis.totalPages}</p>
                  <p className="text-xs mt-1" style={{ color: "#8B95A5" }}>
                    {analysis.crawledPages} crawled, {analysis.failedCrawls} failed
                  </p>
                </div>
                {/* Orphans */}
                <div
                  className="rounded-xl p-5"
                  style={{ background: "#111A2E", border: `1px solid ${SEVERITY_CONFIG.orphan.border}` }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: SEVERITY_CONFIG.orphan.color }}>
                    Orphan Pages
                  </p>
                  <p className="text-3xl font-bold" style={{ color: SEVERITY_CONFIG.orphan.color }}>
                    {analysis.orphanCount}
                  </p>
                  <p className="text-xs mt-1" style={{ color: "#8B95A5" }}>
                    0 inbound links
                  </p>
                </div>
                {/* Weak */}
                <div
                  className="rounded-xl p-5"
                  style={{ background: "#111A2E", border: `1px solid ${SEVERITY_CONFIG.weak.border}` }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: SEVERITY_CONFIG.weak.color }}>
                    Weak Pages
                  </p>
                  <p className="text-3xl font-bold" style={{ color: SEVERITY_CONFIG.weak.color }}>
                    {analysis.weakCount}
                  </p>
                  <p className="text-xs mt-1" style={{ color: "#8B95A5" }}>
                    1-2 inbound links
                  </p>
                </div>
                {/* Healthy */}
                <div
                  className="rounded-xl p-5"
                  style={{ background: "#111A2E", border: `1px solid ${SEVERITY_CONFIG.healthy.border}` }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: SEVERITY_CONFIG.healthy.color }}>
                    Healthy Pages
                  </p>
                  <p className="text-3xl font-bold" style={{ color: SEVERITY_CONFIG.healthy.color }}>
                    {analysis.healthyCount}
                  </p>
                  <p className="text-xs mt-1" style={{ color: "#8B95A5" }}>
                    3+ inbound links
                  </p>
                </div>
              </div>

              {/* Filter bar */}
              <div
                className="rounded-xl p-4 mb-4 flex items-center gap-4"
                style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.08)" }}
              >
                <Filter size={16} style={{ color: "#8B95A5" }} />
                <div className="flex gap-2">
                  {(["all", "orphan", "weak", "healthy"] as const).map((sev) => {
                    const isActive = filterSeverity === sev;
                    const count =
                      sev === "all"
                        ? analysis.totalPages
                        : sev === "orphan"
                        ? analysis.orphanCount
                        : sev === "weak"
                        ? analysis.weakCount
                        : analysis.healthyCount;

                    const cfg = sev === "all" ? null : SEVERITY_CONFIG[sev];
                    return (
                      <button
                        key={sev}
                        onClick={() => setFilterSeverity(sev)}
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
                        {sev === "all" ? "All" : cfg?.label} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="ml-auto relative">
                  <Search
                    size={14}
                    style={{
                      color: "#8B95A5",
                      position: "absolute",
                      left: 10,
                      top: "50%",
                      transform: "translateY(-50%)",
                    }}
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
                        onClick={() => handleSort("url")}
                      >
                        Page URL <SortIcon field="url" />
                      </th>
                      <th
                        className="text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider cursor-pointer select-none"
                        style={{ color: "#8B95A5", width: 130 }}
                        onClick={() => handleSort("inbound")}
                      >
                        Inbound <SortIcon field="inbound" />
                      </th>
                      <th
                        className="text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider cursor-pointer select-none"
                        style={{ color: "#8B95A5", width: 130 }}
                        onClick={() => handleSort("outbound")}
                      >
                        Outbound <SortIcon field="outbound" />
                      </th>
                      <th
                        className="text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider cursor-pointer select-none"
                        style={{ color: "#8B95A5", width: 130 }}
                        onClick={() => handleSort("severity")}
                      >
                        Status <SortIcon field="severity" />
                      </th>
                      <th
                        className="text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider"
                        style={{ color: "#8B95A5", width: 60 }}
                      >
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredResults.map((page, idx) => {
                      const cfg = SEVERITY_CONFIG[page.severity];
                      const SeverityIcon = cfg.icon;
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
                                {/* URL */}
                                <div className="flex-1 px-5 py-3" style={{ minWidth: 0 }}>
                                  <p
                                    className="text-sm font-mono truncate"
                                    style={{ color: "#E0E6ED" }}
                                    title={page.url}
                                  >
                                    {page.url}
                                  </p>
                                  {page.error && (
                                    <p className="text-xs mt-0.5" style={{ color: "#FF6B6B" }}>
                                      Crawl error: {page.error}
                                    </p>
                                  )}
                                </div>
                                {/* Inbound count */}
                                <div className="px-5 py-3 text-center" style={{ width: 130 }}>
                                  <span
                                    className="text-sm font-semibold"
                                    style={{
                                      color:
                                        page.inboundCount === 0
                                          ? "#FF6B6B"
                                          : page.inboundCount <= 2
                                          ? "#FFB84D"
                                          : "#00E5A0",
                                    }}
                                  >
                                    {page.inboundCount}
                                  </span>
                                </div>
                                {/* Outbound count */}
                                <div className="px-5 py-3 text-center" style={{ width: 130 }}>
                                  <span className="text-sm" style={{ color: "#E0E6ED" }}>
                                    {page.outboundInternalCount}
                                  </span>
                                </div>
                                {/* Severity badge */}
                                <div className="px-5 py-3 text-center" style={{ width: 130 }}>
                                  <span
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
                                    style={{ background: cfg.bg, color: cfg.color }}
                                  >
                                    <SeverityIcon size={12} />
                                    {cfg.label}
                                  </span>
                                </div>
                                {/* Expand */}
                                <div className="px-5 py-3 text-center" style={{ width: 60 }}>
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
                                  className="px-5 pb-4 pt-2"
                                  style={{ background: "rgba(0,240,255,0.02)" }}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="grid grid-cols-2 gap-4">
                                    {/* Inbound links list */}
                                    <div>
                                      <p
                                        className="text-xs font-semibold uppercase mb-2 flex items-center gap-1.5"
                                        style={{ color: "#8B95A5" }}
                                      >
                                        <LinkIcon size={12} />
                                        Pages linking here ({page.inboundCount})
                                      </p>
                                      {page.inboundLinks.length > 0 ? (
                                        <div className="space-y-1 max-h-48 overflow-y-auto">
                                          {page.inboundLinks.map((link, li) => (
                                            <div
                                              key={li}
                                              className="flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded"
                                              style={{ background: "rgba(0,240,255,0.04)" }}
                                            >
                                              <ArrowUpRight size={10} style={{ color: "#00F0FF", flexShrink: 0 }} />
                                              <span
                                                className="truncate"
                                                style={{ color: "#E0E6ED" }}
                                                title={link}
                                              >
                                                {link}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <p className="text-xs italic" style={{ color: "#FF6B6B" }}>
                                          No internal pages link to this page
                                        </p>
                                      )}
                                    </div>

                                    {/* Details */}
                                    <div>
                                      <p
                                        className="text-xs font-semibold uppercase mb-2"
                                        style={{ color: "#8B95A5" }}
                                      >
                                        Details
                                      </p>
                                      <div className="space-y-2">
                                        <div
                                          className="flex items-center justify-between text-xs px-3 py-2 rounded"
                                          style={{ background: "rgba(0,240,255,0.04)" }}
                                        >
                                          <span style={{ color: "#8B95A5" }}>Severity</span>
                                          <span style={{ color: cfg.color }}>{cfg.description}</span>
                                        </div>
                                        <div
                                          className="flex items-center justify-between text-xs px-3 py-2 rounded"
                                          style={{ background: "rgba(0,240,255,0.04)" }}
                                        >
                                          <span style={{ color: "#8B95A5" }}>Outbound internal links</span>
                                          <span style={{ color: "#E0E6ED" }}>{page.outboundInternalCount}</span>
                                        </div>
                                        <div
                                          className="flex items-center justify-between text-xs px-3 py-2 rounded"
                                          style={{ background: "rgba(0,240,255,0.04)" }}
                                        >
                                          <span style={{ color: "#8B95A5" }}>In sitemap</span>
                                          <span style={{ color: page.inSitemap ? "#00E5A0" : "#8B95A5" }}>
                                            {page.inSitemap ? "Yes" : "N/A"}
                                          </span>
                                        </div>
                                        {page.error && (
                                          <div
                                            className="flex items-center justify-between text-xs px-3 py-2 rounded"
                                            style={{ background: "rgba(255,107,107,0.06)" }}
                                          >
                                            <span style={{ color: "#FF6B6B" }}>Crawl error</span>
                                            <span style={{ color: "#FF6B6B" }}>{page.error}</span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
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
                      {analysis.pages.length === 0
                        ? "No pages found in the sitemap."
                        : "No results match the current filter."}
                    </p>
                  </div>
                )}
              </div>

              {/* Timing info */}
              <div className="mt-4 text-right">
                <p className="text-xs" style={{ color: "#64748B" }}>
                  Scan completed at {new Date(analysis.completedAt).toLocaleString()} — {analysis.crawledPages} pages crawled
                </p>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
