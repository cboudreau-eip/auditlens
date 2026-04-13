import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Link, useLocation } from "wouter";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import {
  FolderOpen, Plus, Pencil, Trash2, Globe, List, ChevronRight, Loader2,
} from "lucide-react";

export default function Projects() {
  const [, navigate] = useLocation();
  const { data: projects, isLoading } = trpc.project.list.useQuery();
  const utils = trpc.useUtils();

  /* ── New project dialog state ── */
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const createMut = trpc.project.create.useMutation({
    onSuccess: (res) => {
      utils.project.list.invalidate();
      setShowCreate(false);
      setNewName("");
      setNewDesc("");
      toast.success("Project created");
      navigate(`/projects/${res.id}`);
    },
    onError: (e) => toast.error(e.message),
  });

  /* ── Inline rename state ── */
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const renameMut = trpc.project.update.useMutation({
    onSuccess: () => {
      utils.project.list.invalidate();
      setRenamingId(null);
      toast.success("Renamed");
    },
    onError: (e) => toast.error(e.message),
  });

  /* ── Delete state ── */
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const deleteMut = trpc.project.delete.useMutation({
    onSuccess: () => {
      utils.project.list.invalidate();
      setDeletingId(null);
      toast.success("Project deleted");
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="min-h-screen" style={{ background: "#0B1120" }}>
      <Sidebar />
      <div className="ml-[220px] min-h-screen flex flex-col">
        <TopBar />
        <main className="px-6 pb-8 flex-1">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <FolderOpen size={22} style={{ color: "#00F0FF" }} />
              <h1 className="text-xl font-bold" style={{ color: "#E0E6ED" }}>Projects</h1>
            </div>
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
              style={{ background: "#00F0FF", color: "#0B1120" }}
            >
              <Plus size={16} />
              New Project
            </button>
          </div>

          {/* Loading */}
          {isLoading && (
            <div className="flex items-center justify-center py-20">
              <Loader2 size={28} className="animate-spin" style={{ color: "#00F0FF" }} />
            </div>
          )}

          {/* Empty state */}
          {!isLoading && projects && projects.length === 0 && (
            <div
              className="flex flex-col items-center justify-center py-20 rounded-2xl"
              style={{ border: "1px dashed rgba(0,240,255,0.15)", background: "rgba(0,240,255,0.02)" }}
            >
              <FolderOpen size={48} style={{ color: "#1E293B" }} className="mb-4" />
              <p className="text-sm font-medium mb-2" style={{ color: "#64748B" }}>No projects yet</p>
              <p className="text-xs mb-6" style={{ color: "#475569" }}>
                Create a project to organize your sitemaps and run scans across tools.
              </p>
              <button
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:brightness-110"
                style={{ background: "#00F0FF", color: "#0B1120" }}
              >
                <Plus size={16} />
                Create First Project
              </button>
            </div>
          )}

          {/* Project cards grid */}
          {!isLoading && projects && projects.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((project) => (
                <div
                  key={project.id}
                  className="group rounded-2xl p-5 transition-all hover:brightness-105"
                  style={{
                    background: "#111A2E",
                    border: "1px solid rgba(0,240,255,0.08)",
                  }}
                >
                  {/* Card header */}
                  <div className="flex items-start justify-between mb-3">
                    {renamingId === project.id ? (
                      <div className="flex items-center gap-2 flex-1 mr-2">
                        <input
                          value={renameVal}
                          onChange={(e) => setRenameVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && renameVal.trim()) {
                              renameMut.mutate({ id: project.id, name: renameVal.trim() });
                            } else if (e.key === "Escape") {
                              setRenamingId(null);
                            }
                          }}
                          autoFocus
                          className="flex-1 px-3 py-1.5 rounded-lg text-sm font-semibold outline-none"
                          style={{
                            background: "#0B1120",
                            color: "#E0E6ED",
                            border: "1px solid rgba(0,240,255,0.2)",
                          }}
                        />
                        <button
                          onClick={() => {
                            if (renameVal.trim()) renameMut.mutate({ id: project.id, name: renameVal.trim() });
                          }}
                          className="text-xs px-2 py-1 rounded"
                          style={{ color: "#00F0FF" }}
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <h3 className="text-base font-bold truncate" style={{ color: "#E0E6ED" }}>
                        {project.name}
                      </h3>
                    )}

                    {/* Action buttons (visible on hover) */}
                    {renamingId !== project.id && (
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(project.id);
                            setRenameVal(project.name);
                          }}
                          className="p-1.5 rounded-lg transition-colors hover:bg-white/5"
                          title="Rename"
                        >
                          <Pencil size={13} style={{ color: "#64748B" }} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingId(project.id);
                          }}
                          className="p-1.5 rounded-lg transition-colors hover:bg-red-500/10"
                          title="Delete"
                        >
                          <Trash2 size={13} style={{ color: "#EF4444" }} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Description */}
                  {project.description && (
                    <p className="text-xs mb-4 line-clamp-2" style={{ color: "#64748B" }}>
                      {project.description}
                    </p>
                  )}

                  {/* Meta */}
                  <div className="flex items-center gap-4 mb-4">
                    <p className="text-[11px]" style={{ color: "#475569" }}>
                      Created {new Date(project.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  {/* Open button */}
                  <Link href={`/projects/${project.id}`}>
                    <div
                      className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-all hover:brightness-110"
                      style={{ background: "rgba(0,240,255,0.08)", color: "#00F0FF", border: "1px solid rgba(0,240,255,0.15)" }}
                    >
                      Open
                      <ChevronRight size={14} />
                    </div>
                  </Link>
                </div>
              ))}
            </div>
          )}

          {/* Create project modal */}
          {showCreate && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              style={{ background: "rgba(0,0,0,0.7)" }}
              onClick={() => setShowCreate(false)}
            >
              <div
                className="w-full max-w-md rounded-2xl p-6"
                style={{ background: "#111A2E", border: "1px solid rgba(0,240,255,0.1)" }}
                onClick={(e) => e.stopPropagation()}
              >
                <h2 className="text-lg font-bold mb-4" style={{ color: "#E0E6ED" }}>New Project</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: "#94A3B8" }}>
                      Project Name *
                    </label>
                    <input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g., MedicareFAQ Production"
                      className="w-full px-4 py-2.5 rounded-xl text-sm outline-none"
                      style={{
                        background: "#0B1120",
                        color: "#E0E6ED",
                        border: "1px solid rgba(0,240,255,0.1)",
                      }}
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: "#94A3B8" }}>
                      Description (optional)
                    </label>
                    <textarea
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="Brief description of this project..."
                      rows={3}
                      className="w-full px-4 py-2.5 rounded-xl text-sm outline-none resize-none"
                      style={{
                        background: "#0B1120",
                        color: "#E0E6ED",
                        border: "1px solid rgba(0,240,255,0.1)",
                      }}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-3 mt-6">
                  <button
                    onClick={() => setShowCreate(false)}
                    className="px-4 py-2 rounded-xl text-sm transition-colors"
                    style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      if (!newName.trim()) return toast.error("Name is required");
                      createMut.mutate({ name: newName.trim(), description: newDesc.trim() || undefined });
                    }}
                    disabled={!newName.trim() || createMut.isPending}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-40 transition-all hover:brightness-110"
                    style={{ background: "#00F0FF", color: "#0B1120" }}
                  >
                    {createMut.isPending && <Loader2 size={14} className="animate-spin" />}
                    Create Project
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Delete confirmation modal */}
          {deletingId !== null && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              style={{ background: "rgba(0,0,0,0.7)" }}
              onClick={() => setDeletingId(null)}
            >
              <div
                className="w-full max-w-sm rounded-2xl p-6"
                style={{ background: "#111A2E", border: "1px solid rgba(239,68,68,0.2)" }}
                onClick={(e) => e.stopPropagation()}
              >
                <h2 className="text-lg font-bold mb-2" style={{ color: "#E0E6ED" }}>Delete Project?</h2>
                <p className="text-sm mb-6" style={{ color: "#64748B" }}>
                  This will permanently delete the project and all its sitemaps. This action cannot be undone.
                </p>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setDeletingId(null)}
                    className="px-4 py-2 rounded-xl text-sm transition-colors"
                    style={{ color: "#8B95A5", background: "rgba(139,149,165,0.08)" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => deleteMut.mutate({ id: deletingId })}
                    disabled={deleteMut.isPending}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold disabled:opacity-40 transition-all"
                    style={{ background: "#EF4444", color: "#fff" }}
                  >
                    {deleteMut.isPending && <Loader2 size={14} className="animate-spin" />}
                    Delete
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
