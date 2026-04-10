/**
 * NeonSEO Stat Cards
 * Three cards: Organic Traffic, Keywords in Top 3, Backlink Strength
 * Each has: icon, badge, label, large number, mini bar chart
 */
import { TrendingUp, Star, Sparkles } from "lucide-react";

interface MiniBarProps {
  values: number[];
  colors: string[];
  maxHeight?: number;
}

function MiniBarChart({ values, colors, maxHeight = 44 }: MiniBarProps) {
  const max = Math.max(...values);
  return (
    <div className="flex items-end gap-[5px]" style={{ height: `${maxHeight}px` }}>
      {values.map((v, i) => {
        const h = Math.max(6, (v / max) * maxHeight);
        return (
          <div
            key={i}
            className="rounded-[3px]"
            style={{
              width: '12px',
              height: `${h}px`,
              background: colors[i % colors.length],
            }}
          />
        );
      })}
    </div>
  );
}

const cards = [
  {
    icon: TrendingUp,
    iconBg: 'rgba(0, 229, 255, 0.1)',
    iconColor: '#00E5FF',
    badge: '+12.4%',
    badgeBg: 'rgba(52, 211, 153, 0.15)',
    badgeColor: '#34D399',
    label: 'ORGANIC TRAFFIC',
    value: '42.8k',
    bars: [20, 30, 25, 45, 55, 40, 60],
    barColors: ['#134E4A', '#115E59', '#0F766E', '#0D9488', '#14B8A6', '#0891B2', '#06B6D4'],
  },
  {
    icon: Star,
    iconBg: 'rgba(232, 121, 249, 0.1)',
    iconColor: '#E879F9',
    badge: '+08',
    badgeBg: 'rgba(52, 211, 153, 0.15)',
    badgeColor: '#34D399',
    label: 'KEYWORDS IN TOP 3',
    value: '154',
    bars: [30, 20, 40, 35, 50, 45],
    barColors: ['#581C87', '#6B21A8', '#7C3AED', '#8B5CF6', '#A78BFA', '#C084FC'],
  },
  {
    icon: Sparkles,
    iconBg: 'rgba(244, 114, 182, 0.1)',
    iconColor: '#F472B6',
    badge: '84/100',
    badgeBg: 'rgba(244, 114, 182, 0.12)',
    badgeColor: '#F472B6',
    label: 'BACKLINK STRENGTH',
    value: 'High',
    bars: [45, 35, 50, 40, 55, 50, 45],
    barColors: ['#F472B6', '#EC4899', '#DB2777', '#BE185D', '#F472B6', '#EC4899', '#DB2777'],
  },
];

export default function StatCards() {
  return (
    <>
      {cards.map((card) => (
        <div key={card.label} className="card-dark p-5 flex flex-col h-full">
          {/* Top row: icon + badge */}
          <div className="flex items-start justify-between mb-auto">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center"
              style={{ background: card.iconBg }}
            >
              <card.icon size={18} style={{ color: card.iconColor }} />
            </div>
            <span
              className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
              style={{ background: card.badgeBg, color: card.badgeColor }}
            >
              {card.badge}
            </span>
          </div>

          {/* Label */}
          <p className="text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] mt-5">
            {card.label}
          </p>

          {/* Value + bars row */}
          <div className="flex items-end justify-between mt-2">
            <span className="text-[28px] font-extrabold text-white leading-none">{card.value}</span>
            <MiniBarChart values={card.bars} colors={card.barColors} />
          </div>
        </div>
      ))}
    </>
  );
}
