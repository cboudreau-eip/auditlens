/**
 * AuditLens — Bulk Audit Page
 * Input: Sitemap URL or pasted URL list
 * Output: Summary dashboard with per-page scores, sortable table, and export
 */
import React, { useState, useMemo, useEffect, useRef } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { trpc } from "@/lib/trpc";
import {
  Globe,
  FileText,
  Search,
  Download,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  ListFilter,
  ExternalLink,
  X,
  SlidersHorizontal,
  FileCode,
  FileSpreadsheet,
  CalendarDays,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import LoadFromProject, { type SelectedSitemap } from "@/components/LoadFromProject";
import SaveToProjectDialog from "@/components/SaveToProjectDialog";
import { useAuth } from "@/_core/hooks/useAuth";
import { useSnapshot } from "@/contexts/SnapshotContext";
import SnapshotBanner from "@/components/SnapshotBanner";
import { toast } from "sonner";

type InputMode = "sitemap" | "urllist";
type SortField = "url" | "overallScore" | "passed" | "warnings" | "failed";
type SortDir = "asc" | "desc";
type FilterGrade = "all" | "A+" | "A" | "B" | "C" | "D" | "F";
type AuditType = "full" | "metadata" | "content" | "links" | "images" | "technical";

const AUDIT_TYPE_OPTIONS: { value: AuditType; label: string; description: string }[] = [
  { value: "full", label: "Full Audit", description: "All 24 SEO checks" },
  { value: "metadata", label: "Metadata Only", description: "Title, description, canonical, robots" },
  { value: "content", label: "Content Only", description: "Word count, headings, keywords, readability" },
  { value: "links", label: "Links Only", description: "Internal links & broken links" },
  { value: "images", label: "Images Only", description: "Alt text & image file sizes" },
  { value: "technical", label: "Technical Only", description: "HTTPS, mobile, schema, performance" },
];

/**
 * Issue filter presets — each maps to one or more check names from seoAnalyzer.
 * "fail" means only show pages where that check has status=fail.
 * "any" means show pages where check is warning or fail.
 */
const ISSUE_FILTERS: { label: string; checkNames: string[]; severity: "fail" | "any" }[] = [
  { label: "Missing Title",       checkNames: ["Title Tag"],                severity: "fail" },
  { label: "Bad Title",           checkNames: ["Title Tag"],                severity: "any" },
  { label: "Missing Description", checkNames: ["Meta Description"],         severity: "fail" },
  { label: "No Schema",           checkNames: ["Schema / JSON-LD"],         severity: "fail" },
  { label: "Missing H1",          checkNames: ["H1 Tag"],                   severity: "fail" },
  { label: "No Canonical",        checkNames: ["Canonical Tag"],            severity: "fail" },
  { label: "Missing Alt Text",    checkNames: ["Image Alt Text", "Image Alt Quality"], severity: "any" },
  { label: "No Open Graph",       checkNames: ["Open Graph Tags"],          severity: "fail" },
  { label: "Heading Issues",      checkNames: ["Heading Hierarchy"],        severity: "any" },
  { label: "Low Word Count",      checkNames: ["Word Count"],               severity: "any" },
  { label: "Broken Links",        checkNames: ["Broken Links"],             severity: "any" },
  { label: "No Twitter Card",     checkNames: ["Twitter Card Tags"],        severity: "fail" },
  { label: "URL Issues",          checkNames: ["URL Structure"],            severity: "any" },
  { label: "No HTTPS",            checkNames: ["HTTPS"],                    severity: "fail" },
  { label: "Slow Page",           checkNames: ["Page Speed Estimate"],      severity: "any" },
];

interface BulkPageResult {
  url: string;
  overallScore: number;
  grade: string;
  passed: number;
  warnings: number;
  failed: number;
  totalChecks: number;
  fetchedAt: string;
  /** ISO date string from article:modified_time / last-modified meta tags, if present */
  contentDate?: string;
  issues: { name: string; status: "warning" | "fail"; score: number; message: string }[];
  error?: string;
}

interface BulkAuditSummary {
  totalPages: number;
  completedPages: number;
  failedPages: number;
  averageScore: number;
  gradeDistribution: Record<string, number>;
  topIssues: { issue: string; count: number; category: string }[];
  pages: BulkPageResult[];
  startedAt: string;
  completedAt: string;
}

function getGradeColor(grade: string): string {
  if (grade === "A+" || grade === "A") return "#00F0FF";
  if (grade === "B") return "#34D399";
  if (grade === "C") return "#FBBF24";
  if (grade === "D") return "#F97316";
  return "#EF4444";
}

function getScoreRingColor(score: number): string {
  if (score >= 90) return "#00F0FF";
  if (score >= 80) return "#34D399";
  if (score >= 60) return "#FBBF24";
  if (score >= 40) return "#F97316";
  return "#EF4444";
}

export default function BulkAudit() {
  const [inputMode, setInputMode] = useState<InputMode>("sitemap");
  const [sitemapUrl, setSitemapUrl] = useState("");
  const [urlListText, setUrlListText] = useState("");
  const [parsedUrls, setParsedUrls] = useState<string[]>([]);
  const [showUrlPreview, setShowUrlPreview] = useState(false);
  const [results, setResults] = useState<BulkAuditSummary | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [phase, setPhase] = useState<"input" | "preview" | "running" | "results">("input");

  // Sorting & filtering
  const [sortField, setSortField] = useState<SortField>("overallScore");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [filterGrade, setFilterGrade] = useState<FilterGrade>("all");
  const [activeIssueFilters, setActiveIssueFilters] = useState<string[]>([]);
  const [urlSearch, setUrlSearch] = useState("");
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [showIssueFilters, setShowIssueFilters] = useState(false);
  // Date range filter: ISO date strings (YYYY-MM-DD) or empty
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [noDateFilter, setNoDateFilter] = useState(false);
  // Failed-only filter
  const [onlyFailed, setOnlyFailed] = useState(false);
  // Min failed-count filter (0 = inactive)
  const [minFailed, setMinFailed] = useState<number>(0);
  // ERR-only filter — show only pages that failed to fetch
  const [onlyErr, setOnlyErr] = useState(false);
  // Audit type selection
  const [auditType, setAuditType] = useState<AuditType>("full");

  // Save snapshot dialog
  const [showSaveToProject, setShowSaveToProject] = useState(false);
  const { user } = useAuth();
  const { snapshot, clearSnapshot } = useSnapshot();
  const [isSnapshotView, setIsSnapshotView] = useState(false);

  /* ── Snapshot rehydration ────────────────────────────────────── */
  useEffect(() => {
    if (snapshot && snapshot.scanType === "bulk_audit") {
      try {
        const parsed = JSON.parse(snapshot.resultJson) as BulkAuditSummary;
        setResults(parsed);
        setPhase("results");
        setIsSnapshotView(true);
      } catch {
        toast.error("Failed to load snapshot data");
        clearSnapshot();
      }
    }
  }, [snapshot, clearSnapshot]);

  // Job-based progress tracking
  const [jobId, setJobId] = useState<string | null>(null);
  const [completedCount, setCompletedCount] = useState(0);
  const [latestPageUrl, setLatestPageUrl] = useState<string | null>(null);
  const [latestPageScore, setLatestPageScore] = useState<number | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const parseSitemapMutation = trpc.seo.parseSitemap.useMutation();
  const parseUrlListMutation = trpc.seo.parseUrlList.useMutation();
  const startJobMutation = trpc.seo.startBulkAuditJob.useMutation();
  const utils = trpc.useUtils();

  const handleParse = async () => {
    try {
      let urls: string[] = [];
      if (inputMode === "sitemap") {
        const result = await parseSitemapMutation.mutateAsync({ sitemapUrl });
        urls = result.urls;
      } else {
        const result = await parseUrlListMutation.mutateAsync({ text: urlListText });
        urls = result.urls;
      }
      setParsedUrls(urls);
      setPhase("preview");
    } catch (err: any) {
      alert("Error parsing: " + (err.message || "Unknown error"));
    }
  };

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  const handleRunAudit = async () => {
    setPhase("running");
    setIsRunning(true);
    setCompletedCount(0);
    setLatestPageUrl(null);
    setLatestPageScore(null);

    try {
      // Start the job (returns immediately with jobId)
      const { jobId: newJobId } = await startJobMutation.mutateAsync({
        urls: parsedUrls,
        concurrency: 3,
        auditType,
      });
      setJobId(newJobId);

      // Poll for progress every 1.5 seconds
      const poll = setInterval(async () => {
        try {
          const progress = await utils.seo.bulkAuditProgress.fetch({ jobId: newJobId });
          if (!progress.found) return;

          setCompletedCount(progress.completedPages);
          if (progress.latestPageUrl) setLatestPageUrl(progress.latestPageUrl);
          if (progress.latestPageScore !== undefined && progress.latestPageScore !== null) {
            setLatestPageScore(progress.latestPageScore);
          }

          if (progress.status === "completed" && progress.result) {
            clearInterval(poll);
            pollIntervalRef.current = null;
            setResults(progress.result);
            setPhase("results");
            setIsRunning(false);
          } else if (progress.status === "failed") {
            clearInterval(poll);
            pollIntervalRef.current = null;
            alert("Audit failed: " + (progress.error || "Unknown error"));
            setPhase("preview");
            setIsRunning(false);
          }
        } catch {
          // Polling error — keep trying
        }
      }, 1500);
      pollIntervalRef.current = poll;
    } catch (err: any) {
      alert("Failed to start audit: " + (err.message || "Unknown error"));
      setPhase("preview");
      setIsRunning(false);
    }
  };

  const handleReset = () => {
    setPhase("input");
    setParsedUrls([]);
    setResults(null);
    setSitemapUrl("");
    setUrlListText("");
    setExpandedRow(null);
    setActiveIssueFilters([]);
    setUrlSearch("");
    setFilterGrade("all");
  };

  const toggleIssueFilter = (label: string) => {
    setActiveIssueFilters((prev) =>
      prev.includes(label) ? prev.filter((f) => f !== label) : [...prev, label]
    );
  };

  const clearAllFilters = () => {
    setActiveIssueFilters([]);
    setFilterGrade("all");
    setUrlSearch("");
    setDateFrom("");
    setDateTo("");
    setNoDateFilter(false);
    setOnlyFailed(false);
    setMinFailed(0);
    setOnlyErr(false);
  };

  const hasActiveDateFilter = dateFrom !== "" || dateTo !== "" || noDateFilter;
  const hasActiveFilters = activeIssueFilters.length > 0 || filterGrade !== "all" || urlSearch.trim() !== "" || hasActiveDateFilter || onlyFailed || minFailed > 0 || onlyErr;

  // Sorted & filtered pages
  const sortedPages = useMemo(() => {
    if (!results) return [];
    let pages = [...results.pages];

    // Grade filter
    if (filterGrade !== "all") {
      pages = pages.filter((p) => p.grade === filterGrade);
    }

    // URL search filter
    if (urlSearch.trim()) {
      const q = urlSearch.trim().toLowerCase();
      pages = pages.filter((p) => p.url.toLowerCase().includes(q));
    }

    // Issue type filters — page must match ALL active filters (AND logic)
    if (activeIssueFilters.length > 0) {
      pages = pages.filter((page) =>
        activeIssueFilters.every((filterLabel) => {
          const preset = ISSUE_FILTERS.find((f) => f.label === filterLabel);
          if (!preset) return true;
          return page.issues.some(
            (issue) =>
              preset.checkNames.includes(issue.name) &&
              (preset.severity === "any" || issue.status === "fail")
          );
        })
      );
    }

    // Failed-only filter
    if (onlyFailed) {
      pages = pages.filter((p) => p.failed > 0);
    }
    // Min failed-count filter
    if (minFailed > 0) {
      pages = pages.filter((p) => p.failed >= minFailed);
    }
    // ERR-only filter
    if (onlyErr) {
      pages = pages.filter((p) => !!p.error);
    }

    // Date range filter
    if (noDateFilter) {
      // Show only pages with no content date
      pages = pages.filter((p) => !p.contentDate);
    } else {
      if (dateFrom) {
        const from = new Date(dateFrom).getTime();
        pages = pages.filter((p) => p.contentDate && new Date(p.contentDate).getTime() >= from);
      }
      if (dateTo) {
        // Include the full "to" day
        const to = new Date(dateTo).getTime() + 86400000 - 1;
        pages = pages.filter((p) => p.contentDate && new Date(p.contentDate).getTime() <= to);
      }
    }

    pages.sort((a, b) => {
      let aVal: any = a[sortField];
      let bVal: any = b[sortField];
      if (typeof aVal === "string") aVal = aVal.toLowerCase();
      if (typeof bVal === "string") bVal = bVal.toLowerCase();
      if (aVal < bVal) return sortDir === "asc" ? -1 : 1;
      if (aVal > bVal) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

    return pages;
  }, [results, sortField, sortDir, filterGrade, urlSearch, activeIssueFilters, dateFrom, dateTo, noDateFilter, onlyFailed, minFailed, onlyErr]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir(field === "overallScore" ? "asc" : "asc");
    }
  };

  // ── Shared export helpers ─────────────────────────────────────────────────

  /** Compute the common export payload (filtered pages + summary stats) */
  const buildExportPayload = () => {
    if (!results) return null;
    const pagesToExport = sortedPages;
    const isFiltered = hasActiveFilters;
    const filterParts: string[] = [];
    if (filterGrade !== "all") filterParts.push(`Grade: ${filterGrade}`);
    if (urlSearch.trim()) filterParts.push(`URL contains "${urlSearch.trim()}"`);
    if (activeIssueFilters.length > 0) filterParts.push(activeIssueFilters.join(" + "));
    const exportedSuccessful = pagesToExport.filter((p) => !p.error);
    const exportedFailed = pagesToExport.filter((p) => !!p.error).length;
    const exportedAvgScore =
      exportedSuccessful.length > 0
        ? Math.round(exportedSuccessful.reduce((s, p) => s + p.overallScore, 0) / exportedSuccessful.length)
        : 0;
    return { pagesToExport, isFiltered, filterParts, exportedSuccessful, exportedFailed, exportedAvgScore };
  };

  // ── HTML export ────────────────────────────────────────────────────────────
  const handleExportHTML = () => {
    const payload = buildExportPayload();
    if (!payload || !results) return;
    const { pagesToExport, isFiltered, filterParts, exportedSuccessful, exportedFailed, exportedAvgScore } = payload;
    const filterDesc = filterParts.length > 0 ? ` &nbsp;·&nbsp; Filters: ${filterParts.join(" &amp; ")}` : "";
    const gradeColors: Record<string, string> = {
      "A+": "#00F0FF", A: "#00F0FF", B: "#34D399", C: "#FBBF24", D: "#F97316", F: "#EF4444",
    };
    let html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>AuditLens Bulk Audit Report</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Inter', 'Segoe UI', sans-serif; background: #0B1120; color: #E2E8F0; padding: 40px; }
  h1 { color: #00F0FF; font-size: 28px; margin-bottom: 8px; }
  .subtitle { color: #64748B; margin-bottom: 8px; font-size: 14px; }
  .filter-notice { color: #FBBF24; font-size: 12px; margin-bottom: 24px; padding: 8px 14px; background: rgba(251,191,36,0.08); border: 1px solid rgba(251,191,36,0.2); border-radius: 8px; display: inline-block; }
  .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 32px; }
  .summary-card { background: #131B2E; border: 1px solid rgba(0,240,255,0.1); border-radius: 12px; padding: 20px; text-align: center; }
  .summary-card .value { font-size: 32px; font-weight: 700; color: #00F0FF; }
  .summary-card .label { font-size: 12px; color: #64748B; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; background: #131B2E; border-radius: 12px; overflow: hidden; }
  th { background: #0F172A; color: #64748B; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; padding: 12px 16px; text-align: left; }
  td { padding: 12px 16px; border-top: 1px solid rgba(255,255,255,0.05); font-size: 13px; }
  .grade-badge { display: inline-block; padding: 2px 10px; border-radius: 6px; font-weight: 700; font-size: 12px; }
  .issues-list { font-size: 12px; color: #94A3B8; }
  .issue-fail { color: #EF4444; }
  .issue-warn { color: #FBBF24; }
  .top-issues { margin-bottom: 32px; }
  .top-issues h2 { font-size: 18px; margin-bottom: 12px; }
  .issue-bar { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
  .issue-bar .bar { height: 8px; border-radius: 4px; background: #F97316; }
  .issue-bar .name { font-size: 13px; min-width: 200px; }
  .issue-bar .count { font-size: 13px; color: #64748B; }
</style></head><body>
<h1>AuditLens Bulk Audit Report</h1>
<div class="subtitle">Generated ${new Date().toLocaleString()} &nbsp;·&nbsp; ${pagesToExport.length} of ${results.totalPages} pages${filterDesc}</div>
${isFiltered ? `<div class="filter-notice">&#9888; This report reflects active filters. ${results.totalPages - pagesToExport.length} page(s) were excluded.</div>` : ""}
<div class="summary-grid">
  <div class="summary-card"><div class="value">${exportedAvgScore}</div><div class="label">Average Score</div></div>
  <div class="summary-card"><div class="value">${pagesToExport.length}</div><div class="label">Pages in Report</div></div>
  <div class="summary-card"><div class="value">${exportedSuccessful.length}</div><div class="label">Successful</div></div>
  <div class="summary-card"><div class="value">${exportedFailed}</div><div class="label">Failed</div></div>
</div>`;
    if (results.topIssues.length > 0 && !isFiltered) {
      const maxCount = results.topIssues[0].count;
      html += `<div class="top-issues"><h2>Top Issues Across All Pages</h2>`;
      for (const issue of results.topIssues) {
        const pct = Math.round((issue.count / maxCount) * 100);
        html += `<div class="issue-bar"><div class="name">${issue.issue}</div><div class="bar" style="width:${pct}%"></div><div class="count">${issue.count} pages</div></div>`;
      }
      html += `</div>`;
    }
    html += `<table><thead><tr><th>URL</th><th>Score</th><th>Grade</th><th>Passed</th><th>Warnings</th><th>Failed</th><th>Key Issues</th></tr></thead><tbody>`;
    for (const page of pagesToExport) {
      const gc = gradeColors[page.grade] || "#EF4444";
      const issuesHtml = page.issues
        .slice(0, 3)
        .map((i) => `<span class="${i.status === "fail" ? "issue-fail" : "issue-warn"}">${i.name}</span>`)
        .join(", ");
      html += `<tr>
        <td>${page.url}</td>
        <td>${page.error ? "ERR" : page.overallScore}</td>
        <td><span class="grade-badge" style="background:${gc}20;color:${gc}">${page.error ? "ERR" : page.grade}</span></td>
        <td>${page.passed}</td>
        <td>${page.warnings}</td>
        <td>${page.failed}</td>
        <td class="issues-list">${page.error ? `<span class="issue-fail">${page.error}</span>` : issuesHtml || "None"}</td>
      </tr>`;
    }
    html += `</tbody></table></body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auditlens-bulk-report-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── PDF export ─────────────────────────────────────────────────────────────
  const handleExportPDF = async () => {
    const payload = buildExportPayload();
    if (!payload || !results) return;
    const { pagesToExport, isFiltered, filterParts, exportedAvgScore, exportedFailed } = payload;
    const { jsPDF } = await import("jspdf");
    const autoTable = (await import("jspdf-autotable")).default;
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const dateStr = new Date().toLocaleString();
    const cyan: [number, number, number] = [0, 240, 255];
    const dark: [number, number, number] = [11, 17, 32];
    const slate: [number, number, number] = [100, 116, 139];
    // Background
    doc.setFillColor(...dark);
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight(), "F");
    // Title
    doc.setTextColor(...cyan);
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text("AuditLens Bulk Audit Report", 40, 44);
    // Subtitle
    doc.setTextColor(...slate);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    const subtitle = `Generated ${dateStr}  ·  ${pagesToExport.length} of ${results.totalPages} pages${
      filterParts.length > 0 ? "  ·  Filters: " + filterParts.join(" & ") : ""
    }`;
    doc.text(subtitle, 40, 58);
    if (isFiltered) {
      doc.setTextColor(251, 191, 36);
      doc.text(`⚠ Filtered report — ${results.totalPages - pagesToExport.length} page(s) excluded`, 40, 70);
    }
    // Summary boxes
    const summaryY = isFiltered ? 82 : 70;
    const summaryItems = [
      { label: "Avg Score", value: String(exportedAvgScore) },
      { label: "Pages", value: String(pagesToExport.length) },
      { label: "Successful", value: String(pagesToExport.length - exportedFailed) },
      { label: "Failed", value: String(exportedFailed) },
    ];
    summaryItems.forEach((item, i) => {
      const x = 40 + i * 130;
      doc.setFillColor(19, 27, 46);
      doc.roundedRect(x, summaryY, 120, 36, 4, 4, "F");
      doc.setTextColor(...cyan);
      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text(item.value, x + 60, summaryY + 18, { align: "center" });
      doc.setTextColor(...slate);
      doc.setFontSize(7);
      doc.setFont("helvetica", "normal");
      doc.text(item.label.toUpperCase(), x + 60, summaryY + 28, { align: "center" });
    });
    // Table
    const gradeColor = (g: string): [number, number, number] => {
      if (g === "A+" || g === "A") return [0, 240, 255];
      if (g === "B") return [52, 211, 153];
      if (g === "C") return [251, 191, 36];
      if (g === "D") return [249, 115, 22];
      return [239, 68, 68];
    };
    const tableRows = pagesToExport.map((p) => [
      p.url.replace(/^https?:\/\//, "").slice(0, 60),
      p.error ? "ERR" : String(p.overallScore),
      p.error ? "ERR" : p.grade,
      String(p.passed),
      String(p.warnings),
      String(p.failed),
      p.error ? p.error.slice(0, 40) : p.issues.slice(0, 2).map((i) => i.name).join(", ") || "None",
    ]);
    autoTable(doc, {
      startY: summaryY + 48,
      head: [["URL", "Score", "Grade", "Passed", "Warnings", "Failed", "Key Issues"]],
      body: tableRows,
      theme: "plain",
      styles: { fontSize: 7.5, textColor: [226, 232, 240], fillColor: [19, 27, 46], cellPadding: 5 },
      headStyles: { fillColor: [15, 23, 42], textColor: [100, 116, 139], fontSize: 7, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [15, 23, 42] },
      columnStyles: {
        0: { cellWidth: 200 },
        1: { cellWidth: 40, halign: "center" },
        2: { cellWidth: 40, halign: "center" },
        3: { cellWidth: 45, halign: "center" },
        4: { cellWidth: 55, halign: "center" },
        5: { cellWidth: 45, halign: "center" },
        6: { cellWidth: "auto" },
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 2) {
          const grade = String(data.cell.raw);
          const [r, g, b] = gradeColor(grade);
          data.cell.styles.textColor = [r, g, b];
          data.cell.styles.fontStyle = "bold";
        }
      },
      willDrawPage: (data) => {
        doc.setFillColor(...dark);
        doc.rect(0, 0, doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight(), "F");
      },
    });
    doc.save(`auditlens-bulk-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  // ── XLSX export ────────────────────────────────────────────────────────────
  const handleExportXLSX = async () => {
    const payload = buildExportPayload();
    if (!payload || !results) return;
    const { pagesToExport, isFiltered, filterParts, exportedAvgScore, exportedFailed } = payload;
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    wb.creator = "AuditLens";
    wb.created = new Date();
    // ── Summary sheet ──
    const summarySheet = wb.addWorksheet("Summary");
    summarySheet.columns = [
      { header: "Metric", key: "metric", width: 28 },
      { header: "Value", key: "value", width: 20 },
    ];
    summarySheet.getRow(1).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FF00F0FF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    });
    const summaryRows = [
      { metric: "Report Generated", value: new Date().toLocaleString() },
      { metric: "Pages in Report", value: pagesToExport.length },
      { metric: "Total Pages Audited", value: results.totalPages },
      { metric: "Filtered", value: isFiltered ? "Yes" : "No" },
      ...(filterParts.length > 0 ? [{ metric: "Active Filters", value: filterParts.join(" & ") }] : []),
      { metric: "Average Score", value: exportedAvgScore },
      { metric: "Successful Pages", value: pagesToExport.length - exportedFailed },
      { metric: "Failed Pages", value: exportedFailed },
    ];
    summarySheet.addRows(summaryRows);
    summarySheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF131B2E" } };
        cell.font = { color: { argb: "FFE2E8F0" } };
        cell.border = { bottom: { style: "thin", color: { argb: "FF1E293B" } } };
      });
    });
    // ── Pages sheet ──
    const pagesSheet = wb.addWorksheet("Pages");
    pagesSheet.columns = [
      { header: "URL", key: "url", width: 60 },
      { header: "Score", key: "score", width: 10 },
      { header: "Grade", key: "grade", width: 10 },
      { header: "Passed", key: "passed", width: 10 },
      { header: "Warnings", key: "warnings", width: 12 },
      { header: "Failed", key: "failed", width: 10 },
      { header: "Key Issues", key: "issues", width: 50 },
      { header: "Error", key: "error", width: 40 },
    ];
    const pagesHeaderRow = pagesSheet.getRow(1);
    pagesHeaderRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FF64748B" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
      cell.border = { bottom: { style: "medium", color: { argb: "FF00F0FF" } } };
    });
    const gradeArgb: Record<string, string> = {
      "A+": "FF00F0FF", A: "FF00F0FF", B: "FF34D399", C: "FFFBBF24", D: "FFF97316", F: "FFEF4444",
    };
    pagesToExport.forEach((page, idx) => {
      const row = pagesSheet.addRow({
        url: page.url,
        score: page.error ? "ERR" : page.overallScore,
        grade: page.error ? "ERR" : page.grade,
        passed: page.passed,
        warnings: page.warnings,
        failed: page.failed,
        issues: page.error ? "" : page.issues.slice(0, 5).map((i) => i.name).join(", "),
        error: page.error ?? "",
      });
      const bg = idx % 2 === 0 ? "FF131B2E" : "FF0F172A";
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
        cell.font = { color: { argb: "FFE2E8F0" } };
        cell.border = { bottom: { style: "thin", color: { argb: "FF1E293B" } } };
      });
      // Colour the grade cell
      if (!page.error) {
        const gradeCell = row.getCell("grade");
        gradeCell.font = { bold: true, color: { argb: gradeArgb[page.grade] ?? "FFEF4444" } };
      }
      // Colour failed count red if > 0
      if (page.failed > 0) {
        row.getCell("failed").font = { color: { argb: "FFEF4444" } };
      }
    });
    // ── Issues sheet ──
    const issuesSheet = wb.addWorksheet("All Issues");
    issuesSheet.columns = [
      { header: "URL", key: "url", width: 60 },
      { header: "Check", key: "check", width: 28 },
      { header: "Status", key: "status", width: 12 },
      { header: "Score", key: "score", width: 10 },
      { header: "Message", key: "message", width: 60 },
    ];
    issuesSheet.getRow(1).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FF64748B" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
      cell.border = { bottom: { style: "medium", color: { argb: "FF00F0FF" } } };
    });
    let issueRowIdx = 0;
    for (const page of pagesToExport) {
      for (const issue of page.issues) {
        const row = issuesSheet.addRow({
          url: page.url,
          check: issue.name,
          status: issue.status,
          score: issue.score,
          message: issue.message,
        });
        const bg = issueRowIdx % 2 === 0 ? "FF131B2E" : "FF0F172A";
        row.eachCell((cell) => {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
          cell.font = { color: { argb: "FFE2E8F0" } };
          cell.border = { bottom: { style: "thin", color: { argb: "FF1E293B" } } };
        });
        const statusCell = row.getCell("status");
        statusCell.font = {
          bold: true,
          color: { argb: issue.status === "fail" ? "FFEF4444" : "FFFBBF24" },
        };
        issueRowIdx++;
      }
    }
    // Write and download
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auditlens-bulk-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Keep a unified alias for legacy callers (none remain, but keeps diff minimal)
  const handleExport = handleExportHTML;

  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
    <div className="space-y-6">
      {/* Snapshot banner */}
      {isSnapshotView && <SnapshotBanner />}

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white mb-1">Bulk Site Audit</h1>
        <p className="text-[#64748B] text-sm">
          Audit multiple pages at once via sitemap or URL list. Get a bird's-eye view of your site's SEO health.
        </p>
      </div>

      {/* Input Phase */}
      {phase === "input" && (
        <div
          className="rounded-xl p-6"
          style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
        >
          {/* Mode Tabs + Load from Project */}
          <div className="flex items-center justify-between mb-5">
          <div className="flex gap-2">
            <button
              onClick={() => setInputMode("sitemap")}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
              style={{
                background: inputMode === "sitemap" ? "rgba(0,240,255,0.15)" : "transparent",
                color: inputMode === "sitemap" ? "#00F0FF" : "#64748B",
                border: `1px solid ${inputMode === "sitemap" ? "rgba(0,240,255,0.3)" : "rgba(255,255,255,0.08)"}`,
              }}
            >
              <Globe size={16} /> Sitemap URL
            </button>
            <button
              onClick={() => setInputMode("urllist")}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
              style={{
                background: inputMode === "urllist" ? "rgba(0,240,255,0.15)" : "transparent",
                color: inputMode === "urllist" ? "#00F0FF" : "#64748B",
                border: `1px solid ${inputMode === "urllist" ? "rgba(0,240,255,0.3)" : "rgba(255,255,255,0.08)"}`,
              }}
            >
              <FileText size={16} /> Paste URLs
            </button>
          </div>
          <LoadFromProject
            onSelect={(sitemap) => {
              if (sitemap.type === "sitemap_url") {
                setInputMode("sitemap");
                setSitemapUrl(sitemap.content);
              } else {
                setInputMode("urllist");
                setUrlListText(sitemap.content);
              }
            }}
          />
        </div>

          {inputMode === "sitemap" ? (
            <div className="flex gap-3">
              <div className="flex-1 relative">
                <Globe
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2"
                  style={{ color: "#475569" }}
                />
                <input
                  type="text"
                  value={sitemapUrl}
                  onChange={(e) => setSitemapUrl(e.target.value)}
                  placeholder="https://example.com/sitemap.xml"
                  className="w-full pl-10 pr-4 py-3 rounded-lg text-sm text-white placeholder-[#475569] outline-none"
                  style={{
                    background: "#0B1120",
                    border: "1px solid rgba(0,240,255,0.15)",
                  }}
                />
              </div>
              <button
                onClick={handleParse}
                disabled={!sitemapUrl || parseSitemapMutation.isPending}
                className="flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold transition-all disabled:opacity-50"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                {parseSitemapMutation.isPending ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Search size={16} />
                )}
                {parseSitemapMutation.isPending ? "Parsing..." : "Parse Sitemap"}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                value={urlListText}
                onChange={(e) => setUrlListText(e.target.value)}
                placeholder={"https://example.com/page-1\nhttps://example.com/page-2\nhttps://example.com/page-3\n\nOne URL per line..."}
                rows={8}
                className="w-full px-4 py-3 rounded-lg text-sm text-white placeholder-[#475569] outline-none resize-none"
                style={{
                  background: "#0B1120",
                  border: "1px solid rgba(0,240,255,0.15)",
                  fontFamily: "monospace",
                }}
              />
              <div className="flex justify-end">
                <button
                  onClick={handleParse}
                  disabled={!urlListText.trim() || parseUrlListMutation.isPending}
                  className="flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold transition-all disabled:opacity-50"
                  style={{ background: "#00F0FF", color: "#0B1120" }}
                >
                  {parseUrlListMutation.isPending ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Search size={16} />
                  )}
                  {parseUrlListMutation.isPending ? "Parsing..." : "Parse URLs"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Preview Phase */}
      {phase === "preview" && (
        <div
          className="rounded-xl p-6"
          style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-white">
                {parsedUrls.length} URLs Found
              </h2>
              <p className="text-[#64748B] text-sm">
                Review the URLs below, then start the audit.
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <button
                onClick={handleReset}
                className="px-4 py-2 rounded-lg text-sm font-medium"
                style={{
                  background: "transparent",
                  color: "#64748B",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              >
                Back
              </button>
              {/* Audit Type Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
                    style={{
                      background: "#131B2E",
                      color: "#94A3B8",
                      border: "1px solid rgba(0,240,255,0.2)",
                    }}
                  >
                    <SlidersHorizontal size={14} style={{ color: "#00F0FF" }} />
                    {AUDIT_TYPE_OPTIONS.find((o) => o.value === auditType)?.label ?? "Full Audit"}
                    <ChevronDown size={14} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-64"
                  style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.15)" }}
                >
                  <DropdownMenuLabel style={{ color: "#64748B" }}>Audit Type</DropdownMenuLabel>
                  <DropdownMenuSeparator style={{ background: "rgba(255,255,255,0.06)" }} />
                  {AUDIT_TYPE_OPTIONS.map((opt) => (
                    <DropdownMenuItem
                      key={opt.value}
                      onClick={() => setAuditType(opt.value)}
                      className="flex flex-col items-start gap-0.5 cursor-pointer"
                      style={{
                        color: auditType === opt.value ? "#00F0FF" : "#94A3B8",
                        background: auditType === opt.value ? "rgba(0,240,255,0.06)" : "transparent",
                      }}
                    >
                      <span className="font-medium text-sm">{opt.label}</span>
                      <span className="text-xs" style={{ color: "#475569" }}>{opt.description}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <button
                onClick={handleRunAudit}
                className="flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-semibold"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                <Search size={16} /> Start Audit ({parsedUrls.length} pages)
              </button>
            </div>
          </div>

          <div
            className="rounded-lg p-4 max-h-[400px] overflow-y-auto space-y-1"
            style={{ background: "#0B1120" }}
          >
            {parsedUrls.map((url, i) => (
              <div
                key={i}
                className="flex items-center gap-3 py-1.5 px-2 rounded text-sm"
                style={{ color: "#94A3B8" }}
              >
                <span style={{ color: "#475569", fontFamily: "monospace", minWidth: "32px" }}>
                  {String(i + 1).padStart(3, "0")}
                </span>
                <span className="truncate">{url}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Running Phase — Real-time Progress */}
      {phase === "running" && (
        <div
          className="rounded-xl p-12 flex flex-col items-center justify-center"
          style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
        >
          {/* Circular progress indicator */}
          <div className="relative mb-6">
            <svg width="140" height="140" viewBox="0 0 140 140">
              <circle
                cx="70"
                cy="70"
                r="60"
                fill="none"
                stroke="rgba(0,240,255,0.1)"
                strokeWidth="8"
              />
              <circle
                cx="70"
                cy="70"
                r="60"
                fill="none"
                stroke="#00F0FF"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 60}
                strokeDashoffset={
                  parsedUrls.length > 0
                    ? 2 * Math.PI * 60 * (1 - completedCount / parsedUrls.length)
                    : 2 * Math.PI * 60
                }
                style={{
                  transform: "rotate(-90deg)",
                  transformOrigin: "center",
                  transition: "stroke-dashoffset 0.5s ease",
                }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold" style={{ color: "#00F0FF" }}>
                {completedCount}
              </span>
              <span className="text-xs text-[#64748B]">of {parsedUrls.length}</span>
            </div>
          </div>

          <h2 className="text-xl font-semibold text-white mb-2">
            Auditing {parsedUrls.length} Pages
          </h2>

          {/* Progress bar */}
          <div className="w-full max-w-md mb-4">
            <div className="w-full h-2 rounded-full" style={{ background: "rgba(0,240,255,0.1)" }}>
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: parsedUrls.length > 0 ? `${(completedCount / parsedUrls.length) * 100}%` : "0%",
                  background: "linear-gradient(90deg, #00F0FF, #34D399)",
                }}
              />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-xs text-[#64748B]">
                {parsedUrls.length > 0 ? Math.round((completedCount / parsedUrls.length) * 100) : 0}% complete
              </span>
              <span className="text-xs text-[#64748B]">
                {completedCount} / {parsedUrls.length} pages
              </span>
            </div>
          </div>

          {/* Latest page info */}
          {latestPageUrl && (
            <div
              className="w-full max-w-md rounded-lg p-3 mt-2"
              style={{ background: "rgba(0,240,255,0.04)", border: "1px solid rgba(0,240,255,0.08)" }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#64748B] truncate max-w-[280px]" title={latestPageUrl}>
                  {latestPageUrl.replace(/^https?:\/\//, "").substring(0, 50)}{latestPageUrl.length > 50 ? "..." : ""}
                </span>
                {latestPageScore !== null && (
                  <span
                    className="text-xs font-semibold px-2 py-0.5 rounded"
                    style={{
                      color: getScoreRingColor(latestPageScore),
                      background: `${getScoreRingColor(latestPageScore)}15`,
                    }}
                  >
                    {latestPageScore}
                  </span>
                )}
              </div>
            </div>
          )}

          <p className="text-[#64748B] text-sm mt-4">
            Each page is fetched and analyzed for 24+ SEO checks.
          </p>
        </div>
      )}

      {/* Results Phase */}
      {phase === "results" && results && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-4">
            <div
              className="rounded-xl p-5 text-center"
              style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
            >
              <div className="text-3xl font-bold" style={{ color: getScoreRingColor(results.averageScore) }}>
                {results.averageScore}
              </div>
              <div className="text-[10px] uppercase tracking-widest text-[#64748B] mt-1">
                Average Score
              </div>
            </div>
            <div
              className="rounded-xl p-5 text-center"
              style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
            >
              <div className="text-3xl font-bold text-white">{results.totalPages}</div>
              <div className="text-[10px] uppercase tracking-widest text-[#64748B] mt-1">
                Pages Audited
              </div>
            </div>
            <div
              className="rounded-xl p-5 text-center"
              style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
            >
              <div className="text-3xl font-bold" style={{ color: "#34D399" }}>
                {results.totalPages - results.failedPages}
              </div>
              <div className="text-[10px] uppercase tracking-widest text-[#64748B] mt-1">
                Successful
              </div>
            </div>
            <button
              className="rounded-xl p-5 text-center transition-all"
              style={{
                background: minFailed > 0 ? "rgba(239,68,68,0.12)" : "#131B2E",
                border: minFailed > 0 ? "1px solid rgba(239,68,68,0.4)" : "1px solid rgba(0,240,255,0.08)",
                cursor: "pointer",
              }}
              title="Click to filter pages with 1+ failed checks"
              onClick={() => {
                if (minFailed > 0) {
                  setMinFailed(0);
                } else {
                  setMinFailed(1);
                  setShowIssueFilters(true);
                }
              }}
            >
              <div className="text-3xl font-bold" style={{ color: results.failedPages > 0 ? "#EF4444" : "#34D399" }}>
                {results.failedPages}
              </div>
              <div className="text-[10px] uppercase tracking-widest mt-1" style={{ color: minFailed > 0 ? "#EF4444" : "#64748B" }}>
                {minFailed > 0 ? "Filtered ✓" : "Failed"}
              </div>
            </button>
          </div>

          {/* Grade Distribution */}
          <div
            className="rounded-xl p-6"
            style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
          >
            <h2 className="text-lg font-semibold text-white mb-4">Grade Distribution</h2>
            <div className="flex gap-3">
              {["A+", "A", "B", "C", "D", "F"].map((grade) => {
                const count = results.gradeDistribution[grade] || 0;
                const pct = results.totalPages > 0 ? Math.round((count / (results.totalPages - results.failedPages)) * 100) : 0;
                return (
                  <div key={grade} className="flex-1 text-center">
                    <div
                      className="rounded-lg p-3 mb-2"
                      style={{ background: `${getGradeColor(grade)}10` }}
                    >
                      <div className="text-2xl font-bold" style={{ color: getGradeColor(grade) }}>
                        {count}
                      </div>
                    </div>
                    <div className="text-xs font-semibold" style={{ color: getGradeColor(grade) }}>
                      {grade}
                    </div>
                    <div className="text-[10px] text-[#64748B]">{pct}%</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Issues */}
          {results.topIssues.length > 0 && (
            <div
              className="rounded-xl p-6"
              style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
            >
              <h2 className="text-lg font-semibold text-white mb-4">Top Issues Across All Pages</h2>
              <div className="space-y-3">
                {results.topIssues.map((issue, i) => {
                  const maxCount = results.topIssues[0].count;
                  const pct = Math.round((issue.count / maxCount) * 100);
                  return (
                    <div key={i} className="flex items-center gap-4">
                      <div className="text-sm text-[#E2E8F0] min-w-[200px]">{issue.issue}</div>
                      <div className="flex-1 h-2 rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, background: "#F97316" }}
                        />
                      </div>
                      <div className="text-xs text-[#64748B] min-w-[60px] text-right">
                        {issue.count} pages
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Results Table */}
          <div
            className="rounded-xl overflow-hidden"
            style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.08)" }}
          >
            {/* Table Header */}
            <div className="px-6 pt-5 pb-4 space-y-3">
              {/* Top row: title + action buttons */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-semibold text-white">Page Results</h2>
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.06)", color: "#94A3B8" }}>
                    {sortedPages.length} / {results.pages.length} pages
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {/* Filter toggle */}
                  <button
                    onClick={() => setShowIssueFilters((v) => !v)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
                    style={{
                      background: showIssueFilters || hasActiveFilters ? "rgba(0,240,255,0.12)" : "rgba(255,255,255,0.04)",
                      color: showIssueFilters || hasActiveFilters ? "#00F0FF" : "#94A3B8",
                      border: `1px solid ${showIssueFilters || hasActiveFilters ? "rgba(0,240,255,0.3)" : "rgba(255,255,255,0.08)"}`,
                    }}
                  >
                    <SlidersHorizontal size={13} />
                    Filters
                    {hasActiveFilters && (
                      <span className="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: "#00F0FF", color: "#0B1120" }}>
                        {activeIssueFilters.length + (filterGrade !== "all" ? 1 : 0) + (urlSearch.trim() ? 1 : 0)}
                      </span>
                    )}
                  </button>

                  {/* Export — format picker */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium"
                        style={{
                          background: "rgba(0,240,255,0.1)",
                          color: "#00F0FF",
                          border: "1px solid rgba(0,240,255,0.2)",
                        }}
                      >
                        <Download size={13} />
                        Export
                        <ChevronDown size={12} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="w-44"
                      style={{ background: "#131B2E", border: "1px solid rgba(0,240,255,0.15)" }}
                    >
                      <DropdownMenuLabel className="text-xs text-[#64748B] uppercase tracking-wider">
                        {hasActiveFilters
                          ? `${sortedPages.length} filtered page${sortedPages.length !== 1 ? "s" : ""}`
                          : `All ${results?.totalPages ?? 0} pages`}
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator style={{ background: "rgba(0,240,255,0.1)" }} />
                      <DropdownMenuItem
                        onClick={handleExportHTML}
                        className="flex items-center gap-2 cursor-pointer text-[#E2E8F0] focus:bg-[#1E293B] focus:text-[#00F0FF]"
                      >
                        <FileCode size={14} className="text-[#00F0FF]" />
                        HTML Report
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={handleExportPDF}
                        className="flex items-center gap-2 cursor-pointer text-[#E2E8F0] focus:bg-[#1E293B] focus:text-[#00F0FF]"
                      >
                        <FileText size={14} className="text-[#EF4444]" />
                        PDF Report
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={handleExportXLSX}
                        className="flex items-center gap-2 cursor-pointer text-[#E2E8F0] focus:bg-[#1E293B] focus:text-[#00F0FF]"
                      >
                        <FileSpreadsheet size={14} className="text-[#34D399]" />
                        Excel (.xlsx)
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Save Snapshot */}
                  <button
                    onClick={() => setShowSaveToProject(true)}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5"
                    style={{
                      background: "rgba(139,92,246,0.1)",
                      color: "#A78BFA",
                      border: "1px solid rgba(139,92,246,0.25)",
                    }}
                  >
                    Save Snapshot
                  </button>

                  {/* New Audit */}
                  <button
                    onClick={handleReset}
                    className="px-3 py-1.5 rounded-lg text-sm font-medium"
                    style={{
                      background: "transparent",
                      color: "#64748B",
                      border: "1px solid rgba(255,255,255,0.1)",
                    }}
                  >
                    New Audit
                  </button>
                </div>
              </div>

              {/* Expandable filter panel */}
              {showIssueFilters && (
                <div className="rounded-xl p-4 space-y-4" style={{ background: "rgba(0,0,0,0.25)", border: "1px solid rgba(255,255,255,0.06)" }}>
                  {/* URL search + grade filter row */}
                  <div className="flex items-center gap-3">
                    <div className="relative flex-1 max-w-xs">
                      <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "#475569" }} />
                      <input
                        type="text"
                        placeholder="Filter by URL…"
                        value={urlSearch}
                        onChange={(e) => setUrlSearch(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg text-sm outline-none"
                        style={{
                          background: "#0B1120",
                          color: "#E2E8F0",
                          border: "1px solid rgba(255,255,255,0.1)",
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <ListFilter size={13} style={{ color: "#64748B" }} />
                      <select
                        value={filterGrade}
                        onChange={(e) => setFilterGrade(e.target.value as FilterGrade)}
                        className="text-sm rounded-lg px-3 py-1.5 outline-none"
                        style={{
                          background: "#0B1120",
                          color: "#E2E8F0",
                          border: "1px solid rgba(255,255,255,0.1)",
                        }}
                      >
                        <option value="all">All Grades</option>
                        <option value="A+">A+ Only</option>
                        <option value="A">A Only</option>
                        <option value="B">B Only</option>
                        <option value="C">C Only</option>
                        <option value="D">D Only</option>
                        <option value="F">F Only</option>
                      </select>
                    </div>
                    {hasActiveFilters && (
                      <button
                        onClick={clearAllFilters}
                        className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg transition-all"
                        style={{ color: "#EF4444", border: "1px solid rgba(239,68,68,0.2)", background: "rgba(239,68,68,0.06)" }}
                      >
                        <X size={11} /> Clear all
                      </button>
                    )}
                  </div>

                  {/* Status filter — Has Failures + ERR Pages + Min Failed count */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <XCircle size={12} style={{ color: "#475569" }} />
                      <div className="text-[10px] uppercase tracking-widest" style={{ color: "#475569" }}>Filter by Status</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {/* Has Failures chip */}
                      <button
                        onClick={() => setOnlyFailed((v) => !v)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                        style={{
                          background: onlyFailed ? "rgba(239,68,68,0.15)" : "rgba(255,255,255,0.04)",
                          color: onlyFailed ? "#EF4444" : "#94A3B8",
                          border: `1px solid ${onlyFailed ? "rgba(239,68,68,0.4)" : "rgba(255,255,255,0.08)"}`,
                        }}
                      >
                        {onlyFailed && <X size={10} />}
                        Has Failures
                        <span
                          className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            background: onlyFailed ? "rgba(239,68,68,0.2)" : "rgba(255,255,255,0.08)",
                            color: onlyFailed ? "#EF4444" : "#64748B",
                          }}
                        >
                          {results.pages.filter((p) => p.failed > 0).length}
                        </span>
                      </button>
                      {/* ERR Pages chip */}
                      <button
                        onClick={() => setOnlyErr((v) => !v)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                        style={{
                          background: onlyErr ? "rgba(239,68,68,0.15)" : "rgba(255,255,255,0.04)",
                          color: onlyErr ? "#EF4444" : "#94A3B8",
                          border: `1px solid ${onlyErr ? "rgba(239,68,68,0.4)" : "rgba(255,255,255,0.08)"}`,
                        }}
                      >
                        {onlyErr && <X size={10} />}
                        ERR Pages
                        <span
                          className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            background: onlyErr ? "rgba(239,68,68,0.2)" : "rgba(255,255,255,0.08)",
                            color: onlyErr ? "#EF4444" : "#64748B",
                          }}
                        >
                          {results.pages.filter((p) => !!p.error).length}
                        </span>
                      </button>
                      {/* Min failures number input */}
                      <div className="flex items-center gap-2">
                        <span className="text-xs" style={{ color: "#64748B" }}>Min failures</span>
                        <input
                          type="number"
                          min={0}
                          max={24}
                          value={minFailed === 0 ? "" : minFailed}
                          placeholder="0"
                          onChange={(e) => {
                            const v = parseInt(e.target.value, 10);
                            setMinFailed(isNaN(v) || v < 0 ? 0 : Math.min(v, 24));
                          }}
                          className="w-16 text-sm rounded-lg px-2 py-1.5 outline-none text-center"
                          style={{
                            background: minFailed > 0 ? "rgba(239,68,68,0.1)" : "#0B1120",
                            color: minFailed > 0 ? "#EF4444" : "#E2E8F0",
                            border: `1px solid ${minFailed > 0 ? "rgba(239,68,68,0.4)" : "rgba(255,255,255,0.1)"}`,
                          }}
                        />
                        {minFailed > 0 && (
                          <button onClick={() => setMinFailed(0)} style={{ color: "#64748B" }}>
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {/* Date range filter */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <CalendarDays size={12} style={{ color: "#475569" }} />
                      <div className="text-[10px] uppercase tracking-widest" style={{ color: "#475569" }}>Filter by Content Date</div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#64748B]">From</span>
                        <input
                          type="date"
                          value={dateFrom}
                          onChange={(e) => { setDateFrom(e.target.value); setNoDateFilter(false); }}
                          className="text-sm rounded-lg px-3 py-1.5 outline-none"
                          style={{ background: "#0B1120", color: "#E2E8F0", border: "1px solid rgba(255,255,255,0.1)", colorScheme: "dark" }}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#64748B]">To</span>
                        <input
                          type="date"
                          value={dateTo}
                          onChange={(e) => { setDateTo(e.target.value); setNoDateFilter(false); }}
                          className="text-sm rounded-lg px-3 py-1.5 outline-none"
                          style={{ background: "#0B1120", color: "#E2E8F0", border: "1px solid rgba(255,255,255,0.1)", colorScheme: "dark" }}
                        />
                      </div>
                      <button
                        onClick={() => { setNoDateFilter((v) => !v); setDateFrom(""); setDateTo(""); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                        style={{
                          background: noDateFilter ? "rgba(251,191,36,0.15)" : "rgba(255,255,255,0.04)",
                          color: noDateFilter ? "#FBBF24" : "#94A3B8",
                          border: `1px solid ${noDateFilter ? "rgba(251,191,36,0.4)" : "rgba(255,255,255,0.08)"}`,
                        }}
                      >
                        {noDateFilter && <X size={10} />}
                        No Date Found
                        <span
                          className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            background: noDateFilter ? "rgba(251,191,36,0.2)" : "rgba(255,255,255,0.08)",
                            color: noDateFilter ? "#FBBF24" : "#64748B",
                          }}
                        >
                          {results.pages.filter((p) => !p.contentDate).length}
                        </span>
                      </button>
                      {hasActiveDateFilter && (
                        <button
                          onClick={() => { setDateFrom(""); setDateTo(""); setNoDateFilter(false); }}
                          className="text-xs text-[#EF4444] hover:underline"
                        >
                          Clear dates
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Issue type chips */}
                  <div>
                    <div className="text-[10px] uppercase tracking-widest mb-2" style={{ color: "#475569" }}>Filter by Issue Type</div>
                    <div className="flex flex-wrap gap-2">
                      {ISSUE_FILTERS.map((preset) => {
                        const isActive = activeIssueFilters.includes(preset.label);
                        // Count how many pages have this issue
                        const matchCount = results.pages.filter((page) =>
                          page.issues.some(
                            (issue) =>
                              preset.checkNames.includes(issue.name) &&
                              (preset.severity === "any" || issue.status === "fail")
                          )
                        ).length;
                        if (matchCount === 0) return null;
                        return (
                          <button
                            key={preset.label}
                            onClick={() => toggleIssueFilter(preset.label)}
                            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all"
                            style={{
                              background: isActive ? "rgba(0,240,255,0.15)" : "rgba(255,255,255,0.05)",
                              color: isActive ? "#00F0FF" : "#94A3B8",
                              border: `1px solid ${isActive ? "rgba(0,240,255,0.4)" : "rgba(255,255,255,0.08)"}`,
                            }}
                          >
                            {isActive && <X size={10} />}
                            {preset.label}
                            <span
                              className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                              style={{
                                background: isActive ? "rgba(0,240,255,0.2)" : "rgba(255,255,255,0.08)",
                                color: isActive ? "#00F0FF" : "#64748B",
                              }}
                            >
                              {matchCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Active filter chips summary (shown even when panel is collapsed) */}
              {!showIssueFilters && hasActiveFilters && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] text-[#475569] uppercase tracking-widest">Active:</span>
                  {filterGrade !== "all" && (
                    <span
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs"
                      style={{ background: "rgba(0,240,255,0.1)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.2)" }}
                    >
                      Grade: {filterGrade}
                      <button onClick={() => setFilterGrade("all")}><X size={10} /></button>
                    </span>
                  )}
                  {urlSearch.trim() && (
                    <span
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs"
                      style={{ background: "rgba(0,240,255,0.1)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.2)" }}
                    >
                      URL: "{urlSearch}"
                      <button onClick={() => setUrlSearch("")}><X size={10} /></button>
                    </span>
                  )}
                  {activeIssueFilters.map((label) => (
                    <span
                      key={label}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs"
                      style={{ background: "rgba(0,240,255,0.1)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.2)" }}
                    >
                      {label}
                      <button onClick={() => toggleIssueFilter(label)}><X size={10} /></button>
                    </span>
                  ))}
                  {onlyFailed && (
                    <span
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs"
                      style={{ background: "rgba(239,68,68,0.1)", color: "#EF4444", border: "1px solid rgba(239,68,68,0.2)" }}
                    >
                      Has Failures
                      <button onClick={() => setOnlyFailed(false)}><X size={10} /></button>
                    </span>
                  )}
                  {minFailed > 0 && (
                    <span
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs"
                      style={{ background: "rgba(239,68,68,0.1)", color: "#EF4444", border: "1px solid rgba(239,68,68,0.2)" }}
                    >
                      ≥{minFailed} failures
                      <button onClick={() => setMinFailed(0)}><X size={10} /></button>
                    </span>
                  )}
                  {onlyErr && (
                    <span
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs"
                      style={{ background: "rgba(239,68,68,0.1)", color: "#EF4444", border: "1px solid rgba(239,68,68,0.2)" }}
                    >
                      ERR Pages
                      <button onClick={() => setOnlyErr(false)}><X size={10} /></button>
                    </span>
                  )}
                  {noDateFilter && (
                    <span
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs"
                      style={{ background: "rgba(251,191,36,0.1)", color: "#FBBF24", border: "1px solid rgba(251,191,36,0.2)" }}
                    >
                      No Date Found
                      <button onClick={() => setNoDateFilter(false)}><X size={10} /></button>
                    </span>
                  )}
                  {(dateFrom || dateTo) && (
                    <span
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs"
                      style={{ background: "rgba(251,191,36,0.1)", color: "#FBBF24", border: "1px solid rgba(251,191,36,0.2)" }}
                    >
                      <CalendarDays size={10} />
                      {dateFrom && dateTo ? `${dateFrom} – ${dateTo}` : dateFrom ? `From ${dateFrom}` : `To ${dateTo}`}
                      <button onClick={() => { setDateFrom(""); setDateTo(""); }}><X size={10} /></button>
                    </span>
                  )}
                  <button onClick={clearAllFilters} className="text-[10px] text-[#EF4444] hover:underline">Clear all</button>
                </div>
              )}
            </div>

            {/* Table */}
            <table className="w-full">
              <thead>
                <tr style={{ background: "#0F172A" }}>
                  {[
                    { key: "url" as SortField, label: "URL" },
                    { key: "overallScore" as SortField, label: "Score" },
                    { key: "passed" as SortField, label: "Passed" },
                    { key: "warnings" as SortField, label: "Warnings" },
                    { key: "failed" as SortField, label: "Failed" },
                  ].map((col) => (
                    <th
                      key={col.key}
                      onClick={() => handleSort(col.key)}
                      className="px-4 py-3 text-left text-[10px] uppercase tracking-widest cursor-pointer select-none"
                      style={{ color: "#64748B" }}
                    >
                      <div className="flex items-center gap-1">
                        {col.label}
                        <ArrowUpDown size={10} style={{ opacity: sortField === col.key ? 1 : 0.3 }} />
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-[10px] uppercase tracking-widest" style={{ color: "#64748B" }}>
                    Issues
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedPages.map((page) => (
                  <React.Fragment key={page.url}>
                    <tr
                      onClick={() => setExpandedRow(expandedRow === page.url ? null : page.url)}
                      className="cursor-pointer transition-colors"
                      style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,240,255,0.03)")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {expandedRow === page.url ? (
                            <ChevronUp size={14} style={{ color: "#475569" }} />
                          ) : (
                            <ChevronDown size={14} style={{ color: "#475569" }} />
                          )}
                          <span className="text-sm text-[#E2E8F0] truncate max-w-[300px]">
                            {page.url.replace(/^https?:\/\//, "")}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {page.error ? (
                          <span className="text-xs text-[#EF4444] font-semibold cursor-help" title={page.error}>
                            {page.error.length > 20 ? page.error.slice(0, 20) + "\u2026" : page.error}
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold" style={{ color: getScoreRingColor(page.overallScore) }}>
                              {page.overallScore}
                            </span>
                            <span
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                              style={{
                                background: `${getGradeColor(page.grade)}15`,
                                color: getGradeColor(page.grade),
                              }}
                            >
                              {page.grade}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm" style={{ color: "#34D399" }}>
                          {page.passed}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm" style={{ color: page.warnings > 0 ? "#FBBF24" : "#64748B" }}>
                          {page.warnings}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm" style={{ color: page.failed > 0 ? "#EF4444" : "#64748B" }}>
                          {page.failed}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1 flex-wrap">
                          {page.issues.slice(0, 2).map((issue, i) => (
                            <span
                              key={i}
                              className="text-[10px] px-2 py-0.5 rounded-full"
                              style={{
                                background: issue.status === "fail" ? "rgba(239,68,68,0.15)" : "rgba(251,191,36,0.15)",
                                color: issue.status === "fail" ? "#EF4444" : "#FBBF24",
                              }}
                            >
                              {issue.name}
                            </span>
                          ))}
                          {page.issues.length > 2 && (
                            <span className="text-[10px] text-[#64748B]">
                              +{page.issues.length - 2} more
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedRow === page.url && (
                      <tr key={`${page.url}-expanded`}>
                        <td colSpan={6} className="px-4 py-4" style={{ background: "rgba(0,240,255,0.02)" }}>
                          <div className="pl-6 space-y-2">
                            <div className="flex items-center gap-2 mb-3">
                              <a
                                href={page.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs flex items-center gap-1"
                                style={{ color: "#00F0FF" }}
                              >
                                Open page <ExternalLink size={10} />
                              </a>
                              <span className="text-[10px] text-[#475569]">
                                Audited: {new Date(page.fetchedAt).toLocaleString()}
                              </span>
                            </div>
                            {page.error ? (
                              <div className="flex items-center gap-2 text-sm" style={{ color: "#EF4444" }}>
                                <XCircle size={14} /> {page.error}
                              </div>
                            ) : page.issues.length === 0 ? (
                              <div className="flex items-center gap-2 text-sm" style={{ color: "#34D399" }}>
                                <CheckCircle2 size={14} /> All checks passed
                              </div>
                            ) : (
                              page.issues.map((issue, i) => (
                                <div key={i} className="flex items-center gap-3 text-sm">
                                  {issue.status === "fail" ? (
                                    <XCircle size={14} style={{ color: "#EF4444", flexShrink: 0 }} />
                                  ) : (
                                    <AlertTriangle size={14} style={{ color: "#FBBF24", flexShrink: 0 }} />
                                  )}
                                  <span className="font-medium text-[#E2E8F0]">{issue.name}</span>
                                  <span className="text-[#64748B]">{issue.message}</span>
                                  <span
                                    className="text-[10px] font-bold ml-auto"
                                    style={{ color: issue.status === "fail" ? "#EF4444" : "#FBBF24" }}
                                  >
                                    {issue.score}/100
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>

            {sortedPages.length === 0 && (
              <div className="text-center py-10 space-y-2">
                <div className="text-[#475569] text-sm">No pages match the current filters.</div>
                {hasActiveFilters && (
                  <button
                    onClick={clearAllFilters}
                    className="text-xs px-3 py-1.5 rounded-lg"
                    style={{ background: "rgba(0,240,255,0.08)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.2)" }}
                  >
                    Clear all filters
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
        </main>
      </div>

      {/* Save Snapshot to Project dialog */}
      {results && showSaveToProject && (
        <SaveToProjectDialog
          open={showSaveToProject}
          onClose={() => setShowSaveToProject(false)}
          scanType="bulk_audit"
          defaultLabel={`Bulk audit — ${results.totalPages} pages — ${new Date().toLocaleDateString()}`}
          summary={{
            totalPages: results.totalPages,
            completedPages: results.completedPages,
            failedPages: results.failedPages,
            topIssues: results.topIssues.slice(0, 3).map((i) => i.issue),
          }}
          resultJson={JSON.stringify(results)}
        />
      )}
    </div>
  );
}
