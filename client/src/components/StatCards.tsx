/**
 * AuditLens Stat Cards — Star Wars Data Readout Edition
 * Holographic icon chips, Orbitron values, targeting computer labels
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
              <div
                className="w-10 h-10 rounded-lg animate-pulse"
                style={{ background: "rgba(0,212,255,0.06)" }}
              />
            </div>
            <div className="h-2 w-24 rounded mt-5 animate-pulse" style={{ background: "rgba(0,212,255,0.06)" }} />
            <div className="h-7 w-16 rounded mt-2 animate-pulse" style={{ background: "rgba(0,212,255,0.06)" }} />
          </div>
        ))}
      </>
    );
  }

  const cards = [
    {
      icon: Activity,
      color: "#00D4FF",
      glow: "rgba(0, 212, 255, 0.3)",
      bg: "rgba(0, 212, 255, 0.08)",
      border: "rgba(0, 212, 255, 0.2)",
      label: "SCAN OPERATIONS",
      value: totalScans.toLocaleString(),
      subtitle: "Across all tools",
    },
    {
      icon: FileSearch,
      color: "#FFE81F",
      glow: "rgba(255, 232, 31, 0.3)",
      bg: "rgba(255, 232, 31, 0.08)",
      border: "rgba(255, 232, 31, 0.2)",
      label: "PAGES ANALYZED",
      value: totalPagesScanned >= 1000
        ? `${(totalPagesScanned / 1000).toFixed(1)}k`
        : totalPagesScanned.toLocaleString(),
      subtitle: "Total pages analyzed",
    },
    {
      icon: FolderOpen,
      color: "#00FFC8",
      glow: "rgba(0, 255, 200, 0.3)",
      bg: "rgba(0, 255, 200, 0.08)",
      border: "rgba(0, 255, 200, 0.2)",
      label: "ACTIVE PROJECTS",
      value: projectCount.toLocaleString(),
      subtitle: `${sitemapCount} sitemap${sitemapCount !== 1 ? "s" : ""} saved`,
    },
  ];

  return (
    <>
      {cards.map((card) => (
        <div
          key={card.label}
          className="card-dark p-5 flex flex-col h-full relative overflow-hidden"
        >
          {/* Corner accent */}
          <div
            className="absolute top-0 right-0 w-12 h-12 pointer-events-none"
            style={{
              background: `linear-gradient(225deg, ${card.color}18 0%, transparent 60%)`,
            }}
          />

          {/* Icon chip */}
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center mb-auto"
            style={{
              background: card.bg,
              border: `1px solid ${card.border}`,
              boxShadow: `0 0 12px ${card.glow}`,
            }}
          >
            <card.icon
              size={17}
              style={{
                color: card.color,
                filter: `drop-shadow(0 0 4px ${card.glow})`,
              }}
            />
          </div>

          {/* Label */}
          <p
            className="text-[8px] font-bold tracking-[0.2em] uppercase mt-5"
            style={{
              fontFamily: "'Share Tech Mono', ui-monospace",
              color: "rgba(0, 212, 255, 0.4)",
            }}
          >
            ◈ {card.label}
          </p>

          {/* Value */}
          <div className="mt-1.5">
            <span
              className="text-[26px] font-black leading-none"
              style={{
                fontFamily: "'Orbitron', ui-sans-serif",
                color: card.color,
                textShadow: `0 0 16px ${card.glow}`,
              }}
            >
              {card.value}
            </span>
            <p
              className="text-[10px] mt-1"
              style={{
                fontFamily: "'Share Tech Mono', ui-monospace",
                color: "rgba(176, 189, 216, 0.5)",
              }}
            >
              {card.subtitle}
            </p>
          </div>
        </div>
      ))}
    </>
  );
}
