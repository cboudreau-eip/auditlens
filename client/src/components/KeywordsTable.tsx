/**
 * NeonSEO Top Performing Keywords Table
 * Design: Table with keyword+URL, position badge, change indicator, volume, action menu
 * Header: "Top Performing Keywords" + Filter/Export buttons
 */
import { SlidersHorizontal, Download, MoreHorizontal, ArrowUp, ArrowDown, Minus } from "lucide-react";

interface Keyword {
  keyword: string;
  url: string;
  position: number;
  positionColor: string;
  positionBg: string;
  change: number;
  volume: string;
}

const keywords: Keyword[] = [
  {
    keyword: "best cyberdeck 2024",
    url: "neonlabs.ai/blog/cyberdecks",
    position: 1,
    positionColor: '#00E5FF',
    positionBg: 'rgba(0, 229, 255, 0.15)',
    change: 2,
    volume: "12,500",
  },
  {
    keyword: "neon ui design system",
    url: "neonlabs.ai/tools/ui-kit",
    position: 3,
    positionColor: '#A78BFA',
    positionBg: 'rgba(167, 139, 250, 0.15)',
    change: 0,
    volume: "8,900",
  },
  {
    keyword: "futuristic analytics dashboard",
    url: "neonlabs.ai/gallery/dashboards",
    position: 7,
    positionColor: '#F472B6',
    positionBg: 'rgba(244, 114, 182, 0.15)',
    change: -1,
    volume: "45,000",
  },
];

function ChangeIndicator({ change }: { change: number }) {
  if (change > 0) {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: '#34D399' }}>
        <ArrowUp size={14} strokeWidth={2.5} />
        {change}
      </span>
    );
  }
  if (change < 0) {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-semibold" style={{ color: '#F87171' }}>
        <ArrowDown size={14} strokeWidth={2.5} />
        {Math.abs(change)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#64748B]">
      <Minus size={14} strokeWidth={2.5} />
      0
    </span>
  );
}

export default function KeywordsTable() {
  return (
    <div className="card-dark p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-bold text-white">Top Performing Keywords</h3>
        <div className="flex items-center gap-4">
          <button className="flex items-center gap-2 text-sm text-[#94A3B8] hover:text-[#CBD5E1] transition-colors">
            <SlidersHorizontal size={14} />
            Filter
          </button>
          <button className="flex items-center gap-2 text-sm text-[#94A3B8] hover:text-[#CBD5E1] transition-colors">
            <Download size={14} />
            Export
          </button>
        </div>
      </div>

      {/* Table */}
      <table className="w-full">
        <thead>
          <tr className="border-b border-white/[0.06]">
            <th className="text-left text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[35%]">
              Keyword
            </th>
            <th className="text-center text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[15%]">
              Position
            </th>
            <th className="text-center text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[15%]">
              Change
            </th>
            <th className="text-center text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[20%]">
              Volume
            </th>
            <th className="text-center text-[10px] font-semibold tracking-[0.15em] uppercase text-[#64748B] pb-3 w-[15%]">
              Action
            </th>
          </tr>
        </thead>
        <tbody>
          {keywords.map((kw, i) => (
            <tr
              key={i}
              className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02] transition-colors"
            >
              <td className="py-4">
                <p className="text-sm font-semibold text-white">{kw.keyword}</p>
                <p className="text-xs text-[#64748B] mt-0.5">{kw.url}</p>
              </td>
              <td className="text-center py-4">
                <span
                  className="inline-flex items-center justify-center min-w-[36px] h-7 rounded-md text-xs font-bold px-2"
                  style={{ background: kw.positionBg, color: kw.positionColor }}
                >
                  #{kw.position}
                </span>
              </td>
              <td className="text-center py-4">
                <ChangeIndicator change={kw.change} />
              </td>
              <td className="text-center py-4">
                <span className="text-sm font-medium text-[#CBD5E1]">{kw.volume}</span>
              </td>
              <td className="text-center py-4">
                <button className="p-1.5 rounded-md text-[#64748B] hover:text-[#CBD5E1] hover:bg-white/[0.04] transition-all mx-auto block">
                  <MoreHorizontal size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
