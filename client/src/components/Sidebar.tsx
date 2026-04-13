/**
 * AuditLens Sidebar
 * Design: Dark navy sidebar with neon cyan active indicator
 * Fixed left, ~220px wide — gradient-colored icons
 * Uses wouter for client-side navigation
 */
import {
  LayoutDashboard,
  Key,
  Search,
  Layers,
  Users,
  BarChart3,
  FileText,
  HelpCircle,
  LogOut,
  Link2,
  Unlink,
  Copy,
  FolderOpen,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";

/**
 * Each nav item gets its own gradient pair for visual distinction.
 * Gradients go from `from` → `to` (top-left to bottom-right).
 */
const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/", gradient: ["#00E5FF", "#7C3AED"] },
  { icon: Key, label: "Keywords", path: "/keywords", gradient: ["#FBBF24", "#F97316"] },
  { icon: Search, label: "Site Audit", path: "/site-audit", gradient: ["#34D399", "#06B6D4"] },
  { icon: Layers, label: "Bulk Audit", path: "/bulk-audit", gradient: ["#818CF8", "#C084FC"] },
  { icon: FileText, label: "Robots.txt", path: "/robots-txt", gradient: ["#F472B6", "#FB923C"] },
  { icon: Link2, label: "Redirects", path: "/redirects", gradient: ["#38BDF8", "#6366F1"] },
  { icon: Unlink, label: "Orphan Pages", path: "/orphan-pages", gradient: ["#FB7185", "#F43F5E"] },
  { icon: Copy, label: "Duplicates", path: "/duplicates", gradient: ["#A78BFA", "#EC4899"] },
  { icon: FolderOpen, label: "Projects", path: "/projects", gradient: ["#2DD4BF", "#34D399"] },
  { icon: Users, label: "Competitors", path: "/competitors", gradient: ["#60A5FA", "#3B82F6"] },
  { icon: BarChart3, label: "Reports", path: "/reports", gradient: ["#F59E0B", "#EF4444"] },
];

const bottomItems = [
  { icon: HelpCircle, label: "Help", gradient: ["#94A3B8", "#CBD5E1"] },
  { icon: LogOut, label: "Logout", gradient: ["#94A3B8", "#CBD5E1"] },
];

/** Unique gradient ID per icon to avoid SVG id collisions */
function gradientId(label: string) {
  return `icon-grad-${label.toLowerCase().replace(/[\s.]/g, "-")}`;
}

/**
 * Renders a Lucide icon with an SVG gradient fill.
 * The trick: we render an invisible SVG `<defs>` block with the gradient,
 * then apply it via `stroke="url(#id)"` on the icon.
 */
function GradientIcon({
  Icon,
  label,
  gradient,
  size = 18,
  strokeWidth = 1.8,
  isActive = false,
}: {
  Icon: React.ComponentType<any>;
  label: string;
  gradient: [string, string];
  size?: number;
  strokeWidth?: number;
  isActive?: boolean;
}) {
  const id = gradientId(label);

  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      {/* Hidden SVG just to define the gradient */}
      <svg width={0} height={0} className="absolute">
        <defs>
          <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isActive ? gradient[0] : gradient[0]} />
            <stop offset="100%" stopColor={isActive ? gradient[1] : gradient[1]} />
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
              "/projects",
            ].includes(item.path);

            const inner = (
              <>
                <GradientIcon
                  Icon={item.icon}
                  label={item.label}
                  gradient={item.gradient as [string, string]}
                  isActive={isActive}
                />
                <span>{item.label}</span>
              </>
            );

            return (
              <li key={item.label} className="relative">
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
              gradient={item.gradient as [string, string]}
            />
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
