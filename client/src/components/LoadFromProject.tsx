/**
 * LoadFromProject — Reusable dropdown component for loading sitemaps from saved projects.
 * Used across Bulk Audit, Orphan Pages, Duplicates, and other scan tools.
 *
 * Props:
 *  - onSelect(sitemap): called when user picks a sitemap; returns { id, type, content, name, projectName }
 */
import { useState, useRef, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { FolderOpen, ChevronDown, Globe, List, Loader2 } from "lucide-react";

export type SelectedSitemap = {
  id: number;
  type: "sitemap_url" | "url_list";
  content: string;
  name: string;
  projectName: string;
};

interface LoadFromProjectProps {
  onSelect: (sitemap: SelectedSitemap) => void;
}

export default function LoadFromProject({ onSelect }: LoadFromProjectProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const { data: sitemaps, isLoading } = trpc.project.listAllSitemaps.useQuery(undefined, {
    enabled: open,
  });

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all hover:brightness-110"
        style={{
          background: "rgba(0,240,255,0.06)",
          color: "#00F0FF",
          border: "1px solid rgba(0,240,255,0.12)",
        }}
      >
        <FolderOpen size={15} />
        Load from Project
        <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          className="absolute top-full left-0 mt-2 w-80 max-h-80 overflow-y-auto rounded-xl shadow-2xl z-50"
          style={{
            background: "#111A2E",
            border: "1px solid rgba(0,240,255,0.12)",
          }}
        >
          {isLoading && (
            <div className="flex items-center justify-center py-6">
              <Loader2 size={18} className="animate-spin" style={{ color: "#00F0FF" }} />
            </div>
          )}

          {!isLoading && sitemaps && sitemaps.length === 0 && (
            <div className="px-4 py-6 text-center">
              <p className="text-xs" style={{ color: "#64748B" }}>
                No sitemaps saved yet. Create a project and add sitemaps first.
              </p>
            </div>
          )}

          {!isLoading && sitemaps && sitemaps.length > 0 && (
            <div className="py-1">
              {sitemaps.map((sitemap) => (
                <button
                  key={sitemap.id}
                  onClick={() => {
                    onSelect({
                      id: sitemap.id,
                      type: sitemap.type,
                      content: sitemap.content,
                      name: sitemap.name,
                      projectName: sitemap.projectName,
                    });
                    setOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.04]"
                >
                  {sitemap.type === "sitemap_url" ? (
                    <Globe size={14} style={{ color: "#00F0FF" }} className="shrink-0" />
                  ) : (
                    <List size={14} style={{ color: "#A78BFA" }} className="shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate" style={{ color: "#E0E6ED" }}>
                      {sitemap.name}
                    </p>
                    <p className="text-[10px] truncate" style={{ color: "#475569" }}>
                      {sitemap.projectName} · {sitemap.type === "sitemap_url"
                        ? sitemap.content
                        : `${sitemap.content.split("\n").filter(Boolean).length} URLs`}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
