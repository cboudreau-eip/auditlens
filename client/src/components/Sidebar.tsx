/**
 * AuditLens Sidebar
 * Design: Dark navy sidebar with neon cyan active indicator
 * Fixed left, ~220px wide
 */
import {
  LayoutDashboard,
  Key,
  Link2,
  Search,
  Users,
  BarChart3,
  HelpCircle,
  LogOut,
} from "lucide-react";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", active: true },
  { icon: Key, label: "Keywords", active: false },
  { icon: Link2, label: "Backlinks", active: false },
  { icon: Search, label: "Site Audit", active: false },
  { icon: Users, label: "Competitors", active: false },
  { icon: BarChart3, label: "Reports", active: false },
];

export default function Sidebar() {
  return (
    <aside className="fixed left-0 top-0 bottom-0 w-[220px] flex flex-col z-50"
      style={{ background: '#0B1120' }}
    >
      {/* Brand */}
      <div className="px-6 pt-6 pb-8">
        <h1 className="text-xl font-extrabold tracking-tight" style={{ color: '#00E5FF' }}>
          <span className="neon-text-cyan">AuditLens</span>
        </h1>
        <p className="text-[10px] font-semibold tracking-[0.2em] uppercase mt-0.5" style={{ color: '#64748B' }}>
          SEO Health Platform
        </p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3">
        <ul className="space-y-1">
          {navItems.map((item) => (
            <li key={item.label} className="relative">
              {item.active && (
                <div
                  className="absolute left-[-12px] top-1/2 -translate-y-1/2 w-[3px] h-8 rounded-r-full"
                  style={{ background: '#00E5FF', boxShadow: '0 0 8px rgba(0, 229, 255, 0.5)' }}
                />
              )}
              <button
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  item.active
                    ? 'text-[#00E5FF]'
                    : 'text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03]'
                }`}
                style={item.active ? { background: 'rgba(0, 229, 255, 0.08)' } : {}}
              >
                <item.icon size={18} strokeWidth={item.active ? 2.2 : 1.8} />
                <span>{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Pro Plan Card */}
      <div className="px-4 mb-6">
        <div className="rounded-xl p-4" style={{ background: 'rgba(0, 229, 255, 0.05)', border: '1px solid rgba(0, 229, 255, 0.1)' }}>
          <p className="text-xs font-bold tracking-wide" style={{ color: '#34D399' }}>
            PRO PLAN ACTIVE
          </p>
          <p className="text-[11px] mt-1.5 leading-relaxed" style={{ color: '#64748B' }}>
            Upgrade for deeper competitor analytics and weekly PDFs.
          </p>
          <button
            className="mt-3 w-full py-2 rounded-lg text-xs font-semibold transition-all"
            style={{
              background: 'linear-gradient(135deg, #00E5FF 0%, #0891B2 100%)',
              color: '#0B1120',
            }}
          >
            Upgrade to Pro
          </button>
        </div>
      </div>

      {/* Bottom Links */}
      <div className="px-3 pb-6 space-y-1">
        <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03] transition-all">
          <HelpCircle size={18} strokeWidth={1.8} />
          <span>Help</span>
        </button>
        <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.03] transition-all">
          <LogOut size={18} strokeWidth={1.8} />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
