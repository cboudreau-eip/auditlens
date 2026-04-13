/**
 * NeonSEO Score Timeline Chart
 * Shows average audit scores over time from real data
 */
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

interface TimelinePoint {
  date: string;
  avgScore: number;
  scanCount: number;
}

interface ScoreTimelineChartProps {
  data: TimelinePoint[];
  loading?: boolean;
}

export default function ScoreTimelineChart({ data, loading }: ScoreTimelineChartProps) {
  const chartData = data.map(d => ({
    date: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    score: d.avgScore,
    scans: d.scanCount,
  }));

  if (loading) {
    return (
      <div className="card-dark p-6">
        <div className="h-5 w-48 bg-white/[0.06] rounded mb-6 animate-pulse" />
        <div className="h-[240px] bg-white/[0.02] rounded animate-pulse" />
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <div className="card-dark p-6">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-white">Score Timeline</h3>
            <p className="text-[13px] text-[#64748B] mt-1">
              Average audit scores over the last 30 days
            </p>
          </div>
        </div>
        <div className="h-[240px] flex items-center justify-center">
          <div className="text-center">
            <p className="text-[#64748B] text-sm">No scan data yet</p>
            <p className="text-[#475569] text-xs mt-1">Run some audits to see your score trend here</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card-dark p-6">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h3 className="text-lg font-bold text-white">Score Timeline</h3>
          <p className="text-[13px] text-[#64748B] mt-1">
            Average audit scores over the last 30 days
          </p>
        </div>
        <span className="text-xs text-[#64748B] bg-white/[0.04] px-3 py-1.5 rounded-lg border border-white/[0.06]">
          {data.length} day{data.length !== 1 ? 's' : ''} of data
        </span>
      </div>

      {/* Chart */}
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
            <defs>
              <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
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
              dataKey="date"
              tick={{ fill: '#64748B', fontSize: 11, fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              dy={10}
            />
            <YAxis
              domain={[0, 100]}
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
              formatter={(value: number, name: string) => {
                if (name === 'score') return [`${value}/100`, 'Avg Score'];
                if (name === 'scans') return [value, 'Scans'];
                return [value, name];
              }}
              cursor={{ stroke: 'rgba(0, 229, 255, 0.2)', strokeWidth: 1 }}
            />
            <Area
              type="monotone"
              dataKey="score"
              stroke="#00E5FF"
              strokeWidth={2.5}
              fill="url(#scoreGradient)"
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
