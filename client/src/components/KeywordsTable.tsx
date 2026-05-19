/**
 * NeonSEO Recent Activity Table
 * Shows recent audit history from real data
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

const toolConfig: Record<string, { label: string; color: string; bg: string; icon: typeof Search; link: string }> = {
  site_audit: { label: 'Page Audit', color: '#00E5FF', bg: 'rgba(0, 229, 255, 0.15)', icon: Search, link: '/site-audit' },
  bulk_audit: { label: 'Bulk Audit', color: '#E879F9', bg: 'rgba(232, 121, 249, 0.15)', icon: ExternalLink, link: '/bulk-audit' },
  orphan_scan: { label: 'Orphan Scan', color: '#FBBF24', bg: 'rgba(251, 191, 36, 0.15)', icon: Unlink, link: '/orphan-pages' },
  redirect_check: { label: 'Redirect Check', color: '#34D399', bg: 'rgba(52, 211, 153, 0.15)', icon: ArrowRight, link: '/redirects' },
  duplicate_scan: { label: 'Duplicate Scan', color: '#F472B6', bg: 'rgba(244, 114, 182, 0.15)', icon: Copy, link: '/duplicates' },
};

function truncateUrl(url: string, max = 45): string {
  if (url.length <= max) return url;
  return url.slice(0, max) + '...';
}

function formatDate(date: string | Date): string {
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function RecentActivity({ audits, loading }: RecentActivityProps) {
  if (loading) {
    return (
      <div className="card-dark p-6">
        <div className="h-5 w-40 bg-white/[0.06] rounded mb-6 animate-pulse" />
        {[1, 2, 3].map(i => (
          <div key={i} className="flex items-center gap-4 py-4 border-b border-white/[0.04]">
            <div className="w-8 h-8 rounded-lg bg-white/[0.04] animate-pulse" />
            <div className="flex-1">
              <div className="h-4 w-48 bg-white/[0.06] rounded mb-2 animate-pulse" />
              <div className="h-3 w-32 bg-white/[0.04] rounded animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (audits.length === 0) {
    return (
      <div className="card-dark p-6">
        <h3 className="text-lg font-bold text-white mb-6">Recent Activity</h3>
        <div className="py-12 text-center">
          <Search size={32} className="mx-auto mb-3 text-[#475569]" />
          <p className="text-[#64748B] text-sm">No scans recorded yet</p>
          <p className="text-[#475569] text-xs mt-1">Run a site audit, bulk audit, or any scan to see activity here</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card-dark p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-bold text-white">Recent Activity</h3>
        <span className="text-xs text-[#64748B]">{audits.length} recent scan{audits.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Table */}
      <table className="w-full">
        <thead>
          <tr className="border-b border-white/[0.06]">
            <th className="text-left text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[30%]">
              Tool
            </th>
            <th className="text-left text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[30%]">
              Target
            </th>
            <th className="text-center text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[12%]">
              Score
            </th>
            <th className="text-center text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[12%]">
              Pages
            </th>
            <th className="text-right text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[16%]">
              When
            </th>
          </tr>
        </thead>
        <tbody>
          {audits.map((audit) => {
            const config = toolConfig[audit.toolType] || toolConfig.site_audit;
            const Icon = config.icon;
            return (
              <tr
                key={audit.id}
                className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02] transition-colors"
              >
                <td className="py-3.5">
                  <Link href={config.link}>
                    <span className="inline-flex items-center gap-2 cursor-pointer group">
                      <span
                        className="w-7 h-7 rounded-md flex items-center justify-center"
                        style={{ background: config.bg }}
                      >
                        <Icon size={14} style={{ color: config.color }} />
                      </span>
                      <span className="text-sm font-medium text-[#CBD5E1] group-hover:text-white transition-colors">
                        {config.label}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="py-3.5">
                  <span className="text-sm text-[#94A3B8]" title={audit.targetUrl || ''}>
                    {audit.targetUrl ? truncateUrl(audit.targetUrl) : '—'}
                  </span>
                </td>
                <td className="text-center py-3.5">
                  {audit.score !== null ? (
                    <span
                      className="inline-flex items-center justify-center min-w-[36px] h-7 rounded-md text-xs font-bold px-2"
                      style={{
                        background: audit.score >= 70 ? 'rgba(0, 229, 255, 0.15)' : audit.score >= 50 ? 'rgba(251, 191, 36, 0.15)' : 'rgba(248, 113, 113, 0.15)',
                        color: audit.score >= 70 ? '#00E5FF' : audit.score >= 50 ? '#FBBF24' : '#F87171',
                      }}
                    >
                      {audit.score}
                    </span>
                  ) : (
                    <span className="text-xs text-[#475569]">—</span>
                  )}
                </td>
                <td className="text-center py-3.5">
                  <span className="text-sm font-medium text-[#CBD5E1]">
                    {audit.totalPages !== null ? audit.totalPages.toLocaleString() : '—'}
                  </span>
                </td>
                <td className="text-right py-3.5">
                  <span className="text-xs text-[#64748B]">{formatDate(audit.createdAt)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
