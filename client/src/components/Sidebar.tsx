/**
 * AuditLens Sidebar — Star Wars Edition
 * Design: Deep space black, Orbitron brand, lightsaber cyan active indicator,
 *         holographic glow on active items, targeting-computer feel
 */
import React from "react";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Key,
  Search,
  Layers,
  Users,
  BarChart3,
  FileText,
  AlignLeft,
  HelpCircle,
  LogOut,
  Link2,
  Unlink,
  Copy,
  FolderOpen,
  Gauge,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard",   path: "/",
    active: ["#00D4FF", "#00FFC8"], dimmed: ["#1E3A5F", "#1A4A3A"] },
  { icon: FolderOpen,      label: "Projects",    path: "/projects",
    active: ["#FFE81F", "#00D4FF"], dimmed: ["#4A3E00", "#1E3A5F"] },
  { icon: Key,             label: "Keywords",    path: "/keywords",
    active: ["#FFE81F", "#FF9500"], dimmed: ["#4A3E00", "#4A2500"] },
  { icon: Search,          label: "Page Audit",  path: "/site-audit",
    active: ["#00D4FF", "#00FFC8"], dimmed: ["#1E3A5F", "#1A4A3A"] },
  { icon: Layers,          label: "Bulk Audit",  path: "/bulk-audit",
    active: ["#A78BFA", "#00D4FF"], dimmed: ["#3B2A6B", "#1E3A5F"] },
  { icon: FileText,        label: "Robots.txt",  path: "/robots-txt",
    active: ["#FFE81F", "#FF3B3B"], dimmed: ["#4A3E00", "#4A1010"] },
  { icon: Link2,           label: "Redirects",   path: "/redirects",
    active: ["#00D4FF", "#A78BFA"], dimmed: ["#1E3A5F", "#3B2A6B"] },
  { icon: Unlink,          label: "Orphan Pages",path: "/orphan-pages",
    active: ["#FF3B3B", "#FF6B6B"], dimmed: ["#4A1010", "#3A1818"] },
  { icon: Copy,            label: "Duplicates",  path: "/duplicates",
    active: ["#A78BFA", "#FF3B3B"], dimmed: ["#3B2A6B", "#4A1010"] },
  { icon: AlignLeft,       label: "Thin Content",path: "/thin-content",
    active: ["#FFE81F", "#39FF14"], dimmed: ["#4A3E00", "#1A4A10"] },
  { icon: Gauge,           label: "PageSpeed",   path: "/page-speed",
    active: ["#00D4FF", "#00FFC8"], dimmed: ["#1E3A5F", "#1A4A3A"] },
  { icon: Users,           label: "Competitors", path: "/competitors",
    active: ["#60A5FA", "#3B82F6"], dimmed: ["#1E3A5F", "#1E3A5F"] },
  { icon: BarChart3,       label: "Reports",     path: "/reports",
    active: ["#FFE81F", "#FF3B3B"], dimmed: ["#4A3E00", "#4A1010"] },
];

const bottomItems = [
  { icon: HelpCircle, label: "Help",   active: ["#8B9CC8", "#B0BDD8"], dimmed: ["#2A3A5A", "#2A3A5A"] },
  { icon: LogOut,     label: "Logout", active: ["#8B9CC8", "#B0BDD8"], dimmed: ["#2A3A5A", "#2A3A5A"] },
];

function gradientId(label: string, isActive: boolean) {
  const base = label.toLowerCase().replace(/[\s.]/g, "-");
  return isActive ? `sw-icon-${base}-active` : `sw-icon-${base}`;
}

function GradientIcon({
  Icon, label, active, dimmed, size = 17, strokeWidth = 1.8, isActive = false,
}: {
  Icon: LucideIcon; label: string; active: [string, string]; dimmed: [string, string];
  size?: number; strokeWidth?: number; isActive?: boolean;
}) {
  const id = gradientId(label, isActive);
  const colors = isActive ? active : dimmed;

  return (
    <span
      className="relative inline-flex items-center justify-center transition-all duration-300"
      style={{
        width: size, height: size,
        filter: isActive
          ? `drop-shadow(0 0 5px ${active[0]}99) drop-shadow(0 0 12px ${active[0]}44)`
          : "none",
        opacity: isActive ? 1 : 0.55,
      }}
    >
      <svg width={0} height={0} className="absolute">
        <defs>
          <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colors[0]} />
            <stop offset="100%" stopColor={colors[1]} />
          </linearGradient>
        </defs>
      </svg>
      <Icon size={size} strokeWidth={isActive ? 2.2 : strokeWidth} style={{ stroke: `url(#${id})` }} />
    </span>
  );
}

export default function Sidebar() {
  const [location] = useLocation();

  return (
    <aside
      className="fixed left-0 top-0 bottom-0 w-[220px] flex flex-col z-50"
      style={{
        background: "linear-gradient(180deg, #04060D 0%, #070B14 50%, #04060D 100%)",
        borderRight: "1px solid rgba(0, 212, 255, 0.1)",
        boxShadow: "4px 0 30px rgba(0, 0, 0, 0.6), inset -1px 0 0 rgba(0, 212, 255, 0.05)",
      }}
    >
      {/* Subtle targeting grid overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(0, 212, 255, 1) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0, 212, 255, 1) 1px, transparent 1px)
          `,
          backgroundSize: "30px 30px",
        }}
      />

      {/* Brand */}
      <div className="relative px-5 pt-6 pb-7">
        <Link href="/">
          <div className="cursor-pointer">
            <h1
              className="text-lg font-black tracking-widest cursor-pointer"
              style={{
                fontFamily: "'Orbitron', ui-sans-serif",
                color: "#00D4FF",
                textShadow: "0 0 12px rgba(0, 212, 255, 0.7), 0 0 30px rgba(0, 212, 255, 0.3)",
                letterSpacing: "0.15em",
              }}
            >
              AUDITLENS
            </h1>
            <div className="flex items-center gap-2 mt-1">
              {/* Lightsaber divider line */}
              <div
                className="flex-1 h-px"
                style={{
                  background: "linear-gradient(to right, rgba(0, 212, 255, 0.6), rgba(0, 212, 255, 0.1), transparent)",
                  boxShadow: "0 0 4px rgba(0, 212, 255, 0.4)",
                }}
              />
            </div>
            <p
              className="text-[9px] font-semibold tracking-[0.25em] uppercase mt-1.5"
              style={{
                fontFamily: "'Share Tech Mono', ui-monospace",
                color: "rgba(0, 212, 255, 0.45)",
              }}
            >
              SEO INTEL SYSTEM
            </p>
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="relative flex-1 px-3 overflow-y-auto">
        <ul className="space-y-0.5">
          {navItems.map((item) => {
            const isActive = location === item.path;
            const isPlaceholder = ![
              "/", "/site-audit", "/bulk-audit", "/robots-txt", "/redirects",
              "/orphan-pages", "/duplicates", "/thin-content", "/page-speed", "/projects",
            ].includes(item.path);

            const inner = (
              <>
                <GradientIcon
                  Icon={item.icon}
                  label={item.label}
                  active={item.active as [string, string]}
                  dimmed={item.dimmed as [string, string]}
                  isActive={isActive}
                />
                <span
                  className="text-[12.5px] font-medium tracking-wide"
                  style={{
                    fontFamily: isActive ? "'Share Tech Mono', ui-monospace" : "'Inter', ui-sans-serif",
                    color: isActive ? "#00D4FF" : "#8B9CC8",
                    textShadow: isActive ? "0 0 8px rgba(0, 212, 255, 0.5)" : "none",
                    letterSpacing: isActive ? "0.08em" : "0.02em",
                    transition: "all 0.2s ease",
                  }}
                >
                  {item.label}
                </span>
              </>
            );

            return (
              <React.Fragment key={item.label}>
                <li className="relative">
                  {/* Active lightsaber indicator */}
                  {isActive && (
                    <div
                      className="absolute left-[-12px] top-1/2 -translate-y-1/2 w-[2px] h-7 rounded-r-full"
                      style={{
                        background: "linear-gradient(180deg, #00FFC8, #00D4FF, #00FFC8)",
                        boxShadow: "0 0 8px rgba(0, 212, 255, 0.8), 0 0 20px rgba(0, 212, 255, 0.4)",
                      }}
                    />
                  )}
                  {isPlaceholder ? (
                    <button
                      onClick={() => toast("Feature coming soon")}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-200"
                      style={isActive ? {
                        background: "linear-gradient(90deg, rgba(0, 212, 255, 0.1), rgba(0, 212, 255, 0.03))",
                        border: "1px solid rgba(0, 212, 255, 0.15)",
                        boxShadow: "inset 0 0 20px rgba(0, 212, 255, 0.04)",
                      } : {}}
                    >
                      {inner}
                    </button>
                  ) : (
                    <Link href={item.path}>
                      <div
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-200 cursor-pointer group"
                        style={isActive ? {
                          background: "linear-gradient(90deg, rgba(0, 212, 255, 0.1), rgba(0, 212, 255, 0.03))",
                          border: "1px solid rgba(0, 212, 255, 0.15)",
                          boxShadow: "inset 0 0 20px rgba(0, 212, 255, 0.04)",
                        } : {}}
                        onMouseEnter={(e) => {
                          if (!isActive) {
                            (e.currentTarget as HTMLElement).style.background = "rgba(0, 212, 255, 0.04)";
                            (e.currentTarget as HTMLElement).style.border = "1px solid rgba(0, 212, 255, 0.06)";
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!isActive) {
                            (e.currentTarget as HTMLElement).style.background = "";
                            (e.currentTarget as HTMLElement).style.border = "";
                          }
                        }}
                      >
                        {inner}
                      </div>
                    </Link>
                  )}
                </li>
                {/* Separator after Projects */}
                {item.label === "Projects" && (
                  <li aria-hidden="true">
                    <div
                      className="my-2 mx-2"
                      style={{
                        height: "1px",
                        background: "linear-gradient(to right, rgba(0,212,255,0.25), rgba(0,212,255,0.08), transparent)",
                        boxShadow: "0 0 4px rgba(0, 212, 255, 0.15)",
                      }}
                    />
                  </li>
                )}
              </React.Fragment>
            );
          })}
        </ul>
      </nav>

      {/* Bottom links */}
      <div className="relative px-3 pb-5 pt-3 space-y-0.5"
        style={{ borderTop: "1px solid rgba(0, 212, 255, 0.08)" }}
      >
        {bottomItems.map((item) => (
          <button
            key={item.label}
            onClick={() => toast("Feature coming soon")}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md transition-all duration-200"
            style={{ color: "#8B9CC8" }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = "rgba(0, 212, 255, 0.04)";
              (e.currentTarget as HTMLElement).style.color = "#B0BDD8";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = "";
              (e.currentTarget as HTMLElement).style.color = "#8B9CC8";
            }}
          >
            <GradientIcon
              Icon={item.icon}
              label={item.label}
              active={item.active as [string, string]}
              dimmed={item.dimmed as [string, string]}
            />
            <span className="text-[12.5px] font-medium tracking-wide">{item.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
