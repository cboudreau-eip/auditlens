/**
 * AuditLens Floating Action Button — Star Wars Lightsaber Edition
 */
import { Plus } from "lucide-react";

export default function FloatingActionButton() {
  return (
    <button
      className="fixed bottom-8 right-8 w-12 h-12 rounded-full flex items-center justify-center z-50 transition-all duration-200"
      style={{
        background: "linear-gradient(135deg, rgba(0,212,255,0.2) 0%, rgba(0,255,200,0.15) 100%)",
        border: "1px solid rgba(0, 212, 255, 0.5)",
        boxShadow: "0 0 16px rgba(0, 212, 255, 0.5), 0 0 40px rgba(0, 212, 255, 0.2), inset 0 0 12px rgba(0, 212, 255, 0.1)",
        color: "#00D4FF",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.boxShadow =
          "0 0 24px rgba(0, 212, 255, 0.8), 0 0 60px rgba(0, 212, 255, 0.3), inset 0 0 16px rgba(0, 212, 255, 0.15)";
        (e.currentTarget as HTMLElement).style.transform = "scale(1.08)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.boxShadow =
          "0 0 16px rgba(0, 212, 255, 0.5), 0 0 40px rgba(0, 212, 255, 0.2), inset 0 0 12px rgba(0, 212, 255, 0.1)";
        (e.currentTarget as HTMLElement).style.transform = "scale(1)";
      }}
    >
      <Plus size={20} strokeWidth={2} style={{ filter: "drop-shadow(0 0 4px rgba(0,212,255,0.8))" }} />
    </button>
  );
}
