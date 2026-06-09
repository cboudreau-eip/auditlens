/**
 * AuditLens TopBar — Star Wars Edition
 * Design: Targeting computer search, holographic notification, Imperial user panel
 */
import { Search, Bell, Settings } from "lucide-react";

export default function TopBar() {
  return (
    <header
      className="flex items-center justify-between h-16 px-6"
      style={{
        background: "linear-gradient(90deg, rgba(4,6,13,0.95) 0%, rgba(7,11,20,0.98) 100%)",
        borderBottom: "1px solid rgba(0, 212, 255, 0.1)",
        boxShadow: "0 1px 20px rgba(0, 0, 0, 0.5), 0 0 40px rgba(0, 212, 255, 0.03)",
      }}
    >
      {/* Search — targeting computer style */}
      <div className="relative w-full max-w-[480px]">
        <Search
          size={14}
          className="absolute left-3.5 top-1/2 -translate-y-1/2"
          style={{ color: "rgba(0, 212, 255, 0.5)" }}
        />
        <input
          type="text"
          placeholder="ANALYZE DOMAIN OR KEYWORD..."
          className="w-full h-9 pl-10 pr-4 text-xs transition-all focus:outline-none"
          style={{
            fontFamily: "'Share Tech Mono', ui-monospace",
            background: "rgba(0, 212, 255, 0.04)",
            border: "1px solid rgba(0, 212, 255, 0.15)",
            borderRadius: "4px",
            color: "#B0BDD8",
            letterSpacing: "0.08em",
          }}
          onFocus={(e) => {
            e.currentTarget.style.border = "1px solid rgba(0, 212, 255, 0.4)";
            e.currentTarget.style.boxShadow = "0 0 12px rgba(0, 212, 255, 0.15), inset 0 0 8px rgba(0, 212, 255, 0.04)";
            e.currentTarget.style.background = "rgba(0, 212, 255, 0.07)";
          }}
          onBlur={(e) => {
            e.currentTarget.style.border = "1px solid rgba(0, 212, 255, 0.15)";
            e.currentTarget.style.boxShadow = "";
            e.currentTarget.style.background = "rgba(0, 212, 255, 0.04)";
          }}
        />
      </div>

      {/* Right side */}
      <div className="flex items-center gap-3">
        {/* Notification bell */}
        <button
          className="relative p-2 rounded transition-all duration-200"
          style={{ color: "rgba(0, 212, 255, 0.5)" }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = "#00D4FF";
            (e.currentTarget as HTMLElement).style.background = "rgba(0, 212, 255, 0.08)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = "rgba(0, 212, 255, 0.5)";
            (e.currentTarget as HTMLElement).style.background = "";
          }}
        >
          <Bell size={17} strokeWidth={1.6} />
          <span
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full"
            style={{
              background: "#39FF14",
              boxShadow: "0 0 6px rgba(57, 255, 20, 0.8)",
            }}
          />
        </button>

        {/* Settings */}
        <button
          className="p-2 rounded transition-all duration-200"
          style={{ color: "rgba(0, 212, 255, 0.5)" }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = "#00D4FF";
            (e.currentTarget as HTMLElement).style.background = "rgba(0, 212, 255, 0.08)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = "rgba(0, 212, 255, 0.5)";
            (e.currentTarget as HTMLElement).style.background = "";
          }}
        >
          <Settings size={17} strokeWidth={1.6} />
        </button>

        {/* Divider */}
        <div
          className="w-px h-7"
          style={{ background: "rgba(0, 212, 255, 0.12)" }}
        />

        {/* User */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p
              className="text-xs font-semibold tracking-wide"
              style={{
                fontFamily: "'Share Tech Mono', ui-monospace",
                color: "#D0D8EE",
                letterSpacing: "0.05em",
              }}
            >
              Charlie Boudreau
            </p>
            <p
              className="text-[10px] tracking-widest uppercase"
              style={{
                fontFamily: "'Share Tech Mono', ui-monospace",
                color: "rgba(0, 212, 255, 0.45)",
                letterSpacing: "0.15em",
              }}
            >
              Senior SEO Analyst
            </p>
          </div>
          {/* Avatar — holographic circle */}
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold"
            style={{
              background: "linear-gradient(135deg, rgba(0, 212, 255, 0.2) 0%, rgba(0, 255, 200, 0.15) 100%)",
              border: "1px solid rgba(0, 212, 255, 0.4)",
              boxShadow: "0 0 12px rgba(0, 212, 255, 0.3), inset 0 0 8px rgba(0, 212, 255, 0.1)",
              color: "#00D4FF",
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>
        </div>
      </div>
    </header>
  );
}
