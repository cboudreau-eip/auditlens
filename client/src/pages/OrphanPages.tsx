/**
 * AuditLens — Orphan Page Detector Page
 * Crawl sitemap URLs, build an internal link graph,
 * and identify pages with zero or few inbound internal links.
 *
 * Layout: Left projects panel (saved sitemaps) + right scan + results area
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
  Unlink,
  Link as LinkIcon,
  ArrowUpRight,
  Globe,
  FileText,
  FolderOpen,
  Plus,
  Pencil,
  Trash2,
  Save,
  RefreshCw,
  Check,
  X,
} from "lucide-react";
import { toast } from "sonner";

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
/*  Severity config                                                    */
/* ------------------------------------------------------------------ */
const SEVERITY_CONFIG: Record<
  OrphanSeverity,
  { label: string; color: string; bg: string; icon: any; description: string }
> = {
  orphan: {
    label: "Orphan",
    color: "#FF6B6B",
    bg: "rgba(255,107,107,0.12)",
    icon: XCircle,
    description: "No internal pages link to this page",
  },
  weak: {
    label: "Weak",
    color: "#FFB84D",
    bg: "rgba(255,184,77,0.12)",
    icon: AlertTriangle,
    description: "Only 1-2 internal pages link here",
  },
  healthy: {
    label: "Healthy",
    color: "#00E5A0",
    bg: "rgba(0,229,160,0.12)",
    icon: CheckCircle2,
    description: "3+ internal pages link here",
  },
};

/* ================================================================== */
/*  ProjectPanel — left sidebar of saved sitemap projects             */
/* ================================================================== */
function ProjectPanel({
  activeProjectId,
  onLoad,
}: {
  activeProjectId: number | null;
  onLoad: (project: SitemapProject) => void;
}) {
  const utils = trpc.useUtils();
  const { data: projects = [], isLoading } = trpc.seo.listSitemapProjects.useQuery();

  const deleteMut = trpc.seo.deleteSitemapProject.useMutation({
    onSuccess: () => {
      utils.seo.listSitemapProjects.invalidate();
      toast.success("Project deleted");
    },
    onError: (e) => toast.error(e.message),
  });

  const renameMut = trpc.seo.updateSitemapProject.useMutation({
    onSuccess: () => {
      utils.seo.listSitemapProjects.invalidate();
      toast.success("Project renamed");
    },
    onError: (e) => toast.error(e.message),
  });

  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const startRename = (p: SitemapProject) => {
    setRenamingId(p.id);
    setRenameValue(p.name);
  };

  const commitRename = (id: number) => {
    if (!renameValue.trim()) return;
    renameMut.mutate({ id, name: renameValue.trim() });
    setRenamingId(null);
  };

  return (
    <div
      className="flex flex-col h-full"
      style={{
        width: 240,
        minWidth: 240,
        background: "#0D1526",
        borderRight: "1px solid rgba(0,240,255,0.07)",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center gap-2 px-4 py-4"
        style={{ borderBottom: "1px solid rgba(0,240,255,0.07)" }}
      >
        <FolderOpen size={16} style={{ color: "#00F0FF" }} />
        <span className="text-sm font-semibold" style={{ color: "#E0E6ED" }}>
          Saved Projects
        </span>
      </div>

      {/* Project list */}
      <div className="flex-1 overflow-y-auto py-2">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={18} className="animate-spin" style={{ color: "#00F0FF" }} />
          </div>
        ) : projects.length === 0 ? (
          <div className="px-4 py-6 text-center">
            <p className="text-xs" style={{ color: "#4B5563" }}>
              No saved projects yet.
              <br />
              Run a scan and save it.
            </p>
          </div>
        ) : (
          projects.map((p) => {
            const isActive = p.id === activeProjectId;
            return (
              <div
                key={p.id}
                className="group mx-2 mb-1 rounded-lg px-3 py-2.5 cursor-pointer transition-colors"
                style={{
                  background: isActive
                    ? "rgba(0,240,255,0.1)"
                    : "transparent",
                  border: `1px solid ${isActive ? "rgba(0,240,255,0.25)" : "transparent"}`,
                }}
                onClick={() => onLoad(p as SitemapProject)}
              >
                {renamingId === p.id ? (
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename(p.id);
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                      className="flex-1 text-xs rounded px-2 py-1 focus:outline-none"
                      style={{
                        background: "#0B1120",
                        color: "#E0E6ED",
                        border: "1px solid rgba(0,240,255,0.3)",
                      }}
                    />
                    <button
                      onClick={() => commitRename(p.id)}
                      className="p-1 rounded"
                      style={{ color: "#00E5A0" }}
                    >
                      <Check size={12} />
                    </button>
                    <button
                      onClick={() => setRenamingId(null)}
                      className="p-1 rounded"
                      style={{ color: "#8B95A5" }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-1">
                      <p
                        className="text-xs font-medium leading-tight truncate flex-1"
                        style={{ color: isActive ? "#00F0FF" : "#CBD5E1" }}
                        title={p.name}
                      >
                        {p.name}
                      </p>
                      {/* Action buttons — show on hover */}
                      <div
                        className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => startRename(p as SitemapProject)}
                          className="p-1 rounded hover:bg-white/10"
                          title="Rename"
                        >
                          <Pencil size={11} style={{ color: "#8B95A5" }} />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete "${p.name}"?`)) {
                              deleteMut.mutate({ id: p.id });
                            }
                          }}
                          className="p-1 rounded hover:bg-white/10"
                          title="Delete"
                        >
                          <Trash2 size={11} style={{ color: "#FF6B6B" }} />
                        </button>
                      </div>
                    </div>

                    {/* Type badge */}
                    <div className="flex items-center gap-1.5 mt-1.5">
                      {p.type === "sitemap_url" ? (
                        <Globe size={10} style={{ color: "#64748B" }} />
                      ) : (
                        <FileText size={10} style={{ color: "#64748B" }} />
                      )}
                      <span className="text-[10px]" style={{ color: "#4B5563" }}>
                        {p.type === "sitemap_url" ? "Sitemap URL" : "URL List"}
                      </span>
                    </div>

                    {/* Last scan stats */}
                    {p.lastScannedAt && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded"
                          style={{ background: "rgba(255,107,107,0.15)", color: "#FF6B6B" }}
                        >
                          {p.lastOrphanCount ?? 0} orphans
                        </span>
                        <span className="text-[10px]" style={{ color: "#4B5563" }}>
                          {p.lastTotalPages ?? 0} pages
                        </span>
                      </div>
                    )}
                    {!p.lastScannedAt && (
                      <p className="text-[10px] mt-1" style={{ color: "#4B5563" }}>
                        Not scanned yet
                      </p>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/*  SaveProjectModal                                                   */
/* ================================================================== */
function SaveProjectModal({
  type,
  content,
  onSave,
  onClose,
}: {
  type: "sitemap_url" | "url_list";
  content: string;
  onSave: (id: number, name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const utils = trpc.useUtils();

  const createMut = trpc.seo.createSitemapProject.useMutation({
    onSuccess: (data) => {
      utils.seo.listSitemapProjects.invalidate();
      toast.success("Project saved!");
      onSave(data.id, name);
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.6)" }}
      onClick={onClose}
    >
      <div
        className="rounded-xl p-6 w-full max-w-sm"
        style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.15)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold mb-1" style={{ color: "#E0E6ED" }}>
          Save as Project
        </h3>
        <p className="text-xs mb-4" style={{ color: "#8B95A5" }}>
          Give this sitemap a name so you can reload and re-scan it later.
        </p>
        <input
          autoFocus
          type="text"
          placeholder="e.g. MedicareFAQ Production"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && name.trim()) {
              createMut.mutate({ name: name.trim(), type, content });
            }
            if (e.key === "Escape") onClose();
          }}
          className="w-full rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 mb-4"
          style={{
            background: "#0B1120",
            color: "#E0E6ED",
            border: "1px solid rgba(0,240,255,0.2)",
          }}
        />
        <div className="flex gap-3 justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm"
            style={{ color: "#8B95A5" }}
          >
            Cancel
          </button>
          <button
            onClick={() => {
              if (name.trim()) createMut.mutate({ name: name.trim(), type, content });
            }}
            disabled={!name.trim() || createMut.isPending}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-40"
            style={{ background: "#00F0FF", color: "#0B1120" }}
          >
            {createMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/*  Main Component                                                     */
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
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [isEditingContent, setIsEditingContent] = useState(false);
  const [editContentValue, setEditContentValue] = useState("");

  const utils = trpc.useUtils();

  const detectMut = trpc.seo.detectOrphans.useMutation({
    onSuccess: (data) => setAnalysis(data),
  });

  const detectFromListMut = trpc.seo.detectOrphansFromList.useMutation({
    onSuccess: (data) => setAnalysis(data),
  });

  const updateStatsMut = trpc.seo.updateSitemapProjectStats.useMutation({
    onSuccess: () => utils.seo.listSitemapProjects.invalidate(),
  });

  const updateContentMut = trpc.seo.updateSitemapProject.useMutation({
    onSuccess: () => {
      utils.seo.listSitemapProjects.invalidate();
      setIsEditingContent(false);
      toast.success("Project updated");
    },
    onError: (e) => toast.error(e.message),
  });

  const isPending = detectMut.isPending || detectFromListMut.isPending;
  const isError = detectMut.isError || detectFromListMut.isError;
  const errorMessage = detectMut.error?.message || detectFromListMut.error?.message;

  /* ── Current input content for saving ──────────────────────────── */
  const currentContent = inputMode === "sitemap" ? sitemapUrl.trim() : urlListText.trim();
  const currentType: "sitemap_url" | "url_list" = inputMode === "sitemap" ? "sitemap_url" : "url_list";

  /* ── Load a saved project into the form ────────────────────────── */
  const handleLoadProject = (project: SitemapProject) => {
    setActiveProjectId(project.id);
    setAnalysis(null);
    setExpandedRow(null);
    setIsEditingContent(false);
    if (project.type === "sitemap_url") {
      setInputMode("sitemap");
      setSitemapUrl(project.content);
    } else {
      setInputMode("urls");
      setUrlListText(project.content);
    }
  };

  /* ── Scan ───────────────────────────────────────────────────────── */
  const handleScan = () => {
    setAnalysis(null);
    setExpandedRow(null);
    setFilterSeverity("all");
    setSearchQuery("");

    if (inputMode === "sitemap") {
      if (!sitemapUrl.trim()) return;
      detectMut.mutate(
        { sitemapUrl: sitemapUrl.trim() },
        {
          onSuccess: (data) => {
            if (activeProjectId) {
              updateStatsMut.mutate({
                id: activeProjectId,
                orphanCount: data.orphanCount,
                weakCount: data.weakCount,
                totalPages: data.totalPages,
              });
            }
          },
        }
      );
    } else {
      if (!urlListText.trim()) return;
      detectFromListMut.mutate(
        { urls: urlListText.trim() },
        {
          onSuccess: (data) => {
            if (activeProjectId) {
              updateStatsMut.mutate({
                id: activeProjectId,
                orphanCount: data.orphanCount,
                weakCount: data.weakCount,
                totalPages: data.totalPages,
              });
            }
          },
        }
      );
    }
  };

  /* ── Save edited content back to project ───────────────────────── */
  const handleSaveEditedContent = () => {
    if (!activeProjectId) return;
    updateContentMut.mutate({
      id: activeProjectId,
      content: editContentValue,
      type: currentType,
    });
    // Also update the live form
    if (currentType === "sitemap_url") {
      setSitemapUrl(editContentValue);
    } else {
      setUrlListText(editContentValue);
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
        <main className="flex flex-1 overflow-hidden" style={{ height: "calc(100vh - 64px)" }}>

          {/* ── Left: Saved Projects Panel ────────────────────────── */}
          <ProjectPanel activeProjectId={activeProjectId} onLoad={handleLoadProject} />

          {/* ── Right: Scan area ──────────────────────────────────── */}
          <div className="flex-1 overflow-y-auto px-6 pb-8 pt-0">
            {/* Page header */}
            <div className="mb-6 pt-6">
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
              {/* Active project indicator */}
              {activeProjectId && (
                <div
                  className="flex items-center justify-between mb-4 px-3 py-2 rounded-lg"
                  style={{ background: "rgba(0,240,255,0.06)", border: "1px solid rgba(0,240,255,0.12)" }}
                >
                  <div className="flex items-center gap-2">
                    <FolderOpen size={14} style={{ color: "#00F0FF" }} />
                    <span className="text-xs font-medium" style={{ color: "#00F0FF" }}>
                      Project loaded
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Edit content button */}
                    {!isEditingContent ? (
                      <button
                        onClick={() => {
                          setEditContentValue(currentContent);
                          setIsEditingContent(true);
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors"
                        style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}
                      >
                        <Pencil size={11} />
                        Edit URLs
                      </button>
                    ) : (
                      <button
                        onClick={() => setIsEditingContent(false)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs"
                        style={{ color: "#8B95A5" }}
                      >
                        <X size={11} />
                        Cancel Edit
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setActiveProjectId(null);
                        setSitemapUrl("");
                        setUrlListText("");
                        setAnalysis(null);
                        setIsEditingContent(false);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs"
                      style={{ color: "#8B95A5" }}
                    >
                      <X size={11} />
                      Clear
                    </button>
                  </div>
                </div>
              )}

              {/* Edit content panel */}
              {isEditingContent && activeProjectId && (
                <div
                  className="mb-5 rounded-lg p-4"
                  style={{ background: "#0B1120", border: "1px solid rgba(0,240,255,0.15)" }}
                >
                  <p className="text-xs font-semibold mb-2" style={{ color: "#8B95A5" }}>
                    {currentType === "sitemap_url" ? "Edit Sitemap URL" : "Edit URL List"}
                  </p>
                  {currentType === "sitemap_url" ? (
                    <input
                      type="text"
                      value={editContentValue}
                      onChange={(e) => setEditContentValue(e.target.value)}
                      className="w-full rounded-lg px-4 py-2.5 text-sm font-mono focus:outline-none mb-3"
                      style={{
                        background: "#111A2E",
                        color: "#E0E6ED",
                        border: "1px solid rgba(0,240,255,0.15)",
                      }}
                    />
                  ) : (
                    <textarea
                      value={editContentValue}
                      onChange={(e) => setEditContentValue(e.target.value)}
                      rows={6}
                      className="w-full rounded-lg px-4 py-3 text-sm font-mono focus:outline-none resize-y mb-3"
                      style={{
                        background: "#111A2E",
                        color: "#E0E6ED",
                        border: "1px solid rgba(0,240,255,0.15)",
                      }}
                    />
                  )}
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleSaveEditedContent}
                      disabled={!editContentValue.trim() || updateContentMut.isPending}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-40"
                      style={{ background: "#00F0FF", color: "#0B1120" }}
                    >
                      {updateContentMut.isPending ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Save size={14} />
                      )}
                      Save Changes
                    </button>
                    <p className="text-xs" style={{ color: "#4B5563" }}>
                      Changes are saved to the project and applied to the next scan.
                    </p>
                  </div>
                </div>
              )}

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
                    style={{ background: "#00F0FF", color: "#0B1120" }}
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
                    style={{ background: "#00F0FF", color: "#0B1120" }}
                  >
                    {isPending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                    Scan for Orphans
                  </button>
                </>
              )}

              {/* Save / Re-scan row */}
              <div className="flex items-center justify-between mt-4">
                <p className="text-xs" style={{ color: "#4B5563" }}>
                  This tool crawls every page to extract internal links. Large sites (200+ pages) may take several minutes.
                </p>
                <div className="flex items-center gap-2">
                  {/* Save as project button — shown when there's content and no active project */}
                  {!activeProjectId && currentContent && !isPending && (
                    <button
                      onClick={() => setShowSaveModal(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                      style={{
                        background: "rgba(0,240,255,0.08)",
                        color: "#00F0FF",
                        border: "1px solid rgba(0,240,255,0.2)",
                      }}
                    >
                      <Plus size={12} />
                      Save as Project
                    </button>
                  )}
                  {/* Re-scan button for active projects */}
                  {activeProjectId && !isPending && (
                    <button
                      onClick={handleScan}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                      style={{
                        background: "rgba(0,240,255,0.08)",
                        color: "#00F0FF",
                        border: "1px solid rgba(0,240,255,0.2)",
                      }}
                    >
                      <RefreshCw size={12} />
                      Re-scan
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Loading state */}
            {isPending && (
              <div
                className="rounded-xl p-10 flex flex-col items-center gap-4 mb-6"
                style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.08)" }}
              >
                <Loader2 size={36} className="animate-spin" style={{ color: "#00F0FF" }} />
                <div className="text-center">
                  <p className="text-sm font-medium" style={{ color: "#E0E6ED" }}>
                    Crawling pages and building link graph…
                  </p>
                  <p className="text-xs mt-1" style={{ color: "#8B95A5" }}>
                    This may take a minute for large sites.
                  </p>
                </div>
              </div>
            )}

            {/* Error state */}
            {isError && !isPending && (
              <div
                className="rounded-xl p-5 mb-6 flex items-start gap-3"
                style={{ background: "rgba(255,107,107,0.08)", border: "1px solid rgba(255,107,107,0.2)" }}
              >
                <XCircle size={18} style={{ color: "#FF6B6B", flexShrink: 0, marginTop: 2 }} />
                <div>
                  <p className="text-sm font-medium" style={{ color: "#FF6B6B" }}>
                    Scan failed
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: "#FF6B6B", opacity: 0.8 }}>
                    {errorMessage}
                  </p>
                </div>
              </div>
            )}

            {/* Results */}
            {analysis && !isPending && (
              <>
                {/* Summary cards */}
                <div className="grid grid-cols-4 gap-4 mb-6">
                  {[
                    { label: "Total Pages", value: analysis.totalPages, color: "#E0E6ED" },
                    { label: "Orphan Pages", value: analysis.orphanCount, color: "#FF6B6B" },
                    { label: "Weak Pages", value: analysis.weakCount, color: "#FFB84D" },
                    { label: "Healthy Pages", value: analysis.healthyCount, color: "#00E5A0" },
                  ].map((card) => (
                    <div
                      key={card.label}
                      className="rounded-xl px-5 py-4"
                      style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.07)" }}
                    >
                      <p className="text-xs uppercase tracking-wide mb-1" style={{ color: "#8B95A5" }}>
                        {card.label}
                      </p>
                      <p className="text-2xl font-bold" style={{ color: card.color }}>
                        {card.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Filter + search bar */}
                <div className="flex items-center gap-3 mb-4 flex-wrap">
                  {(["all", "orphan", "weak", "healthy"] as const).map((sev) => (
                    <button
                      key={sev}
                      onClick={() => setFilterSeverity(sev)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                      style={{
                        background:
                          filterSeverity === sev
                            ? sev === "all"
                              ? "rgba(0,240,255,0.15)"
                              : SEVERITY_CONFIG[sev as OrphanSeverity]?.bg ?? "rgba(0,240,255,0.15)"
                            : "rgba(139,149,165,0.06)",
                        color:
                          filterSeverity === sev
                            ? sev === "all"
                              ? "#00F0FF"
                              : SEVERITY_CONFIG[sev as OrphanSeverity]?.color ?? "#00F0FF"
                            : "#8B95A5",
                        border: `1px solid ${filterSeverity === sev ? "rgba(0,240,255,0.2)" : "transparent"}`,
                      }}
                    >
                      {sev === "all" ? "All" : SEVERITY_CONFIG[sev].label}
                      {sev !== "all" && (
                        <span className="ml-1.5 opacity-70">
                          {sev === "orphan"
                            ? analysis.orphanCount
                            : sev === "weak"
                            ? analysis.weakCount
                            : analysis.healthyCount}
                        </span>
                      )}
                    </button>
                  ))}
                  <div className="flex-1" />
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2"
                      style={{ color: "#64748B" }}
                    />
                    <input
                      type="text"
                      placeholder="Filter URLs…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-4 py-1.5 rounded-lg text-xs focus:outline-none"
                      style={{
                        background: "#111A2E",
                        color: "#E0E6ED",
                        border: "1px solid rgba(0,240,255,0.12)",
                        width: 200,
                      }}
                    />
                  </div>
                </div>

                {/* Results table */}
                <div
                  className="rounded-xl overflow-hidden"
                  style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.07)" }}
                >
                  <table className="w-full border-collapse">
                    <thead>
                      <tr style={{ borderBottom: "1px solid rgba(0,240,255,0.07)" }}>
                        <th
                          className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide cursor-pointer select-none"
                          style={{ color: "#8B95A5" }}
                          onClick={() => handleSort("url")}
                        >
                          URL <SortIcon field="url" />
                        </th>
                        <th
                          className="px-5 py-3 text-xs font-semibold uppercase tracking-wide cursor-pointer select-none text-center"
                          style={{ color: "#8B95A5", width: 130 }}
                          onClick={() => handleSort("inbound")}
                        >
                          Inbound <SortIcon field="inbound" />
                        </th>
                        <th
                          className="px-5 py-3 text-xs font-semibold uppercase tracking-wide cursor-pointer select-none text-center"
                          style={{ color: "#8B95A5", width: 130 }}
                          onClick={() => handleSort("outbound")}
                        >
                          Outbound <SortIcon field="outbound" />
                        </th>
                        <th
                          className="px-5 py-3 text-xs font-semibold uppercase tracking-wide cursor-pointer select-none text-center"
                          style={{ color: "#8B95A5", width: 130 }}
                          onClick={() => handleSort("severity")}
                        >
                          Status <SortIcon field="severity" />
                        </th>
                        <th className="px-5 py-3" style={{ width: 60 }} />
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
                                style={{ borderBottom: "1px solid rgba(0,240,255,0.05)" }}
                                onClick={() => setExpandedRow(isExpanded ? null : idx)}
                              >
                                <div className="flex items-center">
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
                                  <div className="px-5 py-3 text-center" style={{ width: 130 }}>
                                    <span className="text-sm" style={{ color: "#E0E6ED" }}>
                                      {page.outboundInternalCount}
                                    </span>
                                  </div>
                                  <div className="px-5 py-3 text-center" style={{ width: 130 }}>
                                    <span
                                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
                                      style={{ background: cfg.bg, color: cfg.color }}
                                    >
                                      <SeverityIcon size={12} />
                                      {cfg.label}
                                    </span>
                                  </div>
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
                                                <ArrowUpRight
                                                  size={10}
                                                  style={{ color: "#00F0FF", flexShrink: 0 }}
                                                />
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

                {/* Timing + save row */}
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-xs" style={{ color: "#64748B" }}>
                    Scan completed at {new Date(analysis.completedAt).toLocaleString()} — {analysis.crawledPages} pages crawled
                  </p>
                  {!activeProjectId && currentContent && (
                    <button
                      onClick={() => setShowSaveModal(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                      style={{
                        background: "rgba(0,240,255,0.08)",
                        color: "#00F0FF",
                        border: "1px solid rgba(0,240,255,0.2)",
                      }}
                    >
                      <Save size={12} />
                      Save as Project
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Save Project Modal */}
      {showSaveModal && (
        <SaveProjectModal
          type={currentType}
          content={currentContent}
          onSave={(id, name) => {
            setActiveProjectId(id);
            setShowSaveModal(false);
          }}
          onClose={() => setShowSaveModal(false)}
        />
      )}
    </div>
  );
}
