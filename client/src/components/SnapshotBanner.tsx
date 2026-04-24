/**
 * SnapshotBanner
 * Displayed at the top of a tool page when the user is viewing a saved snapshot.
 * Shows the snapshot label, date, and a button to dismiss and return to live mode.
 */
import { useSnapshot } from "@/contexts/SnapshotContext";
import { History, X, ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";

export default function SnapshotBanner() {
  const { snapshot, clearSnapshot } = useSnapshot();
  const [, navigate] = useLocation();

  if (!snapshot) return null;

  const date = new Date(snapshot.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const handleDismiss = () => {
    clearSnapshot();
  };

  const handleBackToProject = () => {
    clearSnapshot();
    navigate("/projects");
  };

  return (
    <div
      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl mb-5"
      style={{
        background: "rgba(139,92,246,0.12)",
        border: "1px solid rgba(139,92,246,0.3)",
      }}
    >
      <div className="flex items-center gap-3">
        <History size={16} style={{ color: "#A78BFA", flexShrink: 0 }} />
        <div>
          <span className="text-sm font-medium" style={{ color: "#A78BFA" }}>
            Viewing saved snapshot
          </span>
          <span className="text-sm ml-2" style={{ color: "#94A3B8" }}>
            {snapshot.label} &middot; {date}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={handleBackToProject}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:brightness-110"
          style={{
            background: "rgba(139,92,246,0.15)",
            color: "#A78BFA",
            border: "1px solid rgba(139,92,246,0.25)",
          }}
        >
          <ArrowLeft size={12} />
          Back to Projects
        </button>
        <button
          onClick={handleDismiss}
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs transition-all hover:brightness-110"
          style={{ color: "#64748B" }}
          title="Dismiss snapshot view and return to live mode"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
