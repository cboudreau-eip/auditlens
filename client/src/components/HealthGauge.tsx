/**
 * AuditLens Health Gauge — Star Wars Targeting Computer Edition
 * Holographic arc gauge with lightsaber color coding and Orbitron typography
 */
import { useEffect, useState } from "react";

const RADIUS = 72;
const STROKE = 8;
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
  if (score >= 90) return "OPTIMAL";
  if (score >= 70) return "NOMINAL";
  if (score >= 50) return "CAUTION";
  if (score >= 30) return "WARNING";
  return "CRITICAL";
}

function getScoreColor(score: number): string {
  if (score >= 90) return "#39FF14";   // Rebel green
  if (score >= 70) return "#00D4FF";   // Lightsaber cyan
  if (score >= 50) return "#FFE81F";   // Crawl yellow
  if (score >= 30) return "#FF9500";   // Amber
  return "#FF3B3B";                     // Sith red
}

export default function HealthGauge({ score, errors, warnings, passed, loading }: HealthGaugeProps) {
  const [animated, setAnimated] = useState(false);
  const FILLED = ARC_LENGTH * (score / 100);
  const scoreColor = getScoreColor(score);

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 150);
    return () => clearTimeout(timer);
  }, []);

  if (loading) {
    return (
      <div className="card-dark p-5 flex flex-col h-full items-center justify-center">
        <div
          className="w-[180px] h-[180px] rounded-full animate-pulse"
          style={{ background: "rgba(0, 212, 255, 0.05)", border: "1px solid rgba(0, 212, 255, 0.1)" }}
        />
        <div
          className="flex items-center justify-between pt-4 w-full mt-4"
          style={{ borderTop: "1px solid rgba(0, 212, 255, 0.1)" }}
        >
          {[1, 2, 3].map(i => (
            <div key={i} className="text-center flex-1">
              <div className="h-2 w-12 rounded mx-auto mb-2" style={{ background: "rgba(0,212,255,0.08)" }} />
              <div className="h-5 w-8 rounded mx-auto" style={{ background: "rgba(0,212,255,0.08)" }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="card-dark p-5 flex flex-col h-full relative overflow-hidden">
      {/* Targeting grid overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.025]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(0,212,255,1) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,212,255,1) 1px, transparent 1px)
          `,
          backgroundSize: "20px 20px",
        }}
      />

      {/* Title */}
      <h3
        className="text-[9px] font-bold tracking-[0.2em] uppercase relative"
        style={{
          fontFamily: "'Share Tech Mono', ui-monospace",
          color: "rgba(0, 212, 255, 0.55)",
        }}
      >
        ◈ SYSTEM HEALTH INDEX
      </h3>

      {/* Gauge */}
      <div className="flex-1 flex items-center justify-center py-2 relative">
        <div className="relative">
          {/* Outer ring glow */}
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: `radial-gradient(circle, ${scoreColor}08 0%, transparent 70%)`,
            }}
          />
          <svg width="180" height="180" viewBox="0 0 180 180">
            {/* Background track */}
            <circle
              cx="90" cy="90" r={RADIUS}
              fill="none"
              stroke="rgba(0, 212, 255, 0.08)"
              strokeWidth={STROKE}
              strokeDasharray={`${ARC_LENGTH} ${CIRCUMFERENCE}`}
              strokeDashoffset={0}
              strokeLinecap="round"
              transform="rotate(135 90 90)"
            />
            {/* Secondary track tick marks */}
            {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
              const angle = (135 + pct * 270) * (Math.PI / 180);
              const innerR = RADIUS - STROKE - 4;
              const outerR = RADIUS - STROKE - 10;
              return (
                <line
                  key={i}
                  x1={90 + innerR * Math.cos(angle)}
                  y1={90 + innerR * Math.sin(angle)}
                  x2={90 + outerR * Math.cos(angle)}
                  y2={90 + outerR * Math.sin(angle)}
                  stroke="rgba(0, 212, 255, 0.25)"
                  strokeWidth="1.5"
                />
              );
            })}
            {/* Filled arc — lightsaber beam */}
            <circle
              cx="90" cy="90" r={RADIUS}
              fill="none"
              stroke={scoreColor}
              strokeWidth={STROKE}
              strokeDasharray={`${animated ? FILLED : 0} ${CIRCUMFERENCE}`}
              strokeDashoffset={0}
              strokeLinecap="round"
              transform="rotate(135 90 90)"
              style={{
                transition: 'stroke-dasharray 1.8s cubic-bezier(0.34, 1.56, 0.64, 1)',
                filter: `drop-shadow(0 0 8px ${scoreColor}BB) drop-shadow(0 0 20px ${scoreColor}55)`,
              }}
            />
            {/* Inner decorative ring */}
            <circle
              cx="90" cy="90" r={RADIUS - STROKE - 16}
              fill="none"
              stroke="rgba(0, 212, 255, 0.06)"
              strokeWidth="1"
            />
          </svg>

          {/* Center text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span
              className="text-[42px] font-black leading-none"
              style={{
                fontFamily: "'Orbitron', ui-sans-serif",
                color: score > 0 ? scoreColor : "rgba(0,212,255,0.3)",
                textShadow: score > 0
                  ? `0 0 20px ${scoreColor}88, 0 0 40px ${scoreColor}44`
                  : "none",
              }}
            >
              {score > 0 ? score : "—"}
            </span>
            <span
              className="text-[8px] font-bold tracking-[0.25em] uppercase mt-1"
              style={{
                fontFamily: "'Share Tech Mono', ui-monospace",
                color: score > 0 ? scoreColor : "rgba(0,212,255,0.3)",
                textShadow: score > 0 ? `0 0 8px ${scoreColor}88` : "none",
              }}
            >
              {score > 0 ? getScoreLabel(score) : "NO DATA"}
            </span>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div
        className="flex items-center justify-between pt-4"
        style={{ borderTop: "1px solid rgba(0, 212, 255, 0.1)" }}
      >
        {[
          { label: "ERRORS",   value: errors,   color: "#FF3B3B" },
          { label: "WARN",     value: warnings, color: "#FFE81F" },
          { label: "PASSED",   value: passed,   color: "#39FF14" },
        ].map(({ label, value, color }) => (
          <div key={label} className="text-center flex-1">
            <p
              className="text-[8px] font-bold tracking-[0.15em] uppercase"
              style={{ fontFamily: "'Share Tech Mono', ui-monospace", color: "rgba(0,212,255,0.4)" }}
            >
              {label}
            </p>
            <p
              className="text-base font-black mt-0.5"
              style={{
                fontFamily: "'Orbitron', ui-sans-serif",
                color,
                textShadow: `0 0 8px ${color}66`,
              }}
            >
              {value >= 10000 ? `${(value / 1000).toFixed(1)}k` : value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
