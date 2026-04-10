/**
 * NeonSEO Site Health Observatory
 * Design: Large card with circular gauge (82 score), STABLE label, errors/warnings/pages stats
 * Gauge: 270° arc, neon cyan with glow, dark track
 */
import { useEffect, useState } from "react";

const SCORE = 82;
const RADIUS = 72;
const STROKE = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const ARC_LENGTH = CIRCUMFERENCE * 0.75;
const FILLED = ARC_LENGTH * (SCORE / 100);

export default function HealthGauge() {
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 100);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="card-dark p-5 flex flex-col h-full">
      {/* Title */}
      <h3 className="text-[10px] font-semibold tracking-[0.15em] uppercase text-[#94A3B8]">
        Site Health Observatory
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
              stroke="url(#gaugeGradient)"
              strokeWidth={STROKE}
              strokeDasharray={`${animated ? FILLED : 0} ${CIRCUMFERENCE}`}
              strokeDashoffset={0}
              strokeLinecap="round"
              transform="rotate(135 90 90)"
              style={{
                transition: 'stroke-dasharray 1.5s ease-out',
                filter: 'drop-shadow(0 0 6px rgba(0, 229, 255, 0.6)) drop-shadow(0 0 14px rgba(0, 229, 255, 0.3))',
              }}
            />
            <defs>
              <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00E5FF" />
                <stop offset="100%" stopColor="#06B6D4" />
              </linearGradient>
            </defs>
          </svg>
          {/* Center text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[44px] font-extrabold text-white leading-none">{SCORE}</span>
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase mt-1" style={{ color: '#00E5FF' }}>
              Stable
            </span>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="flex items-center justify-between pt-4 border-t border-white/[0.06]">
        <div className="text-center flex-1">
          <p className="text-[10px] font-semibold tracking-[0.12em] uppercase text-[#64748B]">Errors</p>
          <p className="text-lg font-bold mt-0.5" style={{ color: '#F87171' }}>03</p>
        </div>
        <div className="text-center flex-1">
          <p className="text-[10px] font-semibold tracking-[0.12em] uppercase text-[#64748B]">Warnings</p>
          <p className="text-lg font-bold mt-0.5" style={{ color: '#FBBF24' }}>24</p>
        </div>
        <div className="text-center flex-1">
          <p className="text-[10px] font-semibold tracking-[0.12em] uppercase text-[#64748B]">Pages</p>
          <p className="text-lg font-bold mt-0.5 text-white">1.2k</p>
        </div>
      </div>
    </div>
  );
}
