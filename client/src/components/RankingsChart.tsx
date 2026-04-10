/**
 * NeonSEO Rankings Over Time
 * Design: Area chart with cyan gradient fill, smooth curve
 * Header with title + filter buttons (ALL, TOP 10, TOP 50)
 * X-axis: JAN–JUN
 */
import { useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

const data = [
  { month: "JAN", value: 45 },
  { month: "FEB", value: 55 },
  { month: "MAR", value: 110 },
  { month: "APR", value: 240 },
  { month: "MAY", value: 280 },
  { month: "JUN", value: 320 },
];

const filters = ["ALL", "TOP 10", "TOP 50"];

export default function RankingsChart() {
  const [activeFilter, setActiveFilter] = useState("TOP 10");

  return (
    <div className="card-dark p-6">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h3 className="text-lg font-bold text-white">Rankings Over Time</h3>
          <p className="text-[13px] text-[#64748B] mt-1">
            A comprehensive view of position distribution across 6 months
          </p>
        </div>
        <div className="flex gap-2">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeFilter === f
                  ? 'text-[#0B1120]'
                  : 'text-[#94A3B8] hover:text-[#CBD5E1]'
              }`}
              style={
                activeFilter === f
                  ? { background: '#00E5FF', boxShadow: '0 0 12px rgba(0, 229, 255, 0.3)' }
                  : { background: 'rgba(255, 255, 255, 0.04)', border: '1px solid rgba(255, 255, 255, 0.08)' }
              }
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
            <defs>
              <linearGradient id="rankingGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00E5FF" stopOpacity={0.4} />
                <stop offset="40%" stopColor="#00E5FF" stopOpacity={0.15} />
                <stop offset="100%" stopColor="#00E5FF" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(255,255,255,0.04)"
              vertical={false}
            />
            <XAxis
              dataKey="month"
              tick={{ fill: '#64748B', fontSize: 11, fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              dy={10}
            />
            <YAxis
              tick={{ fill: '#475569', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              dx={-5}
            />
            <Tooltip
              contentStyle={{
                background: '#111827',
                border: '1px solid rgba(0, 229, 255, 0.2)',
                borderRadius: '8px',
                color: '#F1F5F9',
                fontSize: '12px',
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
              }}
              itemStyle={{ color: '#00E5FF' }}
              cursor={{ stroke: 'rgba(0, 229, 255, 0.2)', strokeWidth: 1 }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#00E5FF"
              strokeWidth={2.5}
              fill="url(#rankingGradient)"
              dot={false}
              activeDot={{
                r: 5,
                fill: '#00E5FF',
                stroke: '#0B1120',
                strokeWidth: 2,
                style: { filter: 'drop-shadow(0 0 6px rgba(0, 229, 255, 0.6))' },
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
