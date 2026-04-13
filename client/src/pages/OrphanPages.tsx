/**
 * AuditLens — Orphan Pages Landing Page
 * Shows saved sitemap projects as a card grid.
 * "New Scan" navigates to /orphan-pages/scan.
 * Clicking a project card navigates to /orphan-pages/project/:id.
 */
import { useState } from "react";
import { useLocation } from "wouter";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { trpc } from "@/lib/trpc";
import {
  Unlink,
  Plus,
  FolderOpen,
  Globe,
  FileText,
  Pencil,
  Trash2,
  Check,
  X,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";

/* ------------------------------------------------------------------ */
/*  Types                                                               */
/* ------------------------------------------------------------------ */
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
/*  Helpers                                                             */
/* ------------------------------------------------------------------ */
function formatDate(d: Date | null): string {
  if (!d) return "Never scanned";
  const date = new Date(d);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function HealthBadge({ orphans, total }: { orphans: number | null; total: number | null }) {
  if (total === null || orphans === null) return null;
  const pct = total > 0 ? orphans / total : 0;
  let color = "#00E5A0";
  let label = "Healthy";
  if (pct > 0.2) { color = "#FF6B6B"; label = "Critical"; }
  else if (pct > 0.05) { color = "#FFB84D"; label = "Needs work"; }
  return (
    <span
      className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
      style={{ background: `${color}18`, color }}
    >
      {label}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  ProjectCard                                                         */
/* ------------------------------------------------------------------ */
function ProjectCard({
  project,
  onDelete,
  onRename,
}: {
  project: SitemapProject;
  onDelete: (id: number) => void;
  onRename: (id: number, name: string) => void;
}) {
  const [, navigate] = useLocation();
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState(project.name);

  const commitRename = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (renameVal.trim() && renameVal.trim() !== project.name) {
      onRename(project.id, renameVal.trim());
    }
    setRenaming(false);
  };

  const orphans = project.lastOrphanCount ?? 0;
  const weak = project.lastWeakCount ?? 0;
  const total = project.lastTotalPages ?? 0;
  const healthy = total - orphans - weak;
  const hasResults = project.lastScannedAt !== null;

  return (
    <div
      className="group relative rounded-2xl p-5 cursor-pointer transition-all duration-200 hover:scale-[1.01]"
      style={{
        background: "#111A2E",
        border: "1px solid rgba(0,240,255,0.1)",
        boxShadow: "0 2px 12px rgba(0,0,0,0.3)",
      }}
      onClick={() => !renaming && navigate(`/orphan-pages/project/${project.id}`)}
    >
      {/* Top row: name + actions */}
      <div className="flex items-start justify-between gap-2 mb-3">
        {renaming ? (
          <div className="flex items-center gap-1.5 flex-1" onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              value={renameVal}
              onChange={(e) => setRenameVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename(e);
                if (e.key === "Escape") { setRenaming(false); setRenameVal(project.name); }
              }}
              className="flex-1 text-sm rounded-lg px-3 py-1.5 focus:outline-none"
              style={{ background: "#0B1120", color: "#E0E6ED", border: "1px solid rgba(0,240,255,0.3)" }}
            />
            <button onClick={commitRename} className="p-1.5 rounded-lg" style={{ color: "#00E5A0", background: "rgba(0,229,160,0.1)" }}>
              <Check size={13} />
            </button>
            <button onClick={(e) => { e.stopPropagation(); setRenaming(false); setRenameVal(project.name); }} className="p-1.5 rounded-lg" style={{ color: "#8B95A5" }}>
              <X size={13} />
            </button>
          </div>
        ) : (
          <h3
            className="text-sm font-semibold leading-tight flex-1 truncate"
            style={{ color: "#E0E6ED" }}
            title={project.name}
          >
            {project.name}
          </h3>
        )}

        {/* Action buttons — visible on hover */}
        {!renaming && (
          <div
            className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={(e) => { e.stopPropagation(); setRenaming(true); }}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              title="Rename"
            >
              <Pencil size={13} style={{ color: "#8B95A5" }} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (confirm(`Delete "${project.name}"?`)) onDelete(project.id);
              }}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              title="Delete"
            >
              <Trash2 size={13} style={{ color: "#FF6B6B" }} />
            </button>
          </div>
        )}
      </div>

      {/* Type badge */}
      <div className="flex items-center gap-1.5 mb-4">
        {project.type === "sitemap_url" ? (
          <Globe size={12} style={{ color: "#64748B" }} />
        ) : (
          <FileText size={12} style={{ color: "#64748B" }} />
        )}
        <span className="text-xs" style={{ color: "#64748B" }}>
          {project.type === "sitemap_url" ? "Sitemap URL" : "URL List"}
        </span>
        {hasResults && (
          <>
            <span style={{ color: "#2D3748" }}>·</span>
            <HealthBadge orphans={orphans} total={total} />
          </>
        )}
      </div>

      {/* Stats row */}
      {hasResults ? (
        <div className="grid grid-cols-3 gap-2 mb-4">
          <div
            className="rounded-xl p-3 text-center"
            style={{ background: "rgba(255,107,107,0.08)", border: "1px solid rgba(255,107,107,0.15)" }}
          >
            <div className="flex items-center justify-center gap-1 mb-1">
              <XCircle size={12} style={{ color: "#FF6B6B" }} />
              <span className="text-[10px] font-medium uppercase tracking-wide" style={{ color: "#FF6B6B" }}>Orphans</span>
            </div>
            <p className="text-xl font-bold" style={{ color: "#FF6B6B" }}>{orphans}</p>
          </div>
          <div
            className="rounded-xl p-3 text-center"
            style={{ background: "rgba(255,184,77,0.08)", border: "1px solid rgba(255,184,77,0.15)" }}
          >
            <div className="flex items-center justify-center gap-1 mb-1">
              <AlertTriangle size={12} style={{ color: "#FFB84D" }} />
              <span className="text-[10px] font-medium uppercase tracking-wide" style={{ color: "#FFB84D" }}>Weak</span>
            </div>
            <p className="text-xl font-bold" style={{ color: "#FFB84D" }}>{weak}</p>
          </div>
          <div
            className="rounded-xl p-3 text-center"
            style={{ background: "rgba(0,229,160,0.08)", border: "1px solid rgba(0,229,160,0.15)" }}
          >
            <div className="flex items-center justify-center gap-1 mb-1">
              <CheckCircle2 size={12} style={{ color: "#00E5A0" }} />
              <span className="text-[10px] font-medium uppercase tracking-wide" style={{ color: "#00E5A0" }}>Healthy</span>
            </div>
            <p className="text-xl font-bold" style={{ color: "#00E5A0" }}>{healthy}</p>
          </div>
        </div>
      ) : (
        <div
          className="rounded-xl p-4 mb-4 text-center"
          style={{ background: "rgba(139,149,165,0.05)", border: "1px dashed rgba(139,149,165,0.15)" }}
        >
          <p className="text-xs" style={{ color: "#4B5563" }}>No scan results yet</p>
          <p className="text-[11px] mt-0.5" style={{ color: "#374151" }}>Click to open and run a scan</p>
        </div>
      )}

      {/* Footer: last scanned + open arrow */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Clock size={11} style={{ color: "#4B5563" }} />
          <span className="text-[11px]" style={{ color: "#4B5563" }}>
            {formatDate(project.lastScannedAt)}
          </span>
        </div>
        <div
          className="flex items-center gap-1 text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ color: "#00F0FF" }}
        >
          Open <ArrowRight size={11} />
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/*  OrphanPages — Landing Page                                         */
/* ================================================================== */
export default function OrphanPages() {
  const [, navigate] = useLocation();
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

  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="flex-1 px-8 pb-10 pt-0">

          {/* Page header */}
          <div className="flex items-center justify-between pt-7 mb-8">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                <Unlink size={26} style={{ color: "#00F0FF" }} />
                Orphan Page Detector
              </h1>
              <p className="text-sm mt-1" style={{ color: "#8B95A5" }}>
                Find pages with no internal links pointing to them — invisible to search engines.
              </p>
            </div>
            <button
              onClick={() => navigate("/orphan-pages/scan")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
              style={{ background: "#00F0FF", color: "#0B1120" }}
            >
              <Plus size={16} />
              New Scan
            </button>
          </div>

          {/* Projects grid */}
          {isLoading ? (
            <div className="flex items-center justify-center py-24">
              <Loader2 size={28} className="animate-spin" style={{ color: "#00F0FF" }} />
            </div>
          ) : projects.length === 0 ? (
            /* Empty state */
            <div
              className="flex flex-col items-center justify-center py-24 rounded-2xl"
              style={{ border: "1px dashed rgba(0,240,255,0.12)", background: "rgba(0,240,255,0.02)" }}
            >
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5"
                style={{ background: "rgba(0,240,255,0.08)" }}
              >
                <FolderOpen size={32} style={{ color: "#00F0FF" }} />
              </div>
              <h3 className="text-base font-semibold mb-2" style={{ color: "#CBD5E1" }}>
                No saved projects yet
              </h3>
              <p className="text-sm mb-6 text-center max-w-xs" style={{ color: "#4B5563" }}>
                Run your first orphan page scan and save it as a project to track it over time.
              </p>
              <button
                onClick={() => navigate("/orphan-pages/scan")}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                <Plus size={16} />
                New Scan
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {/* New scan card */}
              <div
                className="rounded-2xl p-5 flex flex-col items-center justify-center gap-3 cursor-pointer transition-all duration-200 hover:scale-[1.01] hover:brightness-110"
                style={{
                  background: "rgba(0,240,255,0.04)",
                  border: "1px dashed rgba(0,240,255,0.2)",
                  minHeight: 200,
                }}
                onClick={() => navigate("/orphan-pages/scan")}
              >
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center"
                  style={{ background: "rgba(0,240,255,0.1)" }}
                >
                  <Plus size={24} style={{ color: "#00F0FF" }} />
                </div>
                <p className="text-sm font-semibold" style={{ color: "#00F0FF" }}>New Scan</p>
                <p className="text-xs text-center" style={{ color: "#4B5563" }}>
                  Scan a sitemap or URL list
                </p>
              </div>

              {/* Project cards */}
              {(projects as SitemapProject[]).map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  onDelete={(id) => deleteMut.mutate({ id })}
                  onRename={(id, name) => renameMut.mutate({ id, name })}
                />
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
