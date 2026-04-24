/**
 * AuditLens — Orphan Scan Page (/orphan-pages/scan)
 * New scan form (sitemap URL or paste URLs), results table,
 * and "Save as Project" to persist results.
 */
import { useState, useMemo, useEffect } from "react";
import { useLocation } from "wouter";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { trpc } from "@/lib/trpc";
import {
  ArrowLeft,
  Search,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Unlink,
  Globe,
  FileText,
  Save,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  File,
} from "lucide-react";
import { toast } from "sonner";
import LoadFromProject from "@/components/LoadFromProject";
import SaveToProjectDialog from "@/components/SaveToProjectDialog";
import { useAuth } from "@/_core/hooks/useAuth";
import { useSnapshot } from "@/contexts/SnapshotContext";
import SnapshotBanner from "@/components/SnapshotBanner";

/* ------------------------------------------------------------------ */
/*  Types                                                               */
/* ------------------------------------------------------------------ */
type OrphanSeverity = "orphan" | "weak" | "healthy";

interface LinkSuggestion {
  sourceUrl: string;
  reason: string;
  score: number;
}

interface PageLinkData {
  url: string;
  inboundCount: number;
  inboundLinks: string[];
  outboundInternalCount: number;
  severity: OrphanSeverity;
  inSitemap: boolean;
  error?: string;
  suggestions?: LinkSuggestion[];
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
/*  Severity config                                                     */
/* ------------------------------------------------------------------ */
const SEVERITY_CONFIG: Record<
  OrphanSeverity,
  { label: string; color: string; bg: string; icon: any }
> = {
  orphan: { label: "Orphan", color: "#FF6B6B", bg: "rgba(255,107,107,0.12)", icon: XCircle },
  weak:   { label: "Weak",   color: "#FFB84D", bg: "rgba(255,184,77,0.12)",  icon: AlertTriangle },
  healthy:{ label: "Healthy",color: "#00E5A0", bg: "rgba(0,229,160,0.12)",   icon: CheckCircle2 },
};

/* ================================================================== */
/*  OrphanScan                                                         */
/* ================================================================== */
export default function OrphanScan() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const { snapshot, clearSnapshot } = useSnapshot();

  /* Snapshot rehydration — load saved data when navigating from ProjectDetail */
  const [isSnapshotView, setIsSnapshotView] = useState(false);

  /* Input state */
  const [inputMode, setInputMode] = useState<"sitemap" | "paste">("sitemap");
  const [sitemapUrl, setSitemapUrl] = useState("");
  const [urlListText, setUrlListText] = useState("");

  /* Results state */
  const [analysis, setAnalysis] = useState<OrphanAnalysis | null>(null);

  /* Filter / sort */
  const [filterSeverity, setFilterSeverity] = useState<OrphanSeverity | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<"url" | "inbound" | "outbound" | "severity">("severity");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  /* Save modal (legacy — save as orphan project) */
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [projectName, setProjectName] = useState("");

  /* Save to Project snapshot dialog */
  const [showSaveToProject, setShowSaveToProject] = useState(false);

  /* Export dropdown */
  const [showExportMenu, setShowExportMenu] = useState(false);

  /* ── Snapshot rehydration ────────────────────────────────────── */
  useEffect(() => {
    if (snapshot && snapshot.scanType === "orphan_scan") {
      try {
        const parsed = JSON.parse(snapshot.resultJson) as OrphanAnalysis;
        setAnalysis(parsed);
        setIsSnapshotView(true);
      } catch {
        toast.error("Failed to load snapshot data");
        clearSnapshot();
      }
    }
  }, [snapshot, clearSnapshot]);

  /* ── tRPC mutations ─────────────────────────────────────────────── */
  const scanSitemapMut = trpc.seo.detectOrphans.useMutation({
    onSuccess: (data: unknown) => setAnalysis(data as OrphanAnalysis),
    onError: (e: { message: string }) => toast.error(`Scan failed: ${e.message}`),
  });

  const scanListMut = trpc.seo.detectOrphansFromList.useMutation({
    onSuccess: (data: unknown) => setAnalysis(data as OrphanAnalysis),
    onError: (e: { message: string }) => toast.error(`Scan failed: ${e.message}`),
  });

  const scanMut = inputMode === "sitemap" ? scanSitemapMut : scanListMut;

  const createProjectMut = trpc.seo.createSitemapProject.useMutation({
    onSuccess: async (newId: unknown) => {
      const id = newId as number;
      // Update scan stats on the new project
      if (analysis) {
        await updateStatsMut.mutateAsync({
          id,
          orphanCount: analysis.orphanCount,
          weakCount: analysis.weakCount,
          totalPages: analysis.totalPages,
        });
      }
      utils.seo.listSitemapProjects.invalidate();
      toast.success("Project saved!");
      setShowSaveModal(false);
      navigate(`/orphan-pages/project/${id}`);
    },
    onError: (e) => toast.error(e.message),
  });

  const updateStatsMut = trpc.seo.updateSitemapProjectStats.useMutation();

  const exportPDFMut = trpc.seo.exportOrphanPDF.useMutation({
    onSuccess: (data) => {
      downloadBase64(data.base64, data.filename, "application/pdf");
      toast.success("PDF downloaded");
      setShowExportMenu(false);
    },
    onError: (e) => toast.error(`Export failed: ${e.message}`),
  });

  const exportXLSXMut = trpc.seo.exportOrphanXLSX.useMutation({
    onSuccess: (data) => {
      downloadBase64(data.base64, data.filename, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      toast.success("XLSX downloaded");
      setShowExportMenu(false);
    },
    onError: (e) => toast.error(`Export failed: ${e.message}`),
  });

  /* ── Download helper ────────────────────────────────────────────── */
  const downloadBase64 = (b64: string, filename: string, mime: string) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = () => {
    if (!analysis) return;
    exportPDFMut.mutate({ analysis });
  };

  const handleExportXLSX = () => {
    if (!analysis) return;
    exportXLSXMut.mutate({ analysis });
  };

  /* ── Handlers ───────────────────────────────────────────────────── */
  const handleScan = () => {
    setAnalysis(null);
    setExpandedRows(new Set());
    if (inputMode === "sitemap") {
      const url = sitemapUrl.trim();
      if (!url) { toast.error("Enter a sitemap URL"); return; }
      scanSitemapMut.mutate({ sitemapUrl: url });
    } else {
      const urlsStr = urlListText.trim();
      if (!urlsStr) { toast.error("Paste at least one URL"); return; }
      scanListMut.mutate({ urls: urlsStr });
    }
  };

  const handleSaveProject = () => {
    if (!projectName.trim()) { toast.error("Enter a project name"); return; }
    const content = inputMode === "sitemap" ? sitemapUrl.trim() : urlListText.trim();
    createProjectMut.mutate({
      name: projectName.trim(),
      type: inputMode === "sitemap" ? "sitemap_url" : "url_list",
      content,
    });
  };

  const toggleRow = (url: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      next.has(url) ? next.delete(url) : next.add(url);
      return next;
    });
  };

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortField(field); setSortDir("asc"); }
  };

  /* ── Filtered results ───────────────────────────────────────────── */
  const filteredResults = useMemo(() => {
    if (!analysis) return [];
    let pages = analysis.pages;
    if (filterSeverity !== "all") pages = pages.filter((p) => p.severity === filterSeverity);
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

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field) return null;
    return sortDir === "asc"
      ? <ChevronUp size={13} style={{ display: "inline", marginLeft: 3 }} />
      : <ChevronDown size={13} style={{ display: "inline", marginLeft: 3 }} />;
  };

  /* ── Render ─────────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="flex-1 px-8 pb-10 pt-0">

          {/* Snapshot banner */}
          {isSnapshotView && <SnapshotBanner />}

          {/* Header */}
          <div className="flex items-center gap-4 pt-7 mb-7">
            <button
              onClick={() => navigate("/orphan-pages")}
              className="flex items-center gap-1.5 text-sm transition-colors hover:text-white"
              style={{ color: "#8B95A5" }}
            >
              <ArrowLeft size={16} />
              Projects
            </button>
            <span style={{ color: "#2D3748" }}>/</span>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Unlink size={20} style={{ color: "#00F0FF" }} />
              New Scan
            </h1>
          </div>

          {/* Input card */}
          <div
            className="rounded-2xl p-6 mb-7"
            style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.08)" }}
          >
            {/* Mode toggle + Load from Project */}
            <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setInputMode("sitemap")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                style={{
                  background: inputMode === "sitemap" ? "rgba(0,240,255,0.12)" : "rgba(139,149,165,0.06)",
                  color: inputMode === "sitemap" ? "#00F0FF" : "#8B95A5",
                  border: `1px solid ${inputMode === "sitemap" ? "rgba(0,240,255,0.3)" : "transparent"}`,
                }}
              >
                <Globe size={14} /> Sitemap URL
              </button>
              <button
                onClick={() => setInputMode("paste")}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                style={{
                  background: inputMode === "paste" ? "rgba(0,240,255,0.12)" : "rgba(139,149,165,0.06)",
                  color: inputMode === "paste" ? "#00F0FF" : "#8B95A5",
                  border: `1px solid ${inputMode === "paste" ? "rgba(0,240,255,0.3)" : "transparent"}`,
                }}
              >
                <FileText size={14} /> Paste URLs
              </button>
            </div>
            <LoadFromProject
              onSelect={(sitemap) => {
                if (sitemap.type === "sitemap_url") {
                  setInputMode("sitemap");
                  setSitemapUrl(sitemap.content);
                } else {
                  setInputMode("paste");
                  setUrlListText(sitemap.content);
                }
              }}
            />
            </div>

            {inputMode === "sitemap" ? (
              <div className="flex gap-3">
                <input
                  type="text"
                  value={sitemapUrl}
                  onChange={(e) => setSitemapUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleScan()}
                  placeholder="https://example.com/sitemap.xml"
                  className="flex-1 rounded-xl px-4 py-3 text-sm font-mono focus:outline-none"
                  style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.12)" }}
                />
                <button
                  onClick={handleScan}
                  disabled={scanMut.isPending}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-all hover:brightness-110"
                  style={{ background: "#00F0FF", color: "#0B1120" }}
                >
                  {scanMut.isPending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  Scan for Orphans
                </button>
              </div>
            ) : (
              <div>
                <textarea
                  value={urlListText}
                  onChange={(e) => setUrlListText(e.target.value)}
                  placeholder={"https://example.com/page-1\nhttps://example.com/page-2\nhttps://example.com/page-3"}
                  rows={6}
                  className="w-full rounded-xl px-4 py-3 text-sm font-mono focus:outline-none resize-y mb-3"
                  style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.12)" }}
                />
                <button
                  onClick={handleScan}
                  disabled={scanMut.isPending}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold disabled:opacity-50 transition-all hover:brightness-110"
                  style={{ background: "#00F0FF", color: "#0B1120" }}
                >
                  {scanMut.isPending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  Scan for Orphans
                </button>
              </div>
            )}

            <p className="text-xs mt-3" style={{ color: "#374151" }}>
              This tool crawls every page to extract internal links. Large sites (200+ pages) may take several minutes.
            </p>
          </div>

          {/* Loading state */}
          {scanMut.isPending && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <Loader2 size={36} className="animate-spin" style={{ color: "#00F0FF" }} />
              <p className="text-sm font-medium" style={{ color: "#8B95A5" }}>
                Crawling pages and building link graph…
              </p>
              <p className="text-xs" style={{ color: "#374151" }}>
                This may take a minute for large sites.
              </p>
            </div>
          )}

          {/* Results */}
          {analysis && !scanMut.isPending && (
            <>
              {/* Summary cards + save button */}
              <div className="flex items-start justify-between gap-4 mb-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
                  {[
                    { label: "Total Pages", value: analysis.totalPages, color: "#00F0FF", bg: "rgba(0,240,255,0.08)" },
                    { label: "Orphans",     value: analysis.orphanCount,  color: "#FF6B6B", bg: "rgba(255,107,107,0.08)" },
                    { label: "Weak",        value: analysis.weakCount,    color: "#FFB84D", bg: "rgba(255,184,77,0.08)" },
                    { label: "Healthy",     value: analysis.healthyCount, color: "#00E5A0", bg: "rgba(0,229,160,0.08)" },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-xl p-4"
                      style={{ background: s.bg, border: `1px solid ${s.color}22` }}
                    >
                      <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: s.color }}>
                        {s.label}
                      </p>
                      <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {/* Export dropdown */}
                  <div className="relative">
                    <button
                      onClick={() => setShowExportMenu(!showExportMenu)}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
                      style={{ background: "rgba(0,240,255,0.1)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.2)" }}
                    >
                      <Download size={15} />
                      Export
                      <ChevronDown size={13} />
                    </button>
                    {showExportMenu && (
                      <div
                        className="absolute right-0 mt-2 w-48 rounded-xl py-2 z-50 shadow-xl"
                        style={{ background: "#1A2340", border: "1px solid rgba(0,240,255,0.15)" }}
                      >
                        <button
                          onClick={handleExportPDF}
                          disabled={exportPDFMut.isPending}
                          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-left hover:bg-white/5 transition-colors disabled:opacity-50"
                          style={{ color: "#E0E6ED" }}
                        >
                          {exportPDFMut.isPending ? <Loader2 size={15} className="animate-spin" style={{ color: "#FF6B6B" }} /> : <File size={15} style={{ color: "#FF6B6B" }} />}
                          Export as PDF
                        </button>
                        <button
                          onClick={handleExportXLSX}
                          disabled={exportXLSXMut.isPending}
                          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-left hover:bg-white/5 transition-colors disabled:opacity-50"
                          style={{ color: "#E0E6ED" }}
                        >
                          {exportXLSXMut.isPending ? <Loader2 size={15} className="animate-spin" style={{ color: "#10B981" }} /> : <FileSpreadsheet size={15} style={{ color: "#10B981" }} />}
                          Export as XLSX
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => { setProjectName(""); setShowSaveModal(true); }}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
                    style={{ background: "rgba(0,229,160,0.12)", color: "#00E5A0", border: "1px solid rgba(0,229,160,0.25)" }}
                  >
                    <Save size={15} />
                    Save as Project
                  </button>
                  <button
                    onClick={() => setShowSaveToProject(true)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
                    style={{ background: "rgba(139,92,246,0.12)", color: "#A78BFA", border: "1px solid rgba(139,92,246,0.25)" }}
                  >
                    <Save size={15} />
                    Save Snapshot
                  </button>
                </div>
              </div>

              {/* Filter + search bar */}
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                {(["all", "orphan", "weak", "healthy"] as const).map((f) => {
                  const count = f === "all"
                    ? analysis.totalPages
                    : f === "orphan" ? analysis.orphanCount
                    : f === "weak" ? analysis.weakCount
                    : analysis.healthyCount;
                  const cfg = f !== "all" ? SEVERITY_CONFIG[f] : null;
                  const isActive = filterSeverity === f;
                  return (
                    <button
                      key={f}
                      onClick={() => setFilterSeverity(f)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                      style={{
                        background: isActive ? (cfg?.bg ?? "rgba(0,240,255,0.12)") : "rgba(139,149,165,0.06)",
                        color: isActive ? (cfg?.color ?? "#00F0FF") : "#8B95A5",
                        border: `1px solid ${isActive ? (cfg?.color ?? "#00F0FF") + "44" : "transparent"}`,
                      }}
                    >
                      {f === "all" ? "All" : cfg!.label} ({count})
                    </button>
                  );
                })}
                <div className="flex-1 min-w-[200px]">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "#4B5563" }} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by URL…"
                      className="w-full pl-9 pr-4 py-1.5 rounded-lg text-xs focus:outline-none"
                      style={{ background: "#111A2E", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.08)" }}
                    />
                  </div>
                </div>
              </div>

              {/* Results table */}
              <div
                className="rounded-2xl overflow-hidden"
                style={{ border: "1px solid rgba(0,240,255,0.08)" }}
              >
                {/* Table header */}
                <div
                  className="grid text-xs font-semibold uppercase tracking-wide px-5 py-3"
                  style={{
                    gridTemplateColumns: "1fr 90px 80px 80px 32px",
                    background: "#0D1526",
                    color: "#4B5563",
                    borderBottom: "1px solid rgba(0,240,255,0.06)",
                  }}
                >
                  <button className="text-left hover:text-white transition-colors" onClick={() => handleSort("url")}>
                    URL <SortIcon field="url" />
                  </button>
                  <button className="text-center hover:text-white transition-colors" onClick={() => handleSort("severity")}>
                    Status <SortIcon field="severity" />
                  </button>
                  <button className="text-center hover:text-white transition-colors" onClick={() => handleSort("inbound")}>
                    Inbound <SortIcon field="inbound" />
                  </button>
                  <button className="text-center hover:text-white transition-colors" onClick={() => handleSort("outbound")}>
                    Outbound <SortIcon field="outbound" />
                  </button>
                  <div />
                </div>

                {filteredResults.length === 0 ? (
                  <div className="py-10 text-center" style={{ background: "#0D1526" }}>
                    <p className="text-sm" style={{ color: "#4B5563" }}>No pages match the current filter.</p>
                  </div>
                ) : (
                  filteredResults.map((page, i) => {
                    const cfg = SEVERITY_CONFIG[page.severity];
                    const Icon = cfg.icon;
                    const isExpanded = expandedRows.has(page.url);
                    return (
                      <div
                        key={page.url}
                        style={{
                          background: i % 2 === 0 ? "#0D1526" : "#0B1120",
                          borderBottom: "1px solid rgba(0,240,255,0.04)",
                        }}
                      >
                        <div
                          className="grid items-center px-5 py-3 cursor-pointer hover:bg-white/[0.02] transition-colors"
                          style={{ gridTemplateColumns: "1fr 90px 80px 80px 32px" }}
                          onClick={() => toggleRow(page.url)}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="text-xs font-mono truncate"
                              style={{ color: "#CBD5E1" }}
                              title={page.url}
                            >
                              {page.url}
                            </span>
                            <a
                              href={page.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0 opacity-0 hover:opacity-100 transition-opacity"
                            >
                              <ArrowUpRight size={12} style={{ color: "#4B5563" }} />
                            </a>
                          </div>
                          <div className="flex justify-center">
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                              style={{ background: cfg.bg, color: cfg.color }}
                            >
                              <Icon size={10} />
                              {cfg.label}
                            </span>
                          </div>
                          <p className="text-center text-sm font-semibold" style={{ color: "#8B95A5" }}>
                            {page.inboundCount}
                          </p>
                          <p className="text-center text-sm font-semibold" style={{ color: "#8B95A5" }}>
                            {page.outboundInternalCount}
                          </p>
                          <div className="flex justify-center">
                            {isExpanded
                              ? <ChevronUp size={14} style={{ color: "#4B5563" }} />
                              : <ChevronDown size={14} style={{ color: "#4B5563" }} />}
                          </div>
                        </div>

                        {/* Expanded detail */}
                        {isExpanded && (
                          <div
                            className="px-5 pb-4 pt-1"
                            style={{ borderTop: "1px solid rgba(0,240,255,0.04)" }}
                          >
                            {page.error ? (
                              <p className="text-xs" style={{ color: "#FF6B6B" }}>Crawl error: {page.error}</p>
                            ) : (
                              <div className="space-y-4">
                                {/* Inbound links */}
                                {page.inboundLinks.length === 0 ? (
                                  <p className="text-xs" style={{ color: "#4B5563" }}>
                                    No internal pages link to this URL.
                                  </p>
                                ) : (
                                  <div>
                                    <p className="text-xs font-semibold mb-2" style={{ color: "#8B95A5" }}>
                                      Linked from ({page.inboundLinks.length}):
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                      {page.inboundLinks.map((link) => (
                                        <a
                                          key={link}
                                          href={link}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[11px] font-mono px-2 py-1 rounded-lg hover:brightness-110 transition-colors"
                                          style={{
                                            background: "rgba(0,240,255,0.06)",
                                            color: "#00F0FF",
                                            border: "1px solid rgba(0,240,255,0.12)",
                                          }}
                                        >
                                          {link}
                                        </a>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Link suggestions for orphan/weak pages */}
                                {page.suggestions && page.suggestions.length > 0 && (
                                  <div>
                                    <p className="text-xs font-semibold mb-2 flex items-center gap-1.5" style={{ color: "#00E5A0" }}>
                                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M9 18l6-6-6-6" />
                                      </svg>
                                      Suggested pages to add a link from:
                                    </p>
                                    <div className="space-y-2">
                                      {page.suggestions.map((s) => (
                                        <div
                                          key={s.sourceUrl}
                                          className="flex items-start gap-3 px-3 py-2 rounded-lg"
                                          style={{
                                            background: "rgba(0,229,160,0.05)",
                                            border: "1px solid rgba(0,229,160,0.12)",
                                          }}
                                        >
                                          <div className="flex-1 min-w-0">
                                            <a
                                              href={s.sourceUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="text-[11px] font-mono hover:underline truncate block"
                                              style={{ color: "#00E5A0" }}
                                              title={s.sourceUrl}
                                            >
                                              {s.sourceUrl}
                                            </a>
                                            <p className="text-[10px] mt-0.5" style={{ color: "#6B7280" }}>
                                              {s.reason}
                                            </p>
                                          </div>
                                          <span
                                            className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
                                            style={{
                                              background: s.score >= 50 ? "rgba(0,229,160,0.15)" : "rgba(255,184,77,0.15)",
                                              color: s.score >= 50 ? "#00E5A0" : "#FFB84D",
                                            }}
                                          >
                                            {s.score}%
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Save as Project modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.6)" }}>
          <div
            className="rounded-2xl p-7 w-full max-w-sm mx-4"
            style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.15)" }}
          >
            <h3 className="text-base font-bold mb-1" style={{ color: "#E0E6ED" }}>Save as Project</h3>
            <p className="text-xs mb-5" style={{ color: "#4B5563" }}>
              Give this scan a name so you can re-run it later.
            </p>
            <input
              autoFocus
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSaveProject()}
              placeholder="e.g. MedicareFAQ Production"
              className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none mb-5"
              style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.2)" }}
            />
            <div className="flex gap-3">
              <button
                onClick={handleSaveProject}
                disabled={createProjectMut.isPending || !projectName.trim()}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 transition-all hover:brightness-110"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                {createProjectMut.isPending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                Save Project
              </button>
              <button
                onClick={() => setShowSaveModal(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors"
                style={{ background: "rgba(139,149,165,0.08)", color: "#8B95A5" }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Snapshot to Project dialog */}
      {analysis && showSaveToProject && (
        <SaveToProjectDialog
          open={showSaveToProject}
          onClose={() => setShowSaveToProject(false)}
          scanType="orphan_scan"
          defaultLabel={`Orphan scan — ${new Date().toLocaleDateString()}`}
          summary={{
            totalPages: analysis.totalPages,
            orphanCount: analysis.orphanCount,
            weakCount: analysis.weakCount,
            healthyCount: analysis.healthyCount,
          }}
          resultJson={JSON.stringify(analysis)}
        />
      )}
    </div>
  );
}
