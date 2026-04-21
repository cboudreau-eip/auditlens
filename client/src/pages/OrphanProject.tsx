/**
 * AuditLens — Orphan Project Detail Page (/orphan-pages/project/:id)
 * Shows last scan results for a saved project.
 * Allows re-scanning, editing URLs, renaming, and deleting.
 */
import { useState, useMemo } from "react";
import { useLocation, useParams } from "wouter";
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
  Pencil,
  Trash2,
  RefreshCw,
  Save,
  Check,
  X,
  ArrowUpRight,
  Clock,
  Download,
  FileSpreadsheet,
  File,
} from "lucide-react";
import { toast } from "sonner";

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

interface SitemapProject {
  id: number;
  name: string;
  type: "sitemap_url" | "url_list";
  content: string;
  lastScannedAt: Date | null;
  lastOrphanCount: number | null;
  lastWeakCount: number | null;
  lastTotalPages: number | null;
  createdAt: Date;
  updatedAt: Date;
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

function formatDate(d: Date | null): string {
  if (!d) return "Never scanned";
  return new Date(d).toLocaleDateString(undefined, {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/* ================================================================== */
/*  OrphanProject                                                      */
/* ================================================================== */
export default function OrphanProject() {
  const [, navigate] = useLocation();
  const params = useParams<{ id: string }>();
  const projectId = parseInt(params.id ?? "0", 10);
  const utils = trpc.useUtils();

  /* Project data */
  const { data: projects = [], isLoading: projectsLoading } =
    trpc.seo.listSitemapProjects.useQuery();
  const project = (projects as SitemapProject[]).find((p) => p.id === projectId);

  /* Live scan results */
  const [analysis, setAnalysis] = useState<OrphanAnalysis | null>(null);

  /* Edit mode */
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState("");

  /* Rename */
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState("");

  /* Export dropdown */
  const [showExportMenu, setShowExportMenu] = useState(false);

  /* Filter / sort */
  const [filterSeverity, setFilterSeverity] = useState<OrphanSeverity | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<"url" | "inbound" | "outbound" | "severity">("severity");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  /* ── tRPC mutations ─────────────────────────────────────────────── */
  const scanSitemapMut = trpc.seo.detectOrphans.useMutation({
    onSuccess: async (data: unknown) => {
      const result = data as OrphanAnalysis;
      setAnalysis(result);
      await updateStatsMut.mutateAsync({
        id: projectId,
        orphanCount: result.orphanCount,
        weakCount: result.weakCount,
        totalPages: result.totalPages,
      });
      utils.seo.listSitemapProjects.invalidate();
      toast.success("Scan complete");
    },
    onError: (e) => toast.error(`Scan failed: ${e.message}`),
  });

  const scanListMut = trpc.seo.detectOrphansFromList.useMutation({
    onSuccess: async (data: unknown) => {
      const result = data as OrphanAnalysis;
      setAnalysis(result);
      await updateStatsMut.mutateAsync({
        id: projectId,
        orphanCount: result.orphanCount,
        weakCount: result.weakCount,
        totalPages: result.totalPages,
      });
      utils.seo.listSitemapProjects.invalidate();
      toast.success("Scan complete");
    },
    onError: (e) => toast.error(`Scan failed: ${e.message}`),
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

  const updateContentMut = trpc.seo.updateSitemapProject.useMutation({
    onSuccess: () => {
      utils.seo.listSitemapProjects.invalidate();
      toast.success("Project updated");
      setIsEditing(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const renameMut = trpc.seo.updateSitemapProject.useMutation({
    onSuccess: () => {
      utils.seo.listSitemapProjects.invalidate();
      toast.success("Renamed");
      setIsRenaming(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = trpc.seo.deleteSitemapProject.useMutation({
    onSuccess: () => {
      toast.success("Project deleted");
      navigate("/orphan-pages");
    },
    onError: (e) => toast.error(e.message),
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
    exportPDFMut.mutate({ analysis, projectName: project?.name });
  };

  const handleExportXLSX = () => {
    if (!analysis) return;
    exportXLSXMut.mutate({ analysis, projectName: project?.name });
  };

  /* ── Handlers ───────────────────────────────────────────────────── */
  const handleRescan = () => {
    if (!project) return;
    setAnalysis(null);
    setExpandedRows(new Set());
    if (project.type === "sitemap_url") {
      scanSitemapMut.mutate({ sitemapUrl: project.content });
    } else {
      scanListMut.mutate({ urls: project.content });
    }
  };

  const handleSaveEdit = () => {
    if (!editContent.trim()) return;
    updateContentMut.mutate({ id: projectId, content: editContent.trim() });
  };

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortField(field); setSortDir("asc"); }
  };

  const toggleRow = (url: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      next.has(url) ? next.delete(url) : next.add(url);
      return next;
    });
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

  const isScanning = scanSitemapMut.isPending || scanListMut.isPending;

  /* ── Loading / not found ────────────────────────────────────────── */
  if (projectsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#0B1120" }}>
        <Loader2 size={32} className="animate-spin" style={{ color: "#00F0FF" }} />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen" style={{ background: "#0B1120" }}>
        <Sidebar />
        <div className="ml-[220px] min-h-screen flex flex-col items-center justify-center gap-4">
          <p className="text-base" style={{ color: "#8B95A5" }}>Project not found.</p>
          <button onClick={() => navigate("/orphan-pages")} className="text-sm" style={{ color: "#00F0FF" }}>
            ← Back to projects
          </button>
        </div>
      </div>
    );
  }

  /* ── Render ─────────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="flex-1 px-8 pb-10 pt-0">

          {/* Breadcrumb + header */}
          <div className="flex items-start justify-between pt-7 mb-7 gap-4">
            <div>
              <button
                onClick={() => navigate("/orphan-pages")}
                className="flex items-center gap-1.5 text-sm mb-3 transition-colors hover:text-white"
                style={{ color: "#8B95A5" }}
              >
                <ArrowLeft size={15} />
                All Projects
              </button>

              {/* Project name (editable) */}
              {isRenaming ? (
                <div className="flex items-center gap-2">
                  <input
                    autoFocus
                    value={renameVal}
                    onChange={(e) => setRenameVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") renameMut.mutate({ id: projectId, name: renameVal.trim() });
                      if (e.key === "Escape") setIsRenaming(false);
                    }}
                    className="text-xl font-bold rounded-lg px-3 py-1.5 focus:outline-none"
                    style={{ background: "#111A2E", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.3)" }}
                  />
                  <button
                    onClick={() => renameMut.mutate({ id: projectId, name: renameVal.trim() })}
                    className="p-1.5 rounded-lg"
                    style={{ color: "#00E5A0", background: "rgba(0,229,160,0.1)" }}
                  >
                    <Check size={15} />
                  </button>
                  <button onClick={() => setIsRenaming(false)} className="p-1.5 rounded-lg" style={{ color: "#8B95A5" }}>
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold flex items-center gap-3" style={{ color: "#E0E6ED" }}>
                    <Unlink size={24} style={{ color: "#00F0FF" }} />
                    {project.name}
                  </h1>
                  <button
                    onClick={() => { setRenameVal(project.name); setIsRenaming(true); }}
                    className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                    title="Rename"
                  >
                    <Pencil size={14} style={{ color: "#4B5563" }} />
                  </button>
                </div>
              )}

              {/* Meta row */}
              <div className="flex items-center gap-3 mt-2">
                <div className="flex items-center gap-1.5">
                  {project.type === "sitemap_url"
                    ? <Globe size={12} style={{ color: "#4B5563" }} />
                    : <FileText size={12} style={{ color: "#4B5563" }} />}
                  <span className="text-xs" style={{ color: "#4B5563" }}>
                    {project.type === "sitemap_url" ? "Sitemap URL" : "URL List"}
                  </span>
                </div>
                <span style={{ color: "#1E2A3A" }}>·</span>
                <div className="flex items-center gap-1.5">
                  <Clock size={12} style={{ color: "#4B5563" }} />
                  <span className="text-xs" style={{ color: "#4B5563" }}>
                    Last scanned: {formatDate(project.lastScannedAt)}
                  </span>
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Export dropdown — only visible when scan results exist */}
              {analysis && (
                <div className="relative">
                  <button
                    onClick={() => setShowExportMenu(!showExportMenu)}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                    style={{ background: "rgba(0,240,255,0.1)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.2)" }}
                  >
                    <Download size={14} />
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
              )}
              <button
                onClick={() => { setEditContent(project.content); setIsEditing(!isEditing); }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                style={{
                  background: isEditing ? "rgba(0,240,255,0.1)" : "rgba(139,149,165,0.08)",
                  color: isEditing ? "#00F0FF" : "#8B95A5",
                  border: `1px solid ${isEditing ? "rgba(0,240,255,0.2)" : "transparent"}`,
                }}
              >
                <Pencil size={14} />
                Edit URLs
              </button>
              <button
                onClick={handleRescan}
                disabled={isScanning}
                className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-50 transition-all hover:brightness-110"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                {isScanning ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                Re-scan
              </button>
              <button
                onClick={() => {
                  if (confirm(`Delete "${project.name}"? This cannot be undone.`)) {
                    deleteMut.mutate({ id: projectId });
                  }
                }}
                className="p-2 rounded-xl hover:bg-white/10 transition-colors"
                title="Delete project"
              >
                <Trash2 size={16} style={{ color: "#FF6B6B" }} />
              </button>
            </div>
          </div>

          {/* Edit URLs panel */}
          {isEditing && (
            <div
              className="rounded-2xl p-5 mb-6"
              style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.12)" }}
            >
              <p className="text-xs font-semibold mb-3" style={{ color: "#8B95A5" }}>
                {project.type === "sitemap_url" ? "Sitemap URL" : "URL List — one URL per line"}
              </p>
              {project.type === "sitemap_url" ? (
                <input
                  type="text"
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-sm font-mono focus:outline-none mb-4"
                  style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.12)" }}
                />
              ) : (
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={8}
                  className="w-full rounded-xl px-4 py-3 text-sm font-mono focus:outline-none resize-y mb-4"
                  style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.12)" }}
                />
              )}
              <div className="flex items-center gap-3">
                <button
                  onClick={handleSaveEdit}
                  disabled={!editContent.trim() || updateContentMut.isPending}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-40 transition-all hover:brightness-110"
                  style={{ background: "#00F0FF", color: "#0B1120" }}
                >
                  {updateContentMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Save Changes
                </button>
                <button
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl text-sm transition-colors"
                  style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}
                >
                  Cancel
                </button>
                <p className="text-xs" style={{ color: "#374151" }}>
                  Changes apply to the next re-scan.
                </p>
              </div>
            </div>
          )}

          {/* Last scan summary (from project stats, shown before a live scan) */}
          {!analysis && !isScanning && project.lastScannedAt && (
            <>
            <div className="flex items-center gap-2 mb-4 px-1">
              <AlertTriangle size={13} style={{ color: "#FFB84D" }} />
              <p className="text-xs" style={{ color: "#6B7280" }}>
                Run a re-scan to view full results and enable export.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
              {[
                { label: "Total Pages", value: project.lastTotalPages ?? 0, color: "#00F0FF", bg: "rgba(0,240,255,0.08)" },
                { label: "Orphans",     value: project.lastOrphanCount ?? 0, color: "#FF6B6B", bg: "rgba(255,107,107,0.08)" },
                { label: "Weak",        value: project.lastWeakCount ?? 0,   color: "#FFB84D", bg: "rgba(255,184,77,0.08)" },
                { label: "Healthy",     value: (project.lastTotalPages ?? 0) - (project.lastOrphanCount ?? 0) - (project.lastWeakCount ?? 0), color: "#00E5A0", bg: "rgba(0,229,160,0.08)" },
              ].map((s) => (
                <div key={s.label} className="rounded-xl p-4" style={{ background: s.bg, border: `1px solid ${s.color}22` }}>
                  <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: s.color }}>{s.label}</p>
                  <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
                </div>
              ))}
            </div>
            </>
          )}

          {/* No scan yet prompt */}
          {!analysis && !isScanning && !project.lastScannedAt && (
            <div
              className="flex flex-col items-center justify-center py-16 rounded-2xl mb-6"
              style={{ border: "1px dashed rgba(0,240,255,0.1)", background: "rgba(0,240,255,0.02)" }}
            >
              <p className="text-sm mb-4" style={{ color: "#4B5563" }}>
                This project hasn't been scanned yet.
              </p>
              <button
                onClick={handleRescan}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                <RefreshCw size={15} />
                Run First Scan
              </button>
            </div>
          )}

          {/* Scanning indicator */}
          {isScanning && (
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

          {/* Live results */}
          {analysis && !isScanning && (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                {[
                  { label: "Total Pages", value: analysis.totalPages,  color: "#00F0FF", bg: "rgba(0,240,255,0.08)" },
                  { label: "Orphans",     value: analysis.orphanCount, color: "#FF6B6B", bg: "rgba(255,107,107,0.08)" },
                  { label: "Weak",        value: analysis.weakCount,   color: "#FFB84D", bg: "rgba(255,184,77,0.08)" },
                  { label: "Healthy",     value: analysis.healthyCount,color: "#00E5A0", bg: "rgba(0,229,160,0.08)" },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl p-4" style={{ background: s.bg, border: `1px solid ${s.color}22` }}>
                    <p className="text-xs font-medium uppercase tracking-wide mb-1" style={{ color: s.color }}>{s.label}</p>
                    <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
                  </div>
                ))}
              </div>

              {/* Filter + search */}
              <div className="flex items-center gap-3 mb-4 flex-wrap">
                {(["all", "orphan", "weak", "healthy"] as const).map((f) => {
                  const count = f === "all" ? analysis.totalPages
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
              <div className="rounded-2xl overflow-hidden" style={{ border: "1px solid rgba(0,240,255,0.08)" }}>
                <div
                  className="grid text-xs font-semibold uppercase tracking-wide px-5 py-3"
                  style={{
                    gridTemplateColumns: "1fr 90px 80px 80px 32px",
                    background: "#0D1526",
                    color: "#4B5563",
                    borderBottom: "1px solid rgba(0,240,255,0.06)",
                  }}
                >
                  <button className="text-left hover:text-white transition-colors" onClick={() => handleSort("url")}>URL <SortIcon field="url" /></button>
                  <button className="text-center hover:text-white transition-colors" onClick={() => handleSort("severity")}>Status <SortIcon field="severity" /></button>
                  <button className="text-center hover:text-white transition-colors" onClick={() => handleSort("inbound")}>Inbound <SortIcon field="inbound" /></button>
                  <button className="text-center hover:text-white transition-colors" onClick={() => handleSort("outbound")}>Outbound <SortIcon field="outbound" /></button>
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
                            <span className="text-xs font-mono truncate" style={{ color: "#CBD5E1" }} title={page.url}>
                              {page.url}
                            </span>
                            <a
                              href={page.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0"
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
                          <p className="text-center text-sm font-semibold" style={{ color: "#8B95A5" }}>{page.inboundCount}</p>
                          <p className="text-center text-sm font-semibold" style={{ color: "#8B95A5" }}>{page.outboundInternalCount}</p>
                          <div className="flex justify-center">
                            {isExpanded ? <ChevronUp size={14} style={{ color: "#4B5563" }} /> : <ChevronDown size={14} style={{ color: "#4B5563" }} />}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-5 pb-4 pt-1" style={{ borderTop: "1px solid rgba(0,240,255,0.04)" }}>
                            {page.error ? (
                              <p className="text-xs" style={{ color: "#FF6B6B" }}>Crawl error: {page.error}</p>
                            ) : (
                              <div className="space-y-4">
                                {/* Inbound links */}
                                {page.inboundLinks.length === 0 ? (
                                  <p className="text-xs" style={{ color: "#4B5563" }}>No internal pages link to this URL.</p>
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
                                          style={{ background: "rgba(0,240,255,0.06)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.12)" }}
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
                                          style={{ background: "rgba(0,229,160,0.05)", border: "1px solid rgba(0,229,160,0.12)" }}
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
    </div>
  );
}
