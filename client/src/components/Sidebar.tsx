/**
 * AuditLens Sidebar
 * Design: Dark navy sidebar with neon cyan active indicator
 * Fixed left, ~220px wide — gradient-colored icons
 * Active icons: full-brightness gradient + subtle glow
 * Inactive icons: desaturated/dimmed gradient
 * Uses wouter for client-side navigation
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

/**
 * Each nav item has two gradient sets:
 *   active  — vivid, saturated colors
 *   dimmed  — muted, lower-opacity versions for inactive state
 */
const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/",
    active: ["#00E5FF", "#A855F7"], dimmed: ["#0891A2", "#5B21B6"] },
  { icon: FolderOpen, label: "Projects", path: "/projects",
    active: ["#2DD4BF", "#4ADE80"], dimmed: ["#115E59", "#166534"] },
  { icon: Key, label: "Keywords", path: "/keywords",
    active: ["#FCD34D", "#F97316"], dimmed: ["#A16207", "#9A3412"] },
  { icon: Search, label: "Site Audit", path: "/site-audit",
    active: ["#34D399", "#22D3EE"], dimmed: ["#166534", "#155E75"] },
  { icon: Layers, label: "Bulk Audit", path: "/bulk-audit",
    active: ["#A5B4FC", "#D946EF"], dimmed: ["#4338CA", "#86198F"] },
  { icon: FileText, label: "Robots.txt", path: "/robots-txt",
    active: ["#F472B6", "#FB923C"], dimmed: ["#9D174D", "#9A3412"] },
  { icon: Link2, label: "Redirects", path: "/redirects",
    active: ["#38BDF8", "#818CF8"], dimmed: ["#075985", "#4338CA"] },
  { icon: Unlink, label: "Orphan Pages", path: "/orphan-pages",
    active: ["#FB7185", "#FF4D6A"], dimmed: ["#9F1239", "#881337"] },
  { icon: Copy, label: "Duplicates", path: "/duplicates",
    active: ["#C084FC", "#F472B6"], dimmed: ["#6B21A8", "#9D174D"] },
  { icon: AlignLeft, label: "Thin Content", path: "/thin-content",
    active: ["#FACC15", "#A3E635"], dimmed: ["#854D0E", "#3F6212"] },
  { icon: Gauge, label: "PageSpeed", path: "/page-speed",
    active: ["#06B6D4", "#22D3EE"], dimmed: ["#155E75", "#0E7490"] },
  { icon: Users, label: "Competitors", path: "/competitors",
    active: ["#60A5FA", "#3B82F6"], dimmed: ["#1E40AF", "#1D4ED8"] },
  { icon: BarChart3, label: "Reports", path: "/reports",
    active: ["#FBBF24", "#EF4444"], dimmed: ["#92400E", "#991B1B"] },
];

const bottomItems = [
  { icon: HelpCircle, label: "Help", active: ["#CBD5E1", "#E2E8F0"], dimmed: ["#475569", "#64748B"] },
  { icon: LogOut, label: "Logout", active: ["#CBD5E1", "#E2E8F0"], dimmed: ["#475569", "#64748B"] },
];

/** Unique gradient ID per icon — separate IDs for active vs inactive to avoid flicker */
function gradientId(label: string, isActive: boolean) {
  const base = label.toLowerCase().replace(/[\s.]/g, "-");
  return isActive ? `icon-grad-${base}-active` : `icon-grad-${base}`;
}

/**
 * Renders a Lucide icon with an SVG gradient stroke.
 * Active state: full-brightness gradient + drop-shadow glow
 * Inactive state: dimmed gradient + reduced opacity
 */
function GradientIcon({
  Icon,
  label,
  active,
  dimmed,
  size = 18,
  strokeWidth = 1.8,
  isActive = false,
}: {
  Icon: LucideIcon;
  label: string;
  active: [string, string];
  dimmed: [string, string];
  size?: number;
  strokeWidth?: number;
  isActive?: boolean;
}) {
  const id = gradientId(label, isActive);
  const colors = isActive ? active : dimmed;

  return (
    <span
      className="relative inline-flex items-center justify-center transition-all duration-200"
      style={{
        width: size,
        height: size,
        filter: isActive
          ? `drop-shadow(0 0 4px ${active[0]}66) drop-shadow(0 0 8px ${active[1]}33)`
          : "none",
        opacity: isActive ? 1 : 0.7,
      }}
    >
      {/* Hidden SVG to define the gradient */}
      <svg width={0} height={0} className="absolute">
        <defs>
          <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colors[0]} />
            <stop offset="100%" stopColor={colors[1]} />
          </linearGradient>
        </defs>
      </svg>
      <Icon
        size={size}
        strokeWidth={isActive ? 2.2 : strokeWidth}
        style={{ stroke: `url(#${id})` }}
      />
    </span>
  );
}

export default function Sidebar() {
  const [location] = useLocation();

  return (
    <aside
      className="fixed left-0 top-0 bottom-0 w-[220px] flex flex-col z-50"
      style={{ background: "#0B1120" }}
    >
      {/* Brand */}
      <div className="px-6 pt-6 pb-8">
        <Link href="/">
          <h1
            className="text-xl font-extrabold tracking-tight cursor-pointer"
            style={{ color: "#00E5FF" }}
          >
            <span className="neon-text-cyan">AuditLens</span>
          </h1>
        </Link>
        <p
          className="text-[10px] font-semibold tracking-[0.2em] uppercase mt-0.5"
          style={{ color: "#64748B" }}
        >
          SEO Health Platform
        </p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const isActive = location === item.path;
            const isPlaceholder = ![
              "/",
              "/site-audit",
              "/bulk-audit",
              "/robots-txt",
              "/redirects",
              "/orphan-pages",
              "/duplicates",
              "/thin-content",
              "/page-speed",
              "/projects",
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
                <span>{item.label}</span>
              </>
            );

            return (
              <React.Fragment key={item.label}>
                <li className="relative">
                  {isActive && (
                    <div
                      className="absolute left-[-12px] top-1/2 -translate-y-1/2 w-[3px] h-8 rounded-r-full"
                      style={{
                        background: "#00E5FF",
                        boxShadow: "0 0 8px rgba(0, 229, 255, 0.5)",
                      }}
                    />
                  )}
                  {isPlaceholder ? (
                    <button
                      onClick={() => toast("Feature coming soon")}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                        isActive
                          ? "text-[#00E5FF]"
                          : "text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03]"
                      }`}
                      style={isActive ? { background: "rgba(0, 229, 255, 0.08)" } : {}}
                    >
                      {inner}
                    </button>
                  ) : (
                    <Link href={item.path}>
                      <div
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                          isActive
                            ? "text-[#00E5FF]"
                            : "text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03]"
                        }`}
                        style={isActive ? { background: "rgba(0, 229, 255, 0.08)" } : {}}
                      >
                        {inner}
                      </div>
                    </Link>
                  )}
                </li>
                {/* Separator after Projects group (Dashboard + Projects) */}
                {item.label === "Projects" && (
                  <li aria-hidden="true">
                    <div
                      className="my-2 mx-3"
                      style={{
                        height: "1px",
                        background: "linear-gradient(to right, rgba(0,229,255,0.18), rgba(168,85,247,0.12), transparent)",
                      }}
                    />
                  </li>
                )}
              </React.Fragment>
            );
          })}
        </ul>
      </nav>

      {/* Bottom Links */}
      <div className="px-3 pb-6 space-y-1">
        {bottomItems.map((item) => (
          <button
            key={item.label}
            onClick={() => toast("Feature coming soon")}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03] transition-all"
          >
            <GradientIcon
              Icon={item.icon}
              label={item.label}
              active={item.active as [string, string]}
              dimmed={item.dimmed as [string, string]}
            />
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
