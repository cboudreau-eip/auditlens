/**
 * AuditLens — Thin Content Scanner (/thin-content)
 * Scans pages for content depth: word count, reading time, content ratio.
 * Supports sitemap URL or pasted URL list input with custom thresholds.
 */
import React, { useState, useMemo, useEffect } from "react";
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
  FileText,
  BarChart3,
  Clock,
  Hash,
  Image,
  Link2,
  Heading,
  Download,
  FileSpreadsheet,
  File,
  Filter,
  ArrowUpDown,
  Settings2,
  Type,
  EyeOff,
  Eye,
  FolderOpen,
  MoreVertical,
} from "lucide-react";
import { toast } from "sonner";
import LoadFromProject, { type SelectedSitemap } from "@/components/LoadFromProject";
import SaveToProjectDialog from "@/components/SaveToProjectDialog";
import { useAuth } from "@/_core/hooks/useAuth";
import { useSnapshot } from "@/contexts/SnapshotContext";
import SnapshotBanner from "@/components/SnapshotBanner";

/* ------------------------------------------------------------------ */
/*  Types                                                               */
/* ------------------------------------------------------------------ */
type ContentStatus = "thin" | "adequate" | "good";

interface ThinContentPage {
  url: string;
  wordCount: number;
  readingTimeMinutes: number;
  contentRatio: number;
  headingCount: number;
  imageCount: number;
  linkCount: number;
  title: string;
  status: ContentStatus;
  snippet: string;
  error?: string;
  fetchedAt: string;
}

interface ThinContentSummary {
  totalPages: number;
  completedPages: number;
  failedPages: number;
  thinPages: number;
  adequatePages: number;
  goodPages: number;
  averageWordCount: number;
  medianWordCount: number;
  thinThreshold: number;
  adequateThreshold: number;
  pages: ThinContentPage[];
  startedAt: string;
  completedAt: string;
}

/* ------------------------------------------------------------------ */
/*  Status config                                                       */
/* ------------------------------------------------------------------ */
const STATUS_CONFIG: Record<
  ContentStatus,
  { label: string; color: string; bg: string; icon: any }
> = {
  thin:     { label: "Thin",     color: "#FF6B6B", bg: "rgba(255,107,107,0.12)", icon: XCircle },
  adequate: { label: "Adequate", color: "#FFB84D", bg: "rgba(255,184,77,0.12)",  icon: AlertTriangle },
  good:     { label: "Good",     color: "#00E5A0", bg: "rgba(0,229,160,0.12)",   icon: CheckCircle2 },
};

/* ================================================================== */
/*  ThinContent                                                         */
/* ================================================================== */
export default function ThinContent() {
  /* Input state */
  const [inputMode, setInputMode] = useState<"sitemap" | "paste">("sitemap");
  const [sitemapUrl, setSitemapUrl] = useState("");
  const [urlListText, setUrlListText] = useState("");
  const [thinThreshold, setThinThreshold] = useState(300);
  const [adequateThreshold, setAdequateThreshold] = useState(600);
  /* String mirrors for free-form editing (avoids parseInt resetting on partial input) */
  const [thinThresholdStr, setThinThresholdStr] = useState("300");
  const [adequateThresholdStr, setAdequateThresholdStr] = useState("600");
  const [showSettings, setShowSettings] = useState(false);

  /* Results state */
  const [results, setResults] = useState<ThinContentSummary | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  /* Filter / sort */
  const [filterStatus, setFilterStatus] = useState<ContentStatus | "all" | "error">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<"url" | "wordCount" | "readingTime" | "contentRatio" | "headings" | "images" | "links">("wordCount");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  /* Export dropdown */
  const [showExportMenu, setShowExportMenu] = useState(false);

  /* Save snapshot dialog */
  const [showSaveToProject, setShowSaveToProject] = useState(false);
  const { user } = useAuth();
  const { snapshot, clearSnapshot } = useSnapshot();
  const [isSnapshotView, setIsSnapshotView] = useState(false);

  /* Ignore list state */
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [showIgnored, setShowIgnored] = useState(false);
  const [localIgnoredUrls, setLocalIgnoredUrls] = useState<Set<string>>(new Set());

  /* Fetch projects for ignore list project picker */
  const projectsQuery = trpc.project.list.useQuery();
  const projects = projectsQuery.data ?? [];

  /* Fetch ignored URLs for selected project */
  const ignoredQuery = trpc.ignored.list.useQuery(
    { projectId: selectedProjectId!, scanType: "thin_content" },
    { enabled: !!selectedProjectId }
  );
  const ignoredUrls = useMemo(() => {
    const set = new Set<string>();
    if (ignoredQuery.data) {
      for (const item of ignoredQuery.data) set.add(item.url);
    }
    // Also include locally-ignored URLs (optimistic)
    Array.from(localIgnoredUrls).forEach(url => set.add(url));
    return set;
  }, [ignoredQuery.data, localIgnoredUrls]);

  /* Ignore mutations */
  const ignoreMut = trpc.ignored.add.useMutation({
    onSuccess: () => { ignoredQuery.refetch(); },
  });
  const unignoreMut = trpc.ignored.remove.useMutation({
    onSuccess: () => { ignoredQuery.refetch(); },
  });

  function handleIgnoreUrl(url: string) {
    if (!selectedProjectId) {
      toast.error("Select a project first to use the ignore list");
      return;
    }
    setLocalIgnoredUrls((prev) => { const next = new Set(Array.from(prev)); next.add(url); return next; });
    ignoreMut.mutate({ projectId: selectedProjectId, url, scanType: "thin_content" });
    toast.success("URL added to ignore list");
  }

  function handleUnignoreUrl(url: string) {
    if (!selectedProjectId || !ignoredQuery.data) return;
    const row = ignoredQuery.data.find((r) => r.url === url);
    if (!row) return;
    setLocalIgnoredUrls((prev) => { const next = new Set(prev); next.delete(url); return next; });
    unignoreMut.mutate({ id: row.id });
    toast.success("URL removed from ignore list");
  }

  /* ── Snapshot rehydration ────────────────────────────────────── */
  useEffect(() => {
    if (snapshot && snapshot.scanType === "thin_content") {
      try {
        const parsed = JSON.parse(snapshot.resultJson) as ThinContentSummary;
        setResults(parsed);
        setIsSnapshotView(true);
      } catch {
        toast.error("Failed to load snapshot data");
        clearSnapshot();
      }
    }
  }, [snapshot, clearSnapshot]);

  /* ── tRPC mutations ─────────────────────────────────────────────── */
  const scanMut = trpc.thinContent.scan.useMutation({
    onSuccess: (data: unknown) => { setScanError(null); setResults(data as ThinContentSummary); setFilterStatus("thin"); },
    onError: (e: { message: string }) => { setScanError(e.message); toast.error(`Scan failed: ${e.message}`); },
  });

  const scanSitemapMut = trpc.thinContent.scanSitemap.useMutation({
    onSuccess: (data: unknown) => { setScanError(null); setResults(data as ThinContentSummary); setFilterStatus("thin"); },
    onError: (e: { message: string }) => { setScanError(e.message); toast.error(`Scan failed: ${e.message}`); },
  });

  const activeMut = inputMode === "sitemap" ? scanSitemapMut : scanMut;
  const isScanning = activeMut.isPending;

  /* ── Threshold validation ─────────────────────────────────────── */
  const thresholdError = adequateThreshold <= thinThreshold
    ? "Adequate threshold must be greater than Thin threshold"
    : null;

  /* ── Actions ────────────────────────────────────────────────────── */
  function handleScan() {
    if (thresholdError) { toast.error(thresholdError); return; }

    setResults(null);
    setScanError(null);
    setExpandedRows(new Set());
    setFilterStatus("all"); // will be set to "thin" on success
    setSearchQuery("");

    if (inputMode === "sitemap") {
      if (!sitemapUrl.trim()) { toast.error("Enter a sitemap URL"); return; }
      scanSitemapMut.mutate({
        sitemapUrl: sitemapUrl.trim(),
        thinThreshold,
        adequateThreshold,
      });
    } else {
      const urls = urlListText
        .split(/[\n,]+/)
        .map((u) => u.trim())
        .filter((u) => u.startsWith("http"));
      if (urls.length === 0) { toast.error("Enter at least one valid URL"); return; }
      if (urls.length > 600) { toast.error("Maximum 600 URLs allowed"); return; }
      scanMut.mutate({ urls, thinThreshold, adequateThreshold });
    }
  }

  function handleLoadFromProject(sitemap: SelectedSitemap) {
    if (sitemap.type === "sitemap_url") {
      setInputMode("sitemap");
      setSitemapUrl(sitemap.content);
    } else {
      setInputMode("paste");
      setUrlListText(sitemap.content);
    }
    toast.success(`Loaded URLs from project "${sitemap.projectName}"`);
  }

  /* ── Sorting / filtering ────────────────────────────────────────── */
  const sortedPages = useMemo(() => {
    if (!results) return [];
    let pages = [...results.pages];

    // Ignore filter: hide ignored URLs unless showIgnored is true
    if (selectedProjectId && !showIgnored) {
      pages = pages.filter((p) => !ignoredUrls.has(p.url));
    }

    // Status filter
    if (filterStatus === "error") {
      pages = pages.filter((p) => !!p.error);
    } else if (filterStatus !== "all") {
      pages = pages.filter((p) => p.status === filterStatus);
    }

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      pages = pages.filter((p) => p.url.toLowerCase().includes(q) || p.title.toLowerCase().includes(q));
    }

    // Sort
    pages.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "url": cmp = a.url.localeCompare(b.url); break;
        case "wordCount": cmp = a.wordCount - b.wordCount; break;
        case "readingTime": cmp = a.readingTimeMinutes - b.readingTimeMinutes; break;
        case "contentRatio": cmp = a.contentRatio - b.contentRatio; break;
        case "headings": cmp = a.headingCount - b.headingCount; break;
        case "images": cmp = a.imageCount - b.imageCount; break;
        case "links": cmp = a.linkCount - b.linkCount; break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return pages;
  }, [results, filterStatus, searchQuery, sortField, sortDir, ignoredUrls, showIgnored, selectedProjectId]);

  function toggleSort(field: typeof sortField) {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  function toggleRow(url: string) {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      next.has(url) ? next.delete(url) : next.add(url);
      return next;
    });
  }

  const sortIcon = (field: typeof sortField) =>
    sortField === field ? (sortDir === "asc" ? "↑" : "↓") : "↕";

  /* ── Filtered stats for export ──────────────────────────────────── */
  const isFiltered = filterStatus !== "all" || searchQuery.trim() !== "";
  const filteredStats = useMemo(() => {
    const pages = sortedPages;
    const successful = pages.filter((p) => !p.error);
    const wordCounts = successful.map((p) => p.wordCount);
    const sorted = [...wordCounts].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const med = sorted.length === 0 ? 0 : sorted.length % 2 !== 0 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
    return {
      thinPages: pages.filter((p) => p.status === "thin").length,
      adequatePages: pages.filter((p) => p.status === "adequate").length,
      goodPages: pages.filter((p) => p.status === "good").length,
      failedPages: pages.filter((p) => !!p.error).length,
      averageWordCount: wordCounts.length > 0 ? Math.round(wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length) : 0,
      medianWordCount: med,
    };
  }, [sortedPages]);

  /* ── Export ─────────────────────────────────────────────────────── */
  function handleExportHTML() {
    if (!results) return;
    const pages = sortedPages;
    const s = isFiltered ? filteredStats : results;
    const filterNotice = isFiltered
      ? `<div style="background:rgba(255,184,77,0.15);border:1px solid #FFB84D;border-radius:8px;padding:.75rem 1rem;margin-bottom:1.5rem;color:#FFB84D;font-size:.85rem">Filtered view: showing ${pages.length} of ${results.totalPages} pages</div>`
      : "";
    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>Thin Content Report</title>
<style>
  body{font-family:system-ui,sans-serif;background:#0B1120;color:#E2E8F0;padding:2rem}
  h1{color:#00E5FF;margin-bottom:.5rem}
  .meta{color:#94A3B8;margin-bottom:2rem}
  .stats{display:flex;gap:1.5rem;margin-bottom:2rem;flex-wrap:wrap}
  .stat{background:#131C2E;border-radius:12px;padding:1.25rem 1.5rem;min-width:140px}
  .stat-value{font-size:1.75rem;font-weight:700}
  .stat-label{font-size:.75rem;text-transform:uppercase;color:#64748B;margin-top:.25rem}
  .thin{color:#FF6B6B} .adequate{color:#FFB84D} .good{color:#00E5A0}
  table{width:100%;border-collapse:collapse;margin-top:1rem}
  th{text-align:left;padding:.75rem 1rem;background:#131C2E;color:#94A3B8;font-size:.75rem;text-transform:uppercase}
  td{padding:.75rem 1rem;border-bottom:1px solid #1E293B}
  .badge{display:inline-block;padding:.2rem .6rem;border-radius:6px;font-size:.75rem;font-weight:600}
</style></head><body>
<h1>Thin Content Report</h1>
<p class="meta">Thresholds: Thin &lt; ${results.thinThreshold} words · Adequate &lt; ${results.adequateThreshold} words · ${pages.length} pages</p>
${filterNotice}
<div class="stats">
  <div class="stat"><div class="stat-value thin">${s.thinPages}</div><div class="stat-label">Thin</div></div>
  <div class="stat"><div class="stat-value adequate">${s.adequatePages}</div><div class="stat-label">Adequate</div></div>
  <div class="stat"><div class="stat-value good">${s.goodPages}</div><div class="stat-label">Good</div></div>
  <div class="stat"><div class="stat-value" style="color:#00E5FF">${s.averageWordCount}</div><div class="stat-label">Avg Words</div></div>
  <div class="stat"><div class="stat-value" style="color:#00E5FF">${s.medianWordCount}</div><div class="stat-label">Median Words</div></div>
</div>
<table><thead><tr><th>URL</th><th>Title</th><th>Words</th><th>Reading</th><th>Ratio</th><th>Status</th></tr></thead><tbody>
${pages.map(p => `<tr>
  <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><a href="${p.url}" style="color:#00E5FF" target="_blank">${p.url}</a></td>
  <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.title}</td>
  <td>${p.error ? '<span class="thin">ERR</span>' : p.wordCount.toLocaleString()}</td>
  <td>${p.readingTimeMinutes} min</td>
  <td>${p.contentRatio}%</td>
  <td><span class="badge ${p.status}" style="background:${STATUS_CONFIG[p.status].bg}">${STATUS_CONFIG[p.status].label}</span></td>
</tr>`).join("")}
</tbody></table></body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `thin-content-report-${new Date().toISOString().slice(0,10)}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
    setShowExportMenu(false);
  }

  function handleExportPDF() {
    if (!results) return;
    // Use jsPDF
    import("jspdf").then(({ default: jsPDF }) => {
      import("jspdf-autotable").then((autoTableModule) => {
        const doc = new jsPDF({ orientation: "landscape" });
        const autoTable = autoTableModule.default;

        doc.setFillColor(11, 17, 32);
        doc.rect(0, 0, 297, 210, "F");
        doc.setTextColor(0, 229, 255);
        doc.setFontSize(20);
        doc.text("Thin Content Report", 14, 20);
        doc.setFontSize(10);
        doc.setTextColor(148, 163, 184);
        const ps = isFiltered ? filteredStats : results;
        doc.text(`Thin < ${results.thinThreshold} words · Adequate < ${results.adequateThreshold} words · ${sortedPages.length} pages${isFiltered ? ` (filtered from ${results.totalPages})` : ""}`, 14, 28);
        doc.text(`Thin: ${ps.thinPages} · Adequate: ${ps.adequatePages} · Good: ${ps.goodPages} · Avg: ${ps.averageWordCount} words`, 14, 34);

        autoTable(doc, {
          startY: 42,
          head: [["URL", "Title", "Words", "Reading", "Ratio", "Headings", "Images", "Status"]],
          body: sortedPages.map((p) => [
            p.url.length > 50 ? p.url.substring(0, 50) + "..." : p.url,
            p.title.length > 30 ? p.title.substring(0, 30) + "..." : p.title,
            p.error ? "ERR" : p.wordCount.toLocaleString(),
            `${p.readingTimeMinutes} min`,
            `${p.contentRatio}%`,
            p.headingCount,
            p.imageCount,
            STATUS_CONFIG[p.status].label,
          ]),
          styles: { fillColor: [19, 28, 46], textColor: [226, 232, 240], fontSize: 8 },
          headStyles: { fillColor: [30, 41, 59], textColor: [148, 163, 184], fontSize: 8 },
          alternateRowStyles: { fillColor: [15, 23, 42] },
          didParseCell: (data: any) => {
            if (data.section === "body" && data.column.index === 7) {
              const val = data.cell.raw as string;
              if (val === "Thin") data.cell.styles.textColor = [255, 107, 107];
              else if (val === "Adequate") data.cell.styles.textColor = [255, 184, 77];
              else if (val === "Good") data.cell.styles.textColor = [0, 229, 160];
            }
          },
        });

        doc.save(`thin-content-report-${new Date().toISOString().slice(0, 10)}.pdf`);
        setShowExportMenu(false);
      });
    });
  }

  async function handleExportXLSX() {
    if (!results) return;
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();

    // Summary sheet
    const summary = wb.addWorksheet("Summary");
    summary.columns = [{ header: "Metric", key: "metric", width: 25 }, { header: "Value", key: "value", width: 20 }];
    const xs = isFiltered ? filteredStats : results;
    const rows = [
      { metric: "Total Pages", value: sortedPages.length },
      { metric: "Thin Pages", value: xs.thinPages },
      { metric: "Adequate Pages", value: xs.adequatePages },
      { metric: "Good Pages", value: xs.goodPages },
      { metric: "Failed Pages", value: xs.failedPages },
      { metric: "Average Word Count", value: xs.averageWordCount },
      { metric: "Median Word Count", value: xs.medianWordCount },
      { metric: "Thin Threshold", value: results.thinThreshold },
      { metric: "Adequate Threshold", value: results.adequateThreshold },
      ...(isFiltered ? [{ metric: "(Filtered from total)", value: results.totalPages }] : []),
    ];
    rows.forEach((r) => summary.addRow(r));

    // Pages sheet
    const pages = wb.addWorksheet("Pages");
    pages.columns = [
      { header: "URL", key: "url", width: 50 },
      { header: "Title", key: "title", width: 35 },
      { header: "Word Count", key: "wordCount", width: 14 },
      { header: "Reading Time", key: "readingTime", width: 14 },
      { header: "Content Ratio %", key: "contentRatio", width: 16 },
      { header: "Headings", key: "headings", width: 12 },
      { header: "Images", key: "images", width: 10 },
      { header: "Links", key: "links", width: 10 },
      { header: "Status", key: "status", width: 12 },
    ];
    sortedPages.forEach((p) => {
      const row = pages.addRow({
        url: p.url,
        title: p.title,
        wordCount: p.error ? "ERR" : p.wordCount,
        readingTime: `${p.readingTimeMinutes} min`,
        contentRatio: p.contentRatio,
        headings: p.headingCount,
        images: p.imageCount,
        links: p.linkCount,
        status: STATUS_CONFIG[p.status].label,
      });
      const statusCell = row.getCell("status");
      if (p.status === "thin") statusCell.font = { color: { argb: "FFFF6B6B" }, bold: true };
      else if (p.status === "adequate") statusCell.font = { color: { argb: "FFFFB84D" }, bold: true };
      else statusCell.font = { color: { argb: "FF00E5A0" }, bold: true };
    });

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `thin-content-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    URL.revokeObjectURL(a.href);
    setShowExportMenu(false);
  }

  /* ================================================================ */
  /*  Render                                                            */
  /* ================================================================ */
  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
          {/* Snapshot banner */}
          {isSnapshotView && <SnapshotBanner />}

          {/* ── Header ─────────────────────────────────────────── */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                <FileText className="w-6 h-6" style={{ color: "#00E5FF" }} />
                Thin Content Scanner
              </h1>
              <p className="text-sm mt-1" style={{ color: "#64748B" }}>
                Find pages with insufficient content depth
              </p>
            </div>
          </div>

          {/* ── Input Form ─────────────────────────────────────── */}
          {!results && (
            <div
              className="rounded-xl p-6 mb-6"
              style={{ background: "#131C2E", border: "1px solid #1E293B" }}
            >
              {/* Mode tabs */}
              <div className="flex gap-2 mb-4">
                <button
                  onClick={() => setInputMode("sitemap")}
                  className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  style={{
                    background: inputMode === "sitemap" ? "#00E5FF20" : "transparent",
                    color: inputMode === "sitemap" ? "#00E5FF" : "#94A3B8",
                    border: `1px solid ${inputMode === "sitemap" ? "#00E5FF40" : "#1E293B"}`,
                  }}
                >
                  Sitemap URL
                </button>
                <button
                  onClick={() => setInputMode("paste")}
                  className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  style={{
                    background: inputMode === "paste" ? "#00E5FF20" : "transparent",
                    color: inputMode === "paste" ? "#00E5FF" : "#94A3B8",
                    border: `1px solid ${inputMode === "paste" ? "#00E5FF40" : "#1E293B"}`,
                  }}
                >
                  Paste URLs
                </button>
                <LoadFromProject onSelect={handleLoadFromProject} />
              </div>

              {inputMode === "sitemap" ? (
                <input
                  type="text"
                  placeholder="https://example.com/sitemap.xml"
                  value={sitemapUrl}
                  onChange={(e) => setSitemapUrl(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg text-sm"
                  style={{ background: "#0B1120", border: "1px solid #1E293B", color: "#E2E8F0" }}
                />
              ) : (
                <textarea
                  placeholder="Paste URLs, one per line..."
                  value={urlListText}
                  onChange={(e) => setUrlListText(e.target.value)}
                  rows={6}
                  className="w-full px-4 py-3 rounded-lg text-sm resize-y"
                  style={{ background: "#0B1120", border: "1px solid #1E293B", color: "#E2E8F0" }}
                />
              )}

              {/* Threshold settings */}
              <div className="mt-4">
                <button
                  onClick={() => setShowSettings(!showSettings)}
                  className="flex items-center gap-2 text-sm transition-colors"
                  style={{ color: "#94A3B8" }}
                >
                  <Settings2 className="w-4 h-4" />
                  Threshold Settings
                  {showSettings ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showSettings && (
                  <div className="mt-3 flex gap-6 flex-wrap">
                    <div>
                      <label className="text-xs uppercase mb-1 block" style={{ color: "#64748B" }}>
                        Thin threshold (words)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={thinThresholdStr}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^0-9]/g, "");
                          setThinThresholdStr(v);
                          const n = parseInt(v);
                          if (!isNaN(n) && n >= 1) setThinThreshold(n);
                        }}
                        onBlur={() => {
                          const n = parseInt(thinThresholdStr);
                          const safe = isNaN(n) || n < 1 ? 300 : Math.min(n, 10000);
                          setThinThreshold(safe);
                          setThinThresholdStr(String(safe));
                        }}
                        className="w-32 px-3 py-2 rounded-lg text-sm"
                        style={{ background: "#0B1120", border: "1px solid #1E293B", color: "#E2E8F0" }}
                      />
                      <p className="text-xs mt-1" style={{ color: "#64748B" }}>
                        Pages below this are "Thin"
                      </p>
                    </div>
                    <div>
                      <label className="text-xs uppercase mb-1 block" style={{ color: "#64748B" }}>
                        Adequate threshold (words)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={adequateThresholdStr}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^0-9]/g, "");
                          setAdequateThresholdStr(v);
                          const n = parseInt(v);
                          if (!isNaN(n) && n >= 1) setAdequateThreshold(n);
                        }}
                        onBlur={() => {
                          const n = parseInt(adequateThresholdStr);
                          const safe = isNaN(n) || n < 1 ? 600 : Math.min(n, 10000);
                          setAdequateThreshold(safe);
                          setAdequateThresholdStr(String(safe));
                        }}
                        className="w-32 px-3 py-2 rounded-lg text-sm"
                        style={{ background: "#0B1120", border: "1px solid #1E293B", color: "#E2E8F0" }}
                      />
                      <p className="text-xs mt-1" style={{ color: "#64748B" }}>
                        Pages below this are "Adequate"
                      </p>
                    </div>
                  </div>
                )}

                {thresholdError && (
                  <p className="mt-2 text-xs font-medium" style={{ color: "#FF6B6B" }}>
                    {thresholdError}
                  </p>
                )}
              </div>

              {/* Scan button */}
              <button
                onClick={handleScan}
                disabled={isScanning}
                className="mt-4 px-6 py-3 rounded-lg font-semibold text-sm flex items-center gap-2 transition-all"
                style={{
                  background: isScanning ? "#1E293B" : "linear-gradient(135deg, #00E5FF, #00B8D4)",
                  color: isScanning ? "#64748B" : "#0B1120",
                  cursor: isScanning ? "not-allowed" : "pointer",
                }}
              >
                {isScanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                {isScanning ? "Scanning..." : "Scan for Thin Content"}
              </button>
            </div>
          )}

          {/* ── Scan error state ────────────────────────────────── */}
          {scanError && !results && !isScanning && (
            <div
              className="rounded-xl p-6 mb-6"
              style={{ background: "rgba(255,107,107,0.08)", border: "1px solid rgba(255,107,107,0.3)" }}
            >
              <div className="flex items-center gap-3 mb-2">
                <XCircle className="w-5 h-5" style={{ color: "#FF6B6B" }} />
                <h3 className="text-lg font-semibold" style={{ color: "#FF6B6B" }}>Scan Failed</h3>
              </div>
              <p className="text-sm mb-4" style={{ color: "#94A3B8" }}>{scanError}</p>
              <button
                onClick={() => { setScanError(null); }}
                className="px-4 py-2 rounded-lg text-sm font-medium"
                style={{ background: "#1E293B", color: "#E2E8F0", border: "1px solid #334155" }}
              >
                Try Again
              </button>
            </div>
          )}

          {/* ── Scanning progress ──────────────────────────────── */}
          {isScanning && !results && (
            <div
              className="rounded-xl p-8 text-center"
              style={{ background: "#131C2E", border: "1px solid #1E293B" }}
            >
              <Loader2 className="w-10 h-10 animate-spin mx-auto mb-4" style={{ color: "#00E5FF" }} />
              <p className="text-lg font-semibold text-white">Scanning pages for content depth...</p>
              <p className="text-sm mt-2" style={{ color: "#64748B" }}>
                Analyzing word count, reading time, and content structure
              </p>
            </div>
          )}

          {/* ── Results ────────────────────────────────────────── */}
          {results && (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-5 gap-4 mb-6">
                {/* Thin */}
                <button
                  onClick={() => setFilterStatus(filterStatus === "thin" ? "all" : "thin")}
                  className="rounded-xl p-5 text-center transition-all"
                  style={{
                    background: filterStatus === "thin" ? "rgba(255,107,107,0.15)" : "#131C2E",
                    border: `1px solid ${filterStatus === "thin" ? "#FF6B6B" : "#1E293B"}`,
                    cursor: "pointer",
                  }}
                >
                  <div className="text-3xl font-bold" style={{ color: "#FF6B6B" }}>{results.thinPages}</div>
                  <div className="text-xs uppercase mt-1" style={{ color: filterStatus === "thin" ? "#FF6B6B" : "#64748B" }}>
                    {filterStatus === "thin" ? "Filtered ✓" : "Thin"}
                  </div>
                </button>

                {/* Adequate */}
                <button
                  onClick={() => setFilterStatus(filterStatus === "adequate" ? "all" : "adequate")}
                  className="rounded-xl p-5 text-center transition-all"
                  style={{
                    background: filterStatus === "adequate" ? "rgba(255,184,77,0.15)" : "#131C2E",
                    border: `1px solid ${filterStatus === "adequate" ? "#FFB84D" : "#1E293B"}`,
                    cursor: "pointer",
                  }}
                >
                  <div className="text-3xl font-bold" style={{ color: "#FFB84D" }}>{results.adequatePages}</div>
                  <div className="text-xs uppercase mt-1" style={{ color: filterStatus === "adequate" ? "#FFB84D" : "#64748B" }}>
                    {filterStatus === "adequate" ? "Filtered ✓" : "Adequate"}
                  </div>
                </button>

                {/* Good */}
                <button
                  onClick={() => setFilterStatus(filterStatus === "good" ? "all" : "good")}
                  className="rounded-xl p-5 text-center transition-all"
                  style={{
                    background: filterStatus === "good" ? "rgba(0,229,160,0.15)" : "#131C2E",
                    border: `1px solid ${filterStatus === "good" ? "#00E5A0" : "#1E293B"}`,
                    cursor: "pointer",
                  }}
                >
                  <div className="text-3xl font-bold" style={{ color: "#00E5A0" }}>{results.goodPages}</div>
                  <div className="text-xs uppercase mt-1" style={{ color: filterStatus === "good" ? "#00E5A0" : "#64748B" }}>
                    {filterStatus === "good" ? "Filtered ✓" : "Good"}
                  </div>
                </button>

                {/* Avg Word Count */}
                <div
                  className="rounded-xl p-5 text-center"
                  style={{ background: "#131C2E", border: "1px solid #1E293B" }}
                >
                  <div className="text-3xl font-bold" style={{ color: "#00E5FF" }}>
                    {results.averageWordCount.toLocaleString()}
                  </div>
                  <div className="text-xs uppercase mt-1" style={{ color: "#64748B" }}>Avg Words</div>
                </div>

                {/* Median Word Count */}
                <div
                  className="rounded-xl p-5 text-center"
                  style={{ background: "#131C2E", border: "1px solid #1E293B" }}
                >
                  <div className="text-3xl font-bold" style={{ color: "#00E5FF" }}>
                    {results.medianWordCount.toLocaleString()}
                  </div>
                  <div className="text-xs uppercase mt-1" style={{ color: "#64748B" }}>Median Words</div>
                </div>
              </div>

              {/* Ignore list project picker + toggle */}
              <div
                className="rounded-xl px-5 py-3 mb-4 flex items-center gap-4 flex-wrap"
                style={{ background: "#131C2E", border: "1px solid #1E293B" }}
              >
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" style={{ color: "#A78BFA" }} />
                  <span className="text-xs font-medium" style={{ color: "#94A3B8" }}>Ignore List Project:</span>
                  <select
                    value={selectedProjectId ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedProjectId(val ? Number(val) : null);
                      setLocalIgnoredUrls(new Set());
                    }}
                    className="px-3 py-1.5 rounded-lg text-sm"
                    style={{ background: "#0B1120", border: "1px solid #1E293B", color: "#E2E8F0" }}
                  >
                    <option value="">Select project...</option>
                    {projects.map((p: any) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                {selectedProjectId && (
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setShowIgnored(!showIgnored)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                      style={{
                        background: showIgnored ? "rgba(167,139,250,0.15)" : "#1E293B",
                        color: showIgnored ? "#A78BFA" : "#94A3B8",
                        border: `1px solid ${showIgnored ? "rgba(167,139,250,0.4)" : "#334155"}`,
                      }}
                    >
                      {showIgnored ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {showIgnored ? "Showing Ignored" : "Hiding Ignored"}
                    </button>
                    <span className="text-xs" style={{ color: "#64748B" }}>
                      {ignoredUrls.size} URL{ignoredUrls.size !== 1 ? "s" : ""} ignored
                    </span>
                  </div>
                )}
              </div>

              {/* Table header with search + export */}
              <div
                className="rounded-t-xl px-5 py-4 flex items-center justify-between"
                style={{ background: "#131C2E", borderBottom: "1px solid #1E293B" }}
              >
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold text-white">
                    Page Results
                  </h2>
                  <span
                    className="text-xs px-2 py-1 rounded-full"
                    style={{ background: "#1E293B", color: "#94A3B8" }}
                  >
                    {sortedPages.length} / {results.totalPages} pages
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  {/* Search */}
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "#64748B" }} />
                    <input
                      type="text"
                      placeholder="Filter by URL or title..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9 pr-4 py-2 rounded-lg text-sm w-64"
                      style={{ background: "#0B1120", border: "1px solid #1E293B", color: "#E2E8F0" }}
                    />
                  </div>

                  {/* Error filter */}
                  {results.failedPages > 0 && (
                    <button
                      onClick={() => setFilterStatus(filterStatus === "error" ? "all" : "error")}
                      className="px-3 py-2 rounded-lg text-xs font-medium transition-colors"
                      style={{
                        background: filterStatus === "error" ? "rgba(255,107,107,0.2)" : "#1E293B",
                        color: filterStatus === "error" ? "#FF6B6B" : "#94A3B8",
                        border: `1px solid ${filterStatus === "error" ? "#FF6B6B" : "#1E293B"}`,
                      }}
                    >
                      ERR Pages ({results.failedPages})
                    </button>
                  )}

                  {/* Save Snapshot */}
                  {results && (
                    <button
                      onClick={() => setShowSaveToProject(true)}
                      className="px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2"
                      style={{ background: "rgba(139,92,246,0.1)", color: "#A78BFA", border: "1px solid rgba(139,92,246,0.25)" }}
                    >
                      Save Snapshot
                    </button>
                  )}

                  {/* Export dropdown */}
                  <div className="relative">
                    <button
                      onClick={() => setShowExportMenu(!showExportMenu)}
                      className="px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2"
                      style={{ background: "#00E5FF20", color: "#00E5FF", border: "1px solid #00E5FF40" }}
                    >
                      <Download className="w-4 h-4" />
                      Export
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    {showExportMenu && (
                      <div
                        className="absolute right-0 top-full mt-1 rounded-lg py-1 z-50 min-w-[180px]"
                        style={{ background: "#1E293B", border: "1px solid #334155" }}
                      >
                        <button
                          onClick={handleExportHTML}
                          className="w-full px-4 py-2 text-left text-sm flex items-center gap-2 hover:bg-white/5"
                          style={{ color: "#E2E8F0" }}
                        >
                          <File className="w-4 h-4" style={{ color: "#00E5FF" }} />
                          HTML Report
                        </button>
                        <button
                          onClick={handleExportPDF}
                          className="w-full px-4 py-2 text-left text-sm flex items-center gap-2 hover:bg-white/5"
                          style={{ color: "#E2E8F0" }}
                        >
                          <FileText className="w-4 h-4" style={{ color: "#FF6B6B" }} />
                          PDF Report
                        </button>
                        <button
                          onClick={handleExportXLSX}
                          className="w-full px-4 py-2 text-left text-sm flex items-center gap-2 hover:bg-white/5"
                          style={{ color: "#E2E8F0" }}
                        >
                          <FileSpreadsheet className="w-4 h-4" style={{ color: "#00E5A0" }} />
                          Excel (.xlsx)
                        </button>
                      </div>
                    )}
                  </div>

                  {/* New Scan */}
                  <button
                    onClick={() => setResults(null)}
                    className="px-4 py-2 rounded-lg text-sm font-medium"
                    style={{ color: "#94A3B8", border: "1px solid #1E293B" }}
                  >
                    New Scan
                  </button>
                </div>
              </div>

              {/* Results table */}
              <div
                className="rounded-b-xl overflow-x-auto"
                style={{ background: "#131C2E", border: "1px solid #1E293B", borderTop: "none" }}
              >
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: "1px solid #1E293B" }}>
                      <th className="text-left px-4 py-3 font-medium" style={{ color: "#64748B" }}>
                        <button onClick={() => toggleSort("url")} className="flex items-center gap-1 hover:text-white transition-colors">
                          URL <span className="text-xs">{sortIcon("url")}</span>
                        </button>
                      </th>
                      <th className="text-right px-4 py-3 font-medium" style={{ color: "#64748B" }}>
                        <button onClick={() => toggleSort("wordCount")} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                          <Type className="w-3.5 h-3.5" /> Words <span className="text-xs">{sortIcon("wordCount")}</span>
                        </button>
                      </th>
                      <th className="text-right px-4 py-3 font-medium" style={{ color: "#64748B" }}>
                        <button onClick={() => toggleSort("readingTime")} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                          <Clock className="w-3.5 h-3.5" /> Reading <span className="text-xs">{sortIcon("readingTime")}</span>
                        </button>
                      </th>
                      <th className="text-right px-4 py-3 font-medium" style={{ color: "#64748B" }}>
                        <button onClick={() => toggleSort("contentRatio")} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                          <BarChart3 className="w-3.5 h-3.5" /> Ratio <span className="text-xs">{sortIcon("contentRatio")}</span>
                        </button>
                      </th>
                      <th className="text-right px-4 py-3 font-medium" style={{ color: "#64748B" }}>
                        <button onClick={() => toggleSort("headings")} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                          <Heading className="w-3.5 h-3.5" /> H-tags <span className="text-xs">{sortIcon("headings")}</span>
                        </button>
                      </th>
                      <th className="text-right px-4 py-3 font-medium" style={{ color: "#64748B" }}>
                        <button onClick={() => toggleSort("images")} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                          <Image className="w-3.5 h-3.5" /> Imgs <span className="text-xs">{sortIcon("images")}</span>
                        </button>
                      </th>
                      <th className="text-right px-4 py-3 font-medium" style={{ color: "#64748B" }}>
                        <button onClick={() => toggleSort("links")} className="flex items-center gap-1 ml-auto hover:text-white transition-colors">
                          <Link2 className="w-3.5 h-3.5" /> Links <span className="text-xs">{sortIcon("links")}</span>
                        </button>
                      </th>
                      <th className="text-center px-4 py-3 font-medium" style={{ color: "#64748B", minWidth: selectedProjectId ? "100px" : undefined }}>
                        {selectedProjectId ? "Status / Ignore" : "Status"}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedPages.length === 0 && (
                      <tr>
                        <td colSpan={8} className="text-center py-12" style={{ color: "#64748B" }}>
                          No pages match the current filters
                        </td>
                      </tr>
                    )}
                    {sortedPages.map((page) => {
                      const isExpanded = expandedRows.has(page.url);
                      const cfg = STATUS_CONFIG[page.status];
                      const Icon = cfg.icon;

                      return (
                        <React.Fragment key={page.url}>
                          <tr
                            onClick={() => toggleRow(page.url)}
                            className="cursor-pointer hover:bg-white/[0.02] transition-colors"
                            style={{ borderBottom: "1px solid #1E293B" }}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 flex-shrink-0" style={{ color: "#64748B" }} />
                                ) : (
                                  <ChevronDown className="w-4 h-4 flex-shrink-0" style={{ color: "#64748B" }} />
                                )}
                                <span
                                  className="truncate max-w-[350px]"
                                  style={{ color: page.error ? "#FF6B6B" : "#E2E8F0" }}
                                  title={page.url}
                                >
                                  {page.url.replace(/^https?:\/\//, "")}
                                </span>
                              </div>
                            </td>
                            <td className="text-right px-4 py-3 font-mono" style={{ color: page.error ? "#FF6B6B" : cfg.color }}>
                              {page.error ? "ERR" : page.wordCount.toLocaleString()}
                            </td>
                            <td className="text-right px-4 py-3" style={{ color: "#94A3B8" }}>
                              {page.readingTimeMinutes} min
                            </td>
                            <td className="text-right px-4 py-3" style={{ color: "#94A3B8" }}>
                              {page.contentRatio}%
                            </td>
                            <td className="text-right px-4 py-3" style={{ color: "#94A3B8" }}>
                              {page.headingCount}
                            </td>
                            <td className="text-right px-4 py-3" style={{ color: "#94A3B8" }}>
                              {page.imageCount}
                            </td>
                            <td className="text-right px-4 py-3" style={{ color: "#94A3B8" }}>
                              {page.linkCount}
                            </td>
                            <td className="text-center px-4 py-3">
                              <div className="flex items-center justify-center gap-2">
                                <span
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold"
                                  style={{ background: cfg.bg, color: cfg.color }}
                                >
                                  <Icon className="w-3 h-3" />
                                  {cfg.label}
                                </span>
                                {selectedProjectId && (
                                  ignoredUrls.has(page.url) ? (
                                    <button
                                      onClick={(e) => { e.stopPropagation(); handleUnignoreUrl(page.url); }}
                                      className="p-1.5 rounded-lg transition-colors hover:bg-white/10"
                                      title="Remove from ignore list"
                                      style={{ color: "#A78BFA", background: "rgba(167,139,250,0.1)" }}
                                    >
                                      <Eye className="w-4 h-4" />
                                    </button>
                                  ) : (
                                    <button
                                      onClick={(e) => { e.stopPropagation(); handleIgnoreUrl(page.url); }}
                                      className="p-1.5 rounded-lg transition-colors hover:bg-white/10"
                                      title="Add to ignore list"
                                      style={{ color: "#64748B" }}
                                    >
                                      <EyeOff className="w-4 h-4" />
                                    </button>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>

                          {/* Expanded detail */}
                          {isExpanded && (
                            <tr style={{ borderBottom: "1px solid #1E293B" }}>
                              <td colSpan={8} className="px-6 py-4" style={{ background: "#0F172A" }}>
                                <div className="grid grid-cols-2 gap-6">
                                  {/* Left: Page info */}
                                  <div>
                                    <h4 className="text-xs uppercase font-medium mb-2" style={{ color: "#64748B" }}>
                                      Page Details
                                    </h4>
                                    <div className="space-y-2 text-sm">
                                      <div>
                                        <span style={{ color: "#64748B" }}>Title: </span>
                                        <span style={{ color: "#E2E8F0" }}>{page.title}</span>
                                      </div>
                                      <div>
                                        <span style={{ color: "#64748B" }}>Full URL: </span>
                                        <a
                                          href={page.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          style={{ color: "#00E5FF" }}
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          {page.url}
                                        </a>
                                      </div>
                                      {page.error && (
                                        <div>
                                          <span style={{ color: "#64748B" }}>Error: </span>
                                          <span style={{ color: "#FF6B6B" }}>{page.error}</span>
                                        </div>
                                      )}
                                      <div>
                                        <span style={{ color: "#64748B" }}>Scanned: </span>
                                        <span style={{ color: "#94A3B8" }}>
                                          {new Date(page.fetchedAt).toLocaleString()}
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Right: Content metrics */}
                                  <div>
                                    <h4 className="text-xs uppercase font-medium mb-2" style={{ color: "#64748B" }}>
                                      Content Metrics
                                    </h4>
                                    <div className="grid grid-cols-3 gap-3">
                                      {[
                                        { label: "Words", value: page.wordCount.toLocaleString(), icon: Type },
                                        { label: "Reading", value: `${page.readingTimeMinutes} min`, icon: Clock },
                                        { label: "Ratio", value: `${page.contentRatio}%`, icon: BarChart3 },
                                        { label: "Headings", value: page.headingCount, icon: Heading },
                                        { label: "Images", value: page.imageCount, icon: Image },
                                        { label: "Links", value: page.linkCount, icon: Link2 },
                                      ].map((m) => (
                                        <div
                                          key={m.label}
                                          className="rounded-lg p-3 text-center"
                                          style={{ background: "#131C2E", border: "1px solid #1E293B" }}
                                        >
                                          <m.icon className="w-4 h-4 mx-auto mb-1" style={{ color: "#00E5FF" }} />
                                          <div className="text-lg font-bold text-white">{m.value}</div>
                                          <div className="text-xs" style={{ color: "#64748B" }}>{m.label}</div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </div>

                                {/* Snippet */}
                                {page.snippet && (
                                  <div className="mt-4">
                                    <h4 className="text-xs uppercase font-medium mb-2" style={{ color: "#64748B" }}>
                                      Content Preview
                                    </h4>
                                    <p
                                      className="text-sm rounded-lg p-3"
                                      style={{ background: "#131C2E", border: "1px solid #1E293B", color: "#94A3B8" }}
                                    >
                                      {page.snippet}
                                    </p>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Save Snapshot to Project dialog */}
      {results && showSaveToProject && (
        <SaveToProjectDialog
          open={showSaveToProject}
          onClose={() => setShowSaveToProject(false)}
          scanType="thin_content"
          defaultLabel={`Thin content scan — ${results.totalPages} pages — ${new Date().toLocaleDateString()}`}
          summary={{
            totalPages: results.totalPages,
            thinPages: results.thinPages,
            adequatePages: results.adequatePages,
            goodPages: results.goodPages,
            averageWordCount: results.averageWordCount,
          }}
          resultJson={JSON.stringify(results)}
        />
      )}
    </div>
  );
}
