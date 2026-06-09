/**
 * AuditLens Score Timeline — Star Wars Holographic Display Edition
 */
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip,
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
    date: new Date(d.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    score: d.avgScore,
    scans: d.scanCount,
  }));

  if (loading) {
    return (
      <div className="card-dark p-6">
        <div className="h-4 w-48 rounded mb-6 animate-pulse" style={{ background: "rgba(0,212,255,0.06)" }} />
        <div className="h-[240px] rounded animate-pulse" style={{ background: "rgba(0,212,255,0.02)" }} />
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <div className="card-dark p-6">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h3
              className="text-base font-bold"
              style={{ fontFamily: "'Orbitron', ui-sans-serif", color: "#00D4FF", letterSpacing: "0.08em" }}
            >
              SCORE TIMELINE
            </h3>
            <p className="text-[12px] mt-1" style={{ fontFamily: "'Share Tech Mono', ui-monospace", color: "rgba(0,212,255,0.4)" }}>
              Average audit scores — last 30 days
            </p>
          </div>
        </div>
        <div className="h-[240px] flex items-center justify-center">
          <div className="text-center">
            <p className="text-sm" style={{ fontFamily: "'Share Tech Mono', ui-monospace", color: "rgba(0,212,255,0.35)" }}>
              NO SCAN DATA AVAILABLE
            </p>
            <p className="text-xs mt-1" style={{ color: "rgba(0,212,255,0.2)" }}>
              Run audits to populate the timeline
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card-dark p-6 relative overflow-hidden">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h3
            className="text-base font-bold"
            style={{ fontFamily: "'Orbitron', ui-sans-serif", color: "#00D4FF", letterSpacing: "0.08em" }}
          >
            SCORE TIMELINE
          </h3>
          <p
            className="text-[11px] mt-1"
            style={{ fontFamily: "'Share Tech Mono', ui-monospace", color: "rgba(0,212,255,0.4)" }}
          >
            Average audit scores — last 30 days
          </p>
        </div>
        <span
          className="text-[10px] px-3 py-1.5 rounded"
          style={{
            fontFamily: "'Share Tech Mono', ui-monospace",
            color: "rgba(0,212,255,0.6)",
            background: "rgba(0,212,255,0.06)",
            border: "1px solid rgba(0,212,255,0.12)",
            letterSpacing: "0.08em",
          }}
        >
          {data.length} DAY{data.length !== 1 ? "S" : ""}
        </span>
      </div>

      {/* Chart */}
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
            <defs>
              <linearGradient id="swScoreGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00D4FF" stopOpacity={0.35} />
                <stop offset="40%" stopColor="#00D4FF" stopOpacity={0.12} />
                <stop offset="100%" stopColor="#00D4FF" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="4 4"
              stroke="rgba(0, 212, 255, 0.06)"
              vertical={false}
            />
            <XAxis
              dataKey="date"
              tick={{ fill: "rgba(0,212,255,0.4)", fontSize: 10, fontFamily: "'Share Tech Mono', ui-monospace" }}
              axisLine={false}
              tickLine={false}
              dy={10}
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fill: "rgba(0,212,255,0.3)", fontSize: 9, fontFamily: "'Share Tech Mono', ui-monospace" }}
              axisLine={false}
              tickLine={false}
              dx={-5}
            />
            <Tooltip
              contentStyle={{
                background: "rgba(7, 11, 20, 0.97)",
                border: "1px solid rgba(0, 212, 255, 0.3)",
                borderRadius: "4px",
                color: "#D0D8EE",
                fontSize: "11px",
                fontFamily: "'Share Tech Mono', ui-monospace",
                boxShadow: "0 4px 20px rgba(0, 0, 0, 0.5), 0 0 20px rgba(0, 212, 255, 0.1)",
              }}
              formatter={(value: number, name: string) => {
                if (name === "score") return [`${value}/100`, "AVG SCORE"];
                if (name === "scans") return [value, "SCANS"];
                return [value, name];
              }}
              cursor={{ stroke: "rgba(0, 212, 255, 0.25)", strokeWidth: 1 }}
            />
            <Area
              type="monotone"
              dataKey="score"
              stroke="#00D4FF"
              strokeWidth={2}
              fill="url(#swScoreGradient)"
              dot={false}
              activeDot={{
                r: 5,
                fill: "#00D4FF",
                stroke: "#04060D",
                strokeWidth: 2,
                style: { filter: "drop-shadow(0 0 8px rgba(0, 212, 255, 0.8))" },
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
