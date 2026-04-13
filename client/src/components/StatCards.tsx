/**
 * NeonSEO Stat Cards — now driven by real dashboard data
 * Three cards: Total Scans, Pages Scanned, Projects
 */
import { Activity, FileSearch, FolderOpen } from "lucide-react";

interface StatCardsProps {
  totalScans: number;
  totalPagesScanned: number;
  projectCount: number;
  sitemapCount: number;
  loading?: boolean;
}

export default function StatCards({ totalScans, totalPagesScanned, projectCount, sitemapCount, loading }: StatCardsProps) {
  if (loading) {
    return (
      <>
        {[1, 2, 3].map(i => (
          <div key={i} className="card-dark p-5 flex flex-col h-full">
            <div className="flex items-start justify-between mb-auto">
              <div className="w-10 h-10 rounded-lg bg-white/[0.04] animate-pulse" />
              <div className="h-5 w-14 rounded-full bg-white/[0.04] animate-pulse" />
            </div>
            <div className="h-3 w-24 bg-white/[0.04] rounded mt-5 animate-pulse" />
            <div className="h-8 w-16 bg-white/[0.04] rounded mt-2 animate-pulse" />
          </div>
        ))}
      </>
    );
  }

  const cards = [
    {
      icon: Activity,
      iconBg: 'rgba(0, 229, 255, 0.1)',
      iconColor: '#00E5FF',
      label: 'TOTAL SCANS',
      value: totalScans.toLocaleString(),
      subtitle: 'Across all tools',
    },
    {
      icon: FileSearch,
      iconBg: 'rgba(232, 121, 249, 0.1)',
      iconColor: '#E879F9',
      label: 'PAGES SCANNED',
      value: totalPagesScanned >= 1000 ? `${(totalPagesScanned / 1000).toFixed(1)}k` : totalPagesScanned.toLocaleString(),
      subtitle: 'Total pages analyzed',
    },
    {
      icon: FolderOpen,
      iconBg: 'rgba(244, 114, 182, 0.1)',
      iconColor: '#F472B6',
      label: 'PROJECTS',
      value: projectCount.toLocaleString(),
      subtitle: `${sitemapCount} sitemap${sitemapCount !== 1 ? 's' : ''} saved`,
    },
  ];

  return (
    <>
      {cards.map((card) => (
        <div key={card.label} className="card-dark p-5 flex flex-col h-full">
          {/* Top row: icon */}
          <div className="flex items-start justify-between mb-auto">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center"
              style={{ background: card.iconBg }}
            >
              <card.icon size={18} style={{ color: card.iconColor }} />
            </div>
          </div>

          {/* Label */}
          <p className="text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] mt-5">
            {card.label}
          </p>

          {/* Value */}
          <div className="flex items-end justify-between mt-2">
            <div>
              <span className="text-[28px] font-extrabold text-white leading-none">{card.value}</span>
              <p className="text-xs text-[#64748B] mt-1">{card.subtitle}</p>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
