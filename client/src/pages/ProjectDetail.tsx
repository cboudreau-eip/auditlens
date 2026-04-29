import { useState } from "react";
import { useSnapshot } from "@/contexts/SnapshotContext";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useParams, useLocation, Link } from "wouter";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import {
  FolderOpen, Plus, Pencil, Trash2, Globe, List, ArrowLeft,
  Loader2, ChevronRight, Search, Layers, Unlink, Copy, ExternalLink,
  History, Eye, X, BarChart3, FileSearch, AlignLeft, Gauge,
} from "lucide-react";

type Sitemap = {
  id: number;
  projectId: number;
  name: string;
  type: "sitemap_url" | "url_list";
  content: string;
  createdAt: string | Date;
  updatedAt: string | Date;
};

import { EyeOff, RotateCcw } from "lucide-react";

/* ── Ignored URLs Panel ── */
function IgnoredUrlsPanel({ projectId }: { projectId: number }) {
  const [scanTypeFilter, setScanTypeFilter] = useState<string>("thin_content");
  const { data: ignoredUrls, isLoading, refetch } = trpc.ignored.list.useQuery(
    { projectId, scanType: scanTypeFilter },
    { enabled: !!projectId }
  );
  const removeMut = trpc.ignored.remove.useMutation({
    onSuccess: () => { refetch(); toast.success("URL unignored"); },
    onError: (e: any) => toast.error(e.message),
  });
  const bulkRemoveMut = trpc.ignored.bulkRemove.useMutation({
    onSuccess: () => { refetch(); toast.success("URLs unignored"); },
    onError: (e: any) => toast.error(e.message),
  });

  const SCAN_TYPES = [
    { value: "thin_content", label: "Thin Content" },
    { value: "orphan_scan", label: "Orphan Scan" },
    { value: "bulk_audit", label: "Bulk Audit" },
    { value: "site_audit", label: "Site Audit" },
  ];

  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: "#94A3B8" }}>
          <EyeOff size={15} style={{ color: "#F97316" }} />
          Ignored URLs ({ignoredUrls?.length ?? 0})
        </h2>
        <div className="flex items-center gap-2">
          {SCAN_TYPES.map((t) => (
            <button
              key={t.value}
              onClick={() => setScanTypeFilter(t.value)}
              className="px-3 py-1 rounded-lg text-[11px] font-medium transition-all"
              style={{
                background: scanTypeFilter === t.value ? "rgba(249,115,22,0.12)" : "rgba(249,115,22,0.03)",
                color: scanTypeFilter === t.value ? "#F97316" : "#64748B",
                border: `1px solid ${scanTypeFilter === t.value ? "rgba(249,115,22,0.25)" : "rgba(249,115,22,0.06)"}`,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-6">
          <Loader2 size={16} className="animate-spin" style={{ color: "#F97316" }} />
        </div>
      )}

      {!isLoading && (!ignoredUrls || ignoredUrls.length === 0) && (
        <div
          className="flex flex-col items-center justify-center py-8 rounded-2xl"
          style={{ border: "1px dashed rgba(249,115,22,0.12)", background: "rgba(249,115,22,0.02)" }}
        >
          <EyeOff size={24} style={{ color: "#1E293B" }} className="mb-2" />
          <p className="text-xs" style={{ color: "#475569" }}>
            No ignored URLs for this scan type.
          </p>
        </div>
      )}

      {!isLoading && ignoredUrls && ignoredUrls.length > 0 && (
        <div>
          {/* Bulk unignore */}
          <div className="flex justify-end mb-2">
            <button
              onClick={() => {
                const ids = ignoredUrls.map((u: any) => u.id);
                bulkRemoveMut.mutate({ ids });
              }}
              disabled={bulkRemoveMut.isPending}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              style={{ background: "rgba(249,115,22,0.08)", color: "#F97316", border: "1px solid rgba(249,115,22,0.15)" }}
            >
              <RotateCcw size={12} />
              Unignore All ({ignoredUrls.length})
            </button>
          </div>
          <div className="space-y-1.5 max-h-[300px] overflow-y-auto rounded-xl p-3" style={{ background: "#111A2E", border: "1px solid rgba(249,115,22,0.08)" }}>
            {ignoredUrls.map((item: any) => (
              <div
                key={item.id}
                className="group flex items-center gap-3 rounded-lg px-3 py-2 transition-all hover:bg-white/[0.02]"
              >
                <EyeOff size={12} style={{ color: "#F97316" }} className="flex-shrink-0 opacity-50" />
                <span className="text-xs truncate flex-1 font-mono" style={{ color: "#94A3B8" }}>
                  {item.url}
                </span>
                {item.reason && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: "rgba(249,115,22,0.08)", color: "#F97316" }}>
                    {item.reason}
                  </span>
                )}
                <span className="text-[10px] flex-shrink-0" style={{ color: "#475569" }}>
                  {new Date(item.createdAt).toLocaleDateString()}
                </span>
                <button
                  onClick={() => removeMut.mutate({ id: item.id })}
                  disabled={removeMut.isPending}
                  className="opacity-0 group-hover:opacity-100 flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-all"
                  style={{ background: "rgba(0,240,255,0.08)", color: "#00F0FF" }}
                  title="Unignore this URL"
                >
                  <RotateCcw size={10} /> Unignore
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  const { data: project, isLoading: loadingProject } = trpc.project.get.useQuery({ id: projectId });
  const { data: sitemaps, isLoading: loadingSitemaps } = trpc.project.listSitemaps.useQuery({ projectId });

  /* ── Add sitemap dialog ── */
  const [showAdd, setShowAdd] = useState(false);
  const [addName, setAddName] = useState("");
  const [addType, setAddType] = useState<"sitemap_url" | "url_list">("sitemap_url");
  const [addContent, setAddContent] = useState("");
  const createSitemapMut = trpc.project.createSitemap.useMutation({
    onSuccess: () => {
      utils.project.listSitemaps.invalidate({ projectId });
      setShowAdd(false);
      setAddName("");
      setAddContent("");
      toast.success("Sitemap added");
    },
    onError: (e) => toast.error(e.message),
  });

  /* ── Edit sitemap state ── */
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editType, setEditType] = useState<"sitemap_url" | "url_list">("sitemap_url");
  const updateSitemapMut = trpc.project.updateSitemap.useMutation({
    onSuccess: () => {
      utils.project.listSitemaps.invalidate({ projectId });
      setEditingId(null);
      toast.success("Sitemap updated");
    },
    onError: (e) => toast.error(e.message),
  });

  /* ── Delete sitemap ── */
  const [deletingSitemapId, setDeletingSitemapId] = useState<number | null>(null);
  const deleteSitemapMut = trpc.project.deleteSitemap.useMutation({
    onSuccess: () => {
      utils.project.listSitemaps.invalidate({ projectId });
      setDeletingSitemapId(null);
      toast.success("Sitemap deleted");
    },
    onError: (e) => toast.error(e.message),
  });

  /* ── Edit project description ── */
  const [editingDesc, setEditingDesc] = useState(false);
  const [descVal, setDescVal] = useState("");
  const updateProjectMut = trpc.project.update.useMutation({
    onSuccess: () => {
      utils.project.get.invalidate({ id: projectId });
      setEditingDesc(false);
      toast.success("Updated");
    },
    onError: (e) => toast.error(e.message),
  });

  const startEditSitemap = (s: Sitemap) => {
    setEditingId(s.id);
    setEditName(s.name);
    setEditContent(s.content);
    setEditType(s.type);
  };

  const { loadSnapshot } = useSnapshot();

  /* Scan type → route mapping for "View Full Results" */
  const SCAN_TYPE_ROUTES: Record<string, string> = {
    site_audit: "/audit",
    bulk_audit: "/bulk-audit",
    orphan_scan: "/orphan-pages/scan",
    thin_content: "/thin-content",
  };

  /* ── Scan history ── */
  const { data: snapshots, isLoading: loadingSnapshots, refetch: refetchSnapshots } = trpc.scans.list.useQuery({ projectId });
  const deleteSnapshotMut = trpc.scans.delete.useMutation({
    onSuccess: () => {
      refetchSnapshots();
      toast.success("Snapshot deleted");
    },
    onError: (e) => toast.error(e.message),
  });
  const [viewingSnapshot, setViewingSnapshot] = useState<{ id: number; label: string; scanType: string; summary: string; createdAt: string | Date } | null>(null);
  const [deletingSnapshotId, setDeletingSnapshotId] = useState<number | null>(null);

  const SCAN_TYPE_LABELS: Record<string, { label: string; icon: any; color: string }> = {
    site_audit:    { label: "Site Audit",    icon: Gauge,       color: "#00F0FF" },
    bulk_audit:    { label: "Bulk Audit",    icon: Layers,      color: "#34D399" },
    orphan_scan:   { label: "Orphan Scan",   icon: Unlink,      color: "#FBBF24" },
    thin_content:  { label: "Thin Content",  icon: AlignLeft,   color: "#A78BFA" },
    redirect_check:{ label: "Redirect Check",icon: Search,      color: "#F97316" },
    duplicate_scan:{ label: "Duplicates",    icon: Copy,        color: "#EC4899" },
  };

  /* ── Quick-launch tools ── */
  const tools = [
    { label: "Bulk Audit", icon: Layers, path: "/bulk-audit" },
    { label: "Orphan Pages", icon: Unlink, path: "/orphan-pages/scan" },
    { label: "Duplicates", icon: Copy, path: "/duplicates" },
  ];

  if (loadingProject) {
    return (
      <div className="min-h-screen" style={{ background: "#0B1120" }}>
        <Sidebar />
        <div className="ml-[220px] min-h-screen flex flex-col">
          <TopBar />
          <main className="flex items-center justify-center py-20">
            <Loader2 size={28} className="animate-spin" style={{ color: "#00F0FF" }} />
          </main>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen" style={{ background: "#0B1120" }}>
        <Sidebar />
        <div className="ml-[220px] min-h-screen flex flex-col">
          <TopBar />
          <main className="flex flex-col items-center justify-center py-20">
            <p className="text-sm mb-4" style={{ color: "#64748B" }}>Project not found.</p>
            <Link href="/projects">
              <div className="flex items-center gap-2 text-sm cursor-pointer" style={{ color: "#00F0FF" }}>
                <ArrowLeft size={14} /> Back to Projects
              </div>
            </Link>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 mb-4">
            <Link href="/projects">
              <span className="text-xs cursor-pointer hover:underline" style={{ color: "#64748B" }}>Projects</span>
            </Link>
            <ChevronRight size={12} style={{ color: "#374151" }} />
            <span className="text-xs font-medium" style={{ color: "#94A3B8" }}>{project.name}</span>
          </div>

          {/* Project header */}
          <div className="flex items-start justify-between mb-6">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <FolderOpen size={22} style={{ color: "#00F0FF" }} />
                <h1 className="text-xl font-bold" style={{ color: "#E0E6ED" }}>{project.name}</h1>
              </div>
              {editingDesc ? (
                <div className="flex items-center gap-2 mt-2 ml-9">
                  <input
                    value={descVal}
                    onChange={(e) => setDescVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") updateProjectMut.mutate({ id: projectId, description: descVal.trim() || null });
                      if (e.key === "Escape") setEditingDesc(false);
                    }}
                    autoFocus
                    className="flex-1 px-3 py-1.5 rounded-lg text-xs outline-none max-w-md"
                    style={{ background: "#0B1120", color: "#94A3B8", border: "1px solid rgba(0,240,255,0.15)" }}
                    placeholder="Add a description..."
                  />
                  <button
                    onClick={() => updateProjectMut.mutate({ id: projectId, description: descVal.trim() || null })}
                    className="text-xs px-2 py-1 rounded"
                    style={{ color: "#00F0FF" }}
                  >
                    Save
                  </button>
                  <button onClick={() => setEditingDesc(false)} className="text-xs px-2 py-1 rounded" style={{ color: "#64748B" }}>
                    Cancel
                  </button>
                </div>
              ) : (
                <p
                  className="text-xs ml-9 cursor-pointer hover:underline"
                  style={{ color: "#64748B" }}
                  onClick={() => { setEditingDesc(true); setDescVal(project.description ?? ""); }}
                >
                  {project.description || "Click to add a description..."}
                </p>
              )}
            </div>
            <button
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
              style={{ background: "#00F0FF", color: "#0B1120" }}
            >
              <Plus size={15} />
              Add Sitemap
            </button>
          </div>

          {/* Sitemaps list */}
          <div className="mb-8">
            <h2 className="text-sm font-semibold mb-4" style={{ color: "#94A3B8" }}>
              Sitemaps ({sitemaps?.length ?? 0})
            </h2>

            {loadingSitemaps && (
              <div className="flex items-center justify-center py-10">
                <Loader2 size={20} className="animate-spin" style={{ color: "#00F0FF" }} />
              </div>
            )}

            {!loadingSitemaps && sitemaps && sitemaps.length === 0 && (
              <div
                className="flex flex-col items-center justify-center py-12 rounded-2xl"
                style={{ border: "1px dashed rgba(0,240,255,0.1)", background: "rgba(0,240,255,0.02)" }}
              >
                <Globe size={32} style={{ color: "#1E293B" }} className="mb-3" />
                <p className="text-xs mb-4" style={{ color: "#475569" }}>
                  No sitemaps yet. Add a sitemap URL or URL list to get started.
                </p>
                <button
                  onClick={() => setShowAdd(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all hover:brightness-110"
                  style={{ background: "#00F0FF", color: "#0B1120" }}
                >
                  <Plus size={14} />
                  Add Sitemap
                </button>
              </div>
            )}

            {!loadingSitemaps && sitemaps && sitemaps.length > 0 && (
              <div className="space-y-3">
                {sitemaps.map((sitemap) => (
                  <div
                    key={sitemap.id}
                    className="group rounded-xl p-4 transition-all"
                    style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.06)" }}
                  >
                    {editingId === sitemap.id ? (
                      /* ── Edit mode ── */
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="flex-1 px-3 py-2 rounded-lg text-sm outline-none"
                            style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.15)" }}
                            placeholder="Sitemap name"
                          />
                          <div className="flex gap-1">
                            {(["sitemap_url", "url_list"] as const).map((t) => (
                              <button
                                key={t}
                                onClick={() => setEditType(t)}
                                className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                                style={{
                                  background: editType === t ? "rgba(0,240,255,0.12)" : "transparent",
                                  color: editType === t ? "#00F0FF" : "#64748B",
                                  border: `1px solid ${editType === t ? "rgba(0,240,255,0.2)" : "transparent"}`,
                                }}
                              >
                                {t === "sitemap_url" ? "URL" : "List"}
                              </button>
                            ))}
                          </div>
                        </div>
                        {editType === "sitemap_url" ? (
                          <input
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                            style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.1)" }}
                            placeholder="https://example.com/sitemap.xml"
                          />
                        ) : (
                          <textarea
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            rows={5}
                            className="w-full px-3 py-2 rounded-lg text-sm outline-none resize-none font-mono"
                            style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.1)" }}
                            placeholder="https://example.com/page1&#10;https://example.com/page2"
                          />
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              if (!editName.trim() || !editContent.trim()) return toast.error("Name and content required");
                              updateSitemapMut.mutate({ id: sitemap.id, name: editName.trim(), content: editContent.trim(), type: editType });
                            }}
                            disabled={updateSitemapMut.isPending}
                            className="flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40 transition-all hover:brightness-110"
                            style={{ background: "#00F0FF", color: "#0B1120" }}
                          >
                            {updateSitemapMut.isPending && <Loader2 size={12} className="animate-spin" />}
                            Save
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg text-xs"
                            style={{ color: "#64748B" }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* ── Display mode ── */
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {sitemap.type === "sitemap_url" ? (
                            <Globe size={16} style={{ color: "#00F0FF" }} className="shrink-0" />
                          ) : (
                            <List size={16} style={{ color: "#A78BFA" }} className="shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate" style={{ color: "#E0E6ED" }}>
                              {sitemap.name}
                            </p>
                            <p className="text-[11px] truncate mt-0.5" style={{ color: "#475569" }}>
                              {sitemap.type === "sitemap_url"
                                ? sitemap.content
                                : `${sitemap.content.split("\n").filter(Boolean).length} URLs`}
                            </p>
                          </div>
                        </div>

                        {/* Quick-launch + actions */}
                        <div className="flex items-center gap-2 shrink-0">
                          {/* Quick-launch tool buttons */}
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {tools.map((tool) => (
                              <Link
                                key={tool.path}
                                href={`${tool.path}?projectSitemapId=${sitemap.id}`}
                              >
                                <div
                                  className="p-1.5 rounded-lg transition-colors hover:bg-white/5 cursor-pointer"
                                  title={`Run ${tool.label}`}
                                >
                                  <tool.icon size={13} style={{ color: "#00F0FF" }} />
                                </div>
                              </Link>
                            ))}
                          </div>

                          {/* Edit / Delete */}
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity ml-2">
                            <button
                              onClick={() => startEditSitemap(sitemap as Sitemap)}
                              className="p-1.5 rounded-lg transition-colors hover:bg-white/5"
                              title="Edit"
                            >
                              <Pencil size={13} style={{ color: "#64748B" }} />
                            </button>
                            <button
                              onClick={() => setDeletingSitemapId(sitemap.id)}
                              className="p-1.5 rounded-lg transition-colors hover:bg-red-500/10"
                              title="Delete"
                            >
                              <Trash2 size={13} style={{ color: "#EF4444" }} />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Scan History */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: "#94A3B8" }}>
                <History size={15} style={{ color: "#A78BFA" }} />
                Saved Scan Snapshots ({snapshots?.length ?? 0})
              </h2>
            </div>

            {loadingSnapshots && (
              <div className="flex items-center justify-center py-8">
                <Loader2 size={18} className="animate-spin" style={{ color: "#A78BFA" }} />
              </div>
            )}

            {!loadingSnapshots && (!snapshots || snapshots.length === 0) && (
              <div
                className="flex flex-col items-center justify-center py-10 rounded-2xl"
                style={{ border: "1px dashed rgba(167,139,250,0.15)", background: "rgba(167,139,250,0.02)" }}
              >
                <History size={28} style={{ color: "#1E293B" }} className="mb-3" />
                <p className="text-xs" style={{ color: "#475569" }}>
                  No saved snapshots yet. Run a scan and click &ldquo;Save Snapshot&rdquo; to save results here.
                </p>
              </div>
            )}

            {!loadingSnapshots && snapshots && snapshots.length > 0 && (
              <div className="space-y-2">
                {snapshots.map((snap) => {
                  const cfg = SCAN_TYPE_LABELS[snap.scanType] ?? { label: snap.scanType, icon: FileSearch, color: "#94A3B8" };
                  const Icon = cfg.icon;
                  let summaryObj: Record<string, unknown> = {};
                  try { summaryObj = JSON.parse(snap.summary); } catch {}
                  return (
                    <div
                      key={snap.id}
                      className="group flex items-center gap-4 rounded-xl px-4 py-3 transition-all"
                      style={{ background: "#111A2E", border: "1px solid rgba(167,139,250,0.08)" }}
                    >
                      {/* Icon + type */}
                      <div
                        className="flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0"
                        style={{ background: `${cfg.color}15` }}
                      >
                        <Icon size={15} style={{ color: cfg.color }} />
                      </div>

                      {/* Label + meta */}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate" style={{ color: "#E0E6ED" }}>{snap.label}</div>
                        <div className="flex items-center gap-3 mt-0.5">
                          <span className="text-[11px] font-medium" style={{ color: cfg.color }}>{cfg.label}</span>
                          <span className="text-[11px]" style={{ color: "#475569" }}>
                            {new Date(snap.createdAt).toLocaleString()}
                          </span>
                          {summaryObj.totalPages !== undefined && (
                            <span className="text-[11px]" style={{ color: "#64748B" }}>
                              {String(summaryObj.totalPages)} pages
                            </span>
                          )}
                          {summaryObj.overallScore !== undefined && (
                            <span className="text-[11px] font-bold" style={{ color: "#34D399" }}>
                              Score: {String(summaryObj.overallScore)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => setViewingSnapshot(snap as any)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all"
                          style={{ background: "rgba(0,240,255,0.08)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.15)" }}
                        >
                          <Eye size={12} /> View
                        </button>
                        <button
                          onClick={() => setDeletingSnapshotId(snap.id)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all"
                          style={{ background: "rgba(239,68,68,0.08)", color: "#EF4444", border: "1px solid rgba(239,68,68,0.15)" }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Ignored URLs */}
          <IgnoredUrlsPanel projectId={projectId} />

          {/* Add sitemap modal */}
          {showAdd && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              style={{ background: "rgba(0,0,0,0.7)" }}
              onClick={() => setShowAdd(false)}
            >
              <div
                className="w-full max-w-lg rounded-2xl p-6"
                style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.1)" }}
                onClick={(e) => e.stopPropagation()}
              >
                <h2 className="text-lg font-bold mb-4" style={{ color: "#E0E6ED" }}>Add Sitemap</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: "#94A3B8" }}>Name *</label>
                    <input
                      value={addName}
                      onChange={(e) => setAddName(e.target.value)}
                      placeholder="e.g., Main Sitemap"
                      className="w-full px-4 py-2.5 rounded-xl text-sm outline-none"
                      style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.1)" }}
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: "#94A3B8" }}>Type</label>
                    <div className="flex gap-2">
                      {(["sitemap_url", "url_list"] as const).map((t) => (
                        <button
                          key={t}
                          onClick={() => setAddType(t)}
                          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                          style={{
                            background: addType === t ? "rgba(0,240,255,0.1)" : "rgba(0,240,255,0.02)",
                            color: addType === t ? "#00F0FF" : "#64748B",
                            border: `1px solid ${addType === t ? "rgba(0,240,255,0.2)" : "rgba(0,240,255,0.06)"}`,
                          }}
                        >
                          {t === "sitemap_url" ? <Globe size={14} /> : <List size={14} />}
                          {t === "sitemap_url" ? "Sitemap URL" : "URL List"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: "#94A3B8" }}>
                      {addType === "sitemap_url" ? "Sitemap URL *" : "URLs (one per line) *"}
                    </label>
                    {addType === "sitemap_url" ? (
                      <input
                        value={addContent}
                        onChange={(e) => setAddContent(e.target.value)}
                        placeholder="https://example.com/sitemap.xml"
                        className="w-full px-4 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.1)" }}
                      />
                    ) : (
                      <textarea
                        value={addContent}
                        onChange={(e) => setAddContent(e.target.value)}
                        placeholder={"https://example.com/page1\nhttps://example.com/page2\nhttps://example.com/page3"}
                        rows={6}
                        className="w-full px-4 py-2.5 rounded-xl text-sm outline-none resize-none font-mono"
                        style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.1)" }}
                      />
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-3 mt-6">
                  <button
                    onClick={() => setShowAdd(false)}
                    className="px-4 py-2 rounded-xl text-sm transition-colors"
                    style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      if (!addName.trim()) return toast.error("Name is required");
                      if (!addContent.trim()) return toast.error("Content is required");
                      createSitemapMut.mutate({
                        projectId,
                        name: addName.trim(),
                        type: addType,
                        content: addContent.trim(),
                      });
                    }}
                    disabled={!addName.trim() || !addContent.trim() || createSitemapMut.isPending}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-40 transition-all hover:brightness-110"
                    style={{ background: "#00F0FF", color: "#0B1120" }}
                  >
                    {createSitemapMut.isPending && <Loader2 size={14} className="animate-spin" />}
                    Add Sitemap
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Delete sitemap confirmation */}
          {deletingSitemapId !== null && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              style={{ background: "rgba(0,0,0,0.7)" }}
              onClick={() => setDeletingSitemapId(null)}
            >
              <div
                className="w-full max-w-sm rounded-2xl p-6"
                style={{ background: "#111A2E", border: "1px solid rgba(239,68,68,0.2)" }}
                onClick={(e) => e.stopPropagation()}
              >
                <h2 className="text-lg font-bold mb-2" style={{ color: "#E0E6ED" }}>Delete Sitemap?</h2>
                <p className="text-sm mb-6" style={{ color: "#64748B" }}>
                  This sitemap will be permanently removed from the project.
                </p>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setDeletingSitemapId(null)}
                    className="px-4 py-2 rounded-xl text-sm transition-colors"
                    style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => deleteSitemapMut.mutate({ id: deletingSitemapId })}
                    disabled={deleteSitemapMut.isPending}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-40 transition-all"
                    style={{ background: "#EF4444", color: "#fff" }}
                  >
                    {deleteSitemapMut.isPending && <Loader2 size={14} className="animate-spin" />}
                    Delete
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* View Snapshot modal */}
      {viewingSnapshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.75)" }}
          onClick={() => setViewingSnapshot(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl p-6 max-h-[80vh] overflow-y-auto"
            style={{ background: "#111A2E", border: "1px solid rgba(167,139,250,0.2)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  {(() => {
                    const cfg = SCAN_TYPE_LABELS[viewingSnapshot.scanType] ?? { label: viewingSnapshot.scanType, icon: FileSearch, color: "#94A3B8" };
                    const Icon = cfg.icon;
                    return (
                      <>
                        <Icon size={15} style={{ color: cfg.color }} />
                        <span className="text-xs font-semibold" style={{ color: cfg.color }}>{cfg.label}</span>
                      </>
                    );
                  })()}
                </div>
                <h2 className="text-base font-bold" style={{ color: "#E0E6ED" }}>{viewingSnapshot.label}</h2>
                <p className="text-xs mt-0.5" style={{ color: "#475569" }}>
                  Saved {new Date(viewingSnapshot.createdAt).toLocaleString()}
                </p>
              </div>
              <button onClick={() => setViewingSnapshot(null)} style={{ color: "#64748B" }}>
                <X size={18} />
              </button>
            </div>

            <div className="rounded-xl p-4" style={{ background: "#0B1120", border: "1px solid rgba(255,255,255,0.06)" }}>
              <h3 className="text-xs uppercase font-semibold mb-3" style={{ color: "#64748B" }}>Summary</h3>
              <div className="grid grid-cols-2 gap-3">
                {Object.entries(JSON.parse(viewingSnapshot.summary)).map(([key, val]) => (
                  <div key={key} className="flex flex-col">
                    <span className="text-[10px] uppercase tracking-wider" style={{ color: "#475569" }}>
                      {key.replace(/([A-Z])/g, " $1").trim()}
                    </span>
                    <span className="text-sm font-semibold mt-0.5" style={{ color: "#E0E6ED" }}>
                      {Array.isArray(val) ? (val as string[]).join(", ") || "—" : String(val ?? "—")}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-5">
              <button
                onClick={() => setViewingSnapshot(null)}
                className="px-4 py-2 rounded-xl text-sm"
                style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}
              >
                Close
              </button>
              {SCAN_TYPE_ROUTES[viewingSnapshot.scanType] && (
                <button
                  onClick={async () => {
                    try {
                      const full = await utils.scans.get.fetch({ id: viewingSnapshot.id });
                      if (full) {
                        loadSnapshot({
                          id: viewingSnapshot.id,
                          scanType: viewingSnapshot.scanType,
                          label: viewingSnapshot.label,
                          createdAt: typeof viewingSnapshot.createdAt === 'string' ? viewingSnapshot.createdAt : viewingSnapshot.createdAt.toISOString(),
                          resultJson: full.resultJson,
                        });
                        setViewingSnapshot(null);
                        navigate(SCAN_TYPE_ROUTES[viewingSnapshot.scanType]);
                      }
                    } catch {
                      toast.error("Failed to load full snapshot");
                    }
                  }}
                  className="px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5"
                  style={{ background: "rgba(0,240,255,0.12)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.25)" }}
                >
                  <ExternalLink size={14} />
                  View Full Results
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Snapshot confirmation */}
      {deletingSnapshotId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.7)" }}
          onClick={() => setDeletingSnapshotId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl p-6"
            style={{ background: "#111A2E", border: "1px solid rgba(239,68,68,0.2)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold mb-2" style={{ color: "#E0E6ED" }}>Delete Snapshot?</h2>
            <p className="text-sm mb-6" style={{ color: "#64748B" }}>
              This snapshot will be permanently deleted and cannot be recovered.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeletingSnapshotId(null)}
                className="px-4 py-2 rounded-xl text-sm transition-colors"
                style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}
              >
                Cancel
              </button>
              <button
                onClick={() => { deleteSnapshotMut.mutate({ id: deletingSnapshotId }); setDeletingSnapshotId(null); }}
                disabled={deleteSnapshotMut.isPending}
                className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-40 transition-all"
                style={{ background: "#EF4444", color: "#fff" }}
              >
                {deleteSnapshotMut.isPending && <Loader2 size={14} className="animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
