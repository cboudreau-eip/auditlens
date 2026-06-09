/**
 * AuditLens Recent Activity — Star Wars Mission Log Edition
 */
import { ExternalLink, Search, GitCompare, Unlink, Copy, ArrowRight } from "lucide-react";
import { Link } from "wouter";

interface AuditRecord {
  id: number;
  toolType: string;
  targetUrl: string | null;
  score: number | null;
  totalPages: number | null;
  errorCount: number | null;
  warningCount: number | null;
  passedCount: number | null;
  createdAt: string | Date;
}

interface RecentActivityProps {
  audits: AuditRecord[];
  loading?: boolean;
}

const toolConfig: Record<string, { label: string; color: string; bg: string; border: string; icon: typeof Search; link: string }> = {
  site_audit:      { label: "Page Audit",     color: "#00D4FF", bg: "rgba(0,212,255,0.1)",   border: "rgba(0,212,255,0.2)",   icon: Search,      link: "/site-audit" },
  bulk_audit:      { label: "Bulk Audit",     color: "#A78BFA", bg: "rgba(167,139,250,0.1)", border: "rgba(167,139,250,0.2)", icon: ExternalLink, link: "/bulk-audit" },
  orphan_scan:     { label: "Orphan Scan",    color: "#FFE81F", bg: "rgba(255,232,31,0.1)",  border: "rgba(255,232,31,0.2)",  icon: Unlink,      link: "/orphan-pages" },
  redirect_check:  { label: "Redirect Check", color: "#00FFC8", bg: "rgba(0,255,200,0.1)",   border: "rgba(0,255,200,0.2)",   icon: ArrowRight,  link: "/redirects" },
  duplicate_scan:  { label: "Duplicate Scan", color: "#FF3B3B", bg: "rgba(255,59,59,0.1)",   border: "rgba(255,59,59,0.2)",   icon: Copy,        link: "/duplicates" },
};

function truncateUrl(url: string, max = 45): string {
  if (url.length <= max) return url;
  return url.slice(0, max) + "...";
}

function formatDate(date: string | Date): string {
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function scoreColor(score: number) {
  if (score >= 70) return { color: "#00D4FF", bg: "rgba(0,212,255,0.1)", border: "rgba(0,212,255,0.2)" };
  if (score >= 50) return { color: "#FFE81F", bg: "rgba(255,232,31,0.1)", border: "rgba(255,232,31,0.2)" };
  return { color: "#FF3B3B", bg: "rgba(255,59,59,0.1)", border: "rgba(255,59,59,0.2)" };
}

export default function RecentActivity({ audits, loading }: RecentActivityProps) {
  const monoFont = "'Share Tech Mono', ui-monospace";
  const displayFont = "'Orbitron', ui-sans-serif";

  if (loading) {
    return (
      <div className="card-dark p-6">
        <div className="h-4 w-40 rounded mb-6 animate-pulse" style={{ background: "rgba(0,212,255,0.06)" }} />
        {[1, 2, 3].map(i => (
          <div key={i} className="flex items-center gap-4 py-4" style={{ borderBottom: "1px solid rgba(0,212,255,0.05)" }}>
            <div className="w-7 h-7 rounded-md animate-pulse" style={{ background: "rgba(0,212,255,0.06)" }} />
            <div className="flex-1">
              <div className="h-3 w-48 rounded mb-2 animate-pulse" style={{ background: "rgba(0,212,255,0.06)" }} />
              <div className="h-2 w-32 rounded animate-pulse" style={{ background: "rgba(0,212,255,0.04)" }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (audits.length === 0) {
    return (
      <div className="card-dark p-6">
        <h3 className="text-base font-bold mb-6" style={{ fontFamily: displayFont, color: "#00D4FF", letterSpacing: "0.08em" }}>
          MISSION LOG
        </h3>
        <div className="py-12 text-center">
          <Search size={28} className="mx-auto mb-3" style={{ color: "rgba(0,212,255,0.2)" }} />
          <p className="text-sm" style={{ fontFamily: monoFont, color: "rgba(0,212,255,0.3)" }}>NO MISSIONS RECORDED</p>
          <p className="text-xs mt-1" style={{ color: "rgba(0,212,255,0.18)" }}>Run an audit to populate the mission log</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card-dark p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h3
          className="text-base font-bold"
          style={{ fontFamily: displayFont, color: "#00D4FF", letterSpacing: "0.08em" }}
        >
          MISSION LOG
        </h3>
        <span
          className="text-[10px] px-3 py-1"
          style={{
            fontFamily: monoFont,
            color: "rgba(0,212,255,0.5)",
            background: "rgba(0,212,255,0.06)",
            border: "1px solid rgba(0,212,255,0.12)",
            borderRadius: "3px",
            letterSpacing: "0.1em",
          }}
        >
          {audits.length} RECORD{audits.length !== 1 ? "S" : ""}
        </span>
      </div>

      {/* Table */}
      <table className="w-full">
        <thead>
          <tr style={{ borderBottom: "1px solid rgba(0,212,255,0.1)" }}>
            {["TOOL", "TARGET", "SCORE", "PAGES", "TIMESTAMP"].map((h, i) => (
              <th
                key={h}
                className={`pb-3 text-[9px] font-bold tracking-[0.2em] uppercase ${i === 0 ? "text-left w-[28%]" : i === 1 ? "text-left w-[30%]" : i >= 2 && i <= 3 ? "text-center w-[12%]" : "text-right w-[18%]"}`}
                style={{ fontFamily: monoFont, color: "rgba(0,212,255,0.35)" }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {audits.map((audit) => {
            const config = toolConfig[audit.toolType] || toolConfig.site_audit;
            const Icon = config.icon;
            const sc = audit.score !== null ? scoreColor(audit.score) : null;
            return (
              <tr
                key={audit.id}
                className="transition-all duration-150 last:border-0"
                style={{ borderBottom: "1px solid rgba(0,212,255,0.05)" }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.background = "rgba(0,212,255,0.025)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = "";
                }}
              >
                <td className="py-3">
                  <Link href={config.link}>
                    <span className="inline-flex items-center gap-2 cursor-pointer">
                      <span
                        className="w-7 h-7 rounded flex items-center justify-center"
                        style={{
                          background: config.bg,
                          border: `1px solid ${config.border}`,
                        }}
                      >
                        <Icon size={13} style={{ color: config.color }} />
                      </span>
                      <span
                        className="text-xs font-medium"
                        style={{ fontFamily: monoFont, color: "#B0BDD8", letterSpacing: "0.04em" }}
                      >
                        {config.label}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="py-3">
                  <span
                    className="text-xs"
                    style={{ fontFamily: monoFont, color: "rgba(176,189,216,0.6)" }}
                    title={audit.targetUrl || ""}
                  >
                    {audit.targetUrl ? truncateUrl(audit.targetUrl) : "—"}
                  </span>
                </td>
                <td className="text-center py-3">
                  {sc ? (
                    <span
                      className="inline-flex items-center justify-center min-w-[36px] h-6 rounded text-[11px] font-bold px-2"
                      style={{
                        fontFamily: monoFont,
                        background: sc.bg,
                        border: `1px solid ${sc.border}`,
                        color: sc.color,
                        textShadow: `0 0 6px ${sc.color}66`,
                      }}
                    >
                      {audit.score}
                    </span>
                  ) : (
                    <span style={{ color: "rgba(0,212,255,0.2)", fontSize: "12px" }}>—</span>
                  )}
                </td>
                <td className="text-center py-3">
                  <span
                    className="text-xs font-medium"
                    style={{ fontFamily: monoFont, color: "#B0BDD8" }}
                  >
                    {audit.totalPages !== null ? audit.totalPages.toLocaleString() : "—"}
                  </span>
                </td>
                <td className="text-right py-3">
                  <span
                    className="text-[10px]"
                    style={{ fontFamily: monoFont, color: "rgba(0,212,255,0.35)" }}
                  >
                    {formatDate(audit.createdAt)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
