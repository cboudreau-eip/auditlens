/**
 * NeonSEO Top Bar
 * Design: Search input left, notification + settings icons + user avatar right
 */
import { Search, Bell, Settings } from "lucide-react";

export default function TopBar() {
  return (
    <header className="flex items-center justify-between h-16 px-6">
      {/* Search */}
      <div className="relative w-full max-w-[480px]">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
        <input
          type="text"
          placeholder="Analyze domain or keyword..."
          className="w-full h-10 pl-10 pr-4 rounded-lg text-sm bg-[#111827] text-[#CBD5E1] placeholder-[#4B5563] border border-white/[0.06] focus:outline-none focus:border-[#00E5FF]/30 focus:ring-1 focus:ring-[#00E5FF]/20 transition-all"
        />
      </div>

      {/* Right side */}
      <div className="flex items-center gap-4">
        {/* Notification bell */}
        <button className="relative p-2 rounded-lg text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.04] transition-all">
          <Bell size={18} strokeWidth={1.8} />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full" style={{ background: '#34D399' }} />
        </button>

        {/* Settings */}
        <button className="p-2 rounded-lg text-[#94A3B8] hover:text-[#CBD5E1] hover:bg-white/[0.04] transition-all">
          <Settings size={18} strokeWidth={1.8} />
        </button>

        {/* Divider */}
        <div className="w-px h-8 bg-white/[0.06]" />

        {/* User */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-sm font-semibold text-[#F1F5F9]">Charlie Boudreau</p>
            <p className="text-[11px] text-[#64748B]">Senior SEO Analyst</p>
          </div>
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold" style={{ background: 'linear-gradient(135deg, #0891B2 0%, #00E5FF 100%)', color: '#0B1120' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>
        </div>
      </div>
    </header>
  );
}
