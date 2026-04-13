/**
 * NeonSEO Site Health Observatory
 * Now accepts real data via props from the dashboard stats query
 */
import { useEffect, useState } from "react";

const RADIUS = 72;
const STROKE = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const ARC_LENGTH = CIRCUMFERENCE * 0.75;

interface HealthGaugeProps {
  score: number;
  errors: number;
  warnings: number;
  passed: number;
  loading?: boolean;
}

function getScoreLabel(score: number): string {
  if (score >= 90) return "Excellent";
  if (score >= 70) return "Good";
  if (score >= 50) return "Fair";
  if (score >= 30) return "Poor";
  return "Critical";
}

function getScoreColor(score: number): string {
  if (score >= 90) return "#34D399";
  if (score >= 70) return "#00E5FF";
  if (score >= 50) return "#FBBF24";
  if (score >= 30) return "#FB923C";
  return "#F87171";
}

export default function HealthGauge({ score, errors, warnings, passed, loading }: HealthGaugeProps) {
  const [animated, setAnimated] = useState(false);
  const FILLED = ARC_LENGTH * (score / 100);
  const scoreColor = getScoreColor(score);

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 100);
    return () => clearTimeout(timer);
  }, []);

  if (loading) {
    return (
      <div className="card-dark p-5 flex flex-col h-full items-center justify-center">
        <div className="w-[180px] h-[180px] rounded-full bg-white/[0.04] animate-pulse" />
        <div className="flex items-center justify-between pt-4 border-t border-white/[0.06] w-full mt-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="text-center flex-1">
              <div className="h-3 w-12 bg-white/[0.06] rounded mx-auto mb-2" />
              <div className="h-6 w-8 bg-white/[0.06] rounded mx-auto" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="card-dark p-5 flex flex-col h-full">
      {/* Title */}
      <h3 className="text-[10px] font-semibold tracking-[0.15em] uppercase text-[#94A3B8]">
        Average Health Score
      </h3>

      {/* Gauge */}
      <div className="flex-1 flex items-center justify-center py-2">
        <div className="relative">
          <svg width="180" height="180" viewBox="0 0 180 180">
            {/* Background track */}
            <circle
              cx="90"
              cy="90"
              r={RADIUS}
              fill="none"
              stroke="#1E293B"
              strokeWidth={STROKE}
              strokeDasharray={`${ARC_LENGTH} ${CIRCUMFERENCE}`}
              strokeDashoffset={0}
              strokeLinecap="round"
              transform="rotate(135 90 90)"
            />
            {/* Filled arc */}
            <circle
              cx="90"
              cy="90"
              r={RADIUS}
              fill="none"
              stroke={scoreColor}
              strokeWidth={STROKE}
              strokeDasharray={`${animated ? FILLED : 0} ${CIRCUMFERENCE}`}
              strokeDashoffset={0}
              strokeLinecap="round"
              transform="rotate(135 90 90)"
              style={{
                transition: 'stroke-dasharray 1.5s ease-out',
                filter: `drop-shadow(0 0 6px ${scoreColor}99) drop-shadow(0 0 14px ${scoreColor}4D)`,
              }}
            />
          </svg>
          {/* Center text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[44px] font-extrabold text-white leading-none">
              {score > 0 ? score : "—"}
            </span>
            <span
              className="text-[10px] font-bold tracking-[0.2em] uppercase mt-1"
              style={{ color: scoreColor }}
            >
              {score > 0 ? getScoreLabel(score) : "No Data"}
            </span>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="flex items-center justify-between pt-4 border-t border-white/[0.06]">
        <div className="text-center flex-1">
          <p className="text-[10px] font-semibold tracking-[0.12em] uppercase text-[#64748B]">Errors</p>
          <p className="text-lg font-bold mt-0.5" style={{ color: '#F87171' }}>
            {errors.toLocaleString()}
          </p>
        </div>
        <div className="text-center flex-1">
          <p className="text-[10px] font-semibold tracking-[0.12em] uppercase text-[#64748B]">Warnings</p>
          <p className="text-lg font-bold mt-0.5" style={{ color: '#FBBF24' }}>
            {warnings.toLocaleString()}
          </p>
        </div>
        <div className="text-center flex-1">
          <p className="text-[10px] font-semibold tracking-[0.12em] uppercase text-[#64748B]">Passed</p>
          <p className="text-lg font-bold mt-0.5" style={{ color: '#34D399' }}>
            {passed.toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
}
