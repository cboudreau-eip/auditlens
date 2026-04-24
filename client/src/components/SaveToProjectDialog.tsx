/**
 * SaveToProjectDialog
 * A reusable dialog that lets the user pick a project and save a scan result to it.
 * Props:
 *   open          — controls visibility
 *   onClose       — called when dialog is dismissed
 *   scanType      — one of the enum values from the scanSnapshots table
 *   defaultLabel  — pre-filled label (e.g. "Orphan scan — Apr 24 2026")
 *   summary       — compact stats object (will be JSON.stringify'd)
 *   resultJson    — full result payload (already JSON.stringify'd)
 *   userId        — current user id (from useAuth)
 */
import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Loader2, FolderOpen, Check } from "lucide-react";
import { toast } from "sonner";

type ScanType =
  | "site_audit"
  | "bulk_audit"
  | "orphan_scan"
  | "thin_content"
  | "redirect_check"
  | "duplicate_scan";

interface SaveToProjectDialogProps {
  open: boolean;
  onClose: () => void;
  scanType: ScanType;
  defaultLabel: string;
  summary: object;
  resultJson: string;
  userId: number;
}

export default function SaveToProjectDialog({
  open,
  onClose,
  scanType,
  defaultLabel,
  summary,
  resultJson,
  userId,
}: SaveToProjectDialogProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [label, setLabel] = useState(defaultLabel);
  const [saved, setSaved] = useState(false);

  const { data: projects, isLoading: projectsLoading } = trpc.project.list.useQuery(undefined, {
    enabled: open,
  });

  const saveMutation = trpc.scans.save.useMutation({
    onSuccess: () => {
      setSaved(true);
      toast.success("Scan saved to project");
      setTimeout(() => {
        setSaved(false);
        onClose();
      }, 1200);
    },
    onError: (err) => {
      toast.error("Save failed: " + err.message);
    },
  });

  const handleSave = () => {
    if (!selectedProjectId) return;
    saveMutation.mutate({
      projectId: selectedProjectId,
      userId,
      scanType,
      label: label.trim() || defaultLabel,
      summary: JSON.stringify(summary),
      resultJson,
    });
  };

  const handleOpenChange = (v: boolean) => {
    if (!v) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-md"
        style={{ background: "#0F172A", border: "1px solid rgba(0,240,255,0.15)", color: "#E2E8F0" }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#E2E8F0]">
            <FolderOpen size={18} style={{ color: "#00F0FF" }} />
            Save to Project
          </DialogTitle>
          <DialogDescription style={{ color: "#64748B" }}>
            Choose a project and give this scan a name so you can find it later.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Label */}
          <div className="space-y-1.5">
            <Label htmlFor="scan-label" style={{ color: "#94A3B8", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Scan Label
            </Label>
            <Input
              id="scan-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Orphan scan — Apr 24 2026"
              style={{
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.1)",
                color: "#E2E8F0",
              }}
            />
          </div>

          {/* Project picker */}
          <div className="space-y-1.5">
            <Label style={{ color: "#94A3B8", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Project
            </Label>
            {projectsLoading ? (
              <div className="flex items-center gap-2 text-sm" style={{ color: "#64748B" }}>
                <Loader2 size={14} className="animate-spin" /> Loading projects…
              </div>
            ) : !projects || projects.length === 0 ? (
              <p className="text-sm" style={{ color: "#64748B" }}>
                No projects yet.{" "}
                <a href="/projects" className="underline" style={{ color: "#00F0FF" }}>
                  Create one first
                </a>
                .
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedProjectId(p.id)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm transition-all text-left"
                    style={{
                      background:
                        selectedProjectId === p.id
                          ? "rgba(0,240,255,0.12)"
                          : "rgba(255,255,255,0.04)",
                      border:
                        selectedProjectId === p.id
                          ? "1px solid rgba(0,240,255,0.4)"
                          : "1px solid rgba(255,255,255,0.06)",
                      color: selectedProjectId === p.id ? "#00F0FF" : "#CBD5E1",
                    }}
                  >
                    <span className="truncate">{p.name}</span>
                    {selectedProjectId === p.id && (
                      <Check size={14} style={{ color: "#00F0FF", flexShrink: 0 }} />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            style={{ borderColor: "rgba(255,255,255,0.1)", color: "#94A3B8", background: "transparent" }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={!selectedProjectId || saveMutation.isPending || saved}
            style={{
              background: saved ? "rgba(52,211,153,0.2)" : "rgba(0,240,255,0.15)",
              border: saved ? "1px solid rgba(52,211,153,0.4)" : "1px solid rgba(0,240,255,0.3)",
              color: saved ? "#34D399" : "#00F0FF",
            }}
          >
            {saveMutation.isPending ? (
              <><Loader2 size={14} className="animate-spin mr-1" /> Saving…</>
            ) : saved ? (
              <><Check size={14} className="mr-1" /> Saved!</>
            ) : (
              "Save Scan"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
