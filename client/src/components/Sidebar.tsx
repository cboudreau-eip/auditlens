/**
 * AuditLens Sidebar
 * Design: Dark navy sidebar with neon cyan active indicator
 * Fixed left, ~220px wide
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

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/" },
  { icon: Key, label: "Keywords", path: "/keywords" },
  { icon: Search, label: "Site Audit", path: "/site-audit" },
  { icon: Layers, label: "Bulk Audit", path: "/bulk-audit" },
  { icon: FileText, label: "Robots.txt", path: "/robots-txt" },
  { icon: Link2, label: "Redirects", path: "/redirects" },
  { icon: Unlink, label: "Orphan Pages", path: "/orphan-pages" },
  { icon: Copy, label: "Duplicates", path: "/duplicates" },
  { icon: FolderOpen, label: "Projects", path: "/projects" },
  { icon: Users, label: "Competitors", path: "/competitors" },
  { icon: BarChart3, label: "Reports", path: "/reports" },
];

export default function Sidebar() {
  const [location] = useLocation();

  return (
    <aside className="fixed left-0 top-0 bottom-0 w-[220px] flex flex-col z-50"
      style={{ background: '#0B1120' }}
    >
      {/* Brand */}
      <div className="px-6 pt-6 pb-8">
        <Link href="/">
          <h1 className="text-xl font-extrabold tracking-tight cursor-pointer" style={{ color: '#00E5FF' }}>
            <span className="neon-text-cyan">AuditLens</span>
          </h1>
        </Link>
        <p className="text-[10px] font-semibold tracking-[0.2em] uppercase mt-0.5" style={{ color: '#64748B' }}>
          SEO Health Platform
        </p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const isActive = location === item.path;
            const isPlaceholder = !["/", "/site-audit", "/bulk-audit", "/robots-txt", "/redirects", "/orphan-pages", "/duplicates", "/projects"].includes(item.path);

            return (
              <li key={item.label} className="relative">
                {isActive && (
                  <div
                    className="absolute left-[-12px] top-1/2 -translate-y-1/2 w-[3px] h-8 rounded-r-full"
                    style={{ background: '#00E5FF', boxShadow: '0 0 8px rgba(0, 229, 255, 0.5)' }}
                  />
                )}
                {isPlaceholder ? (
                  <button
                    onClick={() => toast("Feature coming soon")}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      isActive
                        ? 'text-[#00E5FF]'
                        : 'text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03]'
                    }`}
                    style={isActive ? { background: 'rgba(0, 229, 255, 0.08)' } : {}}
                  >
                    <item.icon size={18} strokeWidth={isActive ? 2.2 : 1.8} />
                    <span>{item.label}</span>
                  </button>
                ) : (
                  <Link href={item.path}>
                    <div
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                        isActive
                          ? 'text-[#00E5FF]'
                          : 'text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03]'
                      }`}
                      style={isActive ? { background: 'rgba(0, 229, 255, 0.08)' } : {}}
                    >
                      <item.icon size={18} strokeWidth={isActive ? 2.2 : 1.8} />
                      <span>{item.label}</span>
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
        <button
          onClick={() => toast("Feature coming soon")}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03] transition-all"
        >
          <HelpCircle size={18} strokeWidth={1.8} />
          <span>Help</span>
        </button>
        <button
          onClick={() => toast("Feature coming soon")}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03] transition-all"
        >
          <LogOut size={18} strokeWidth={1.8} />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
