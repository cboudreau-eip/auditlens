/**
 * NeonSEO Floating Action Button
 * Design: Cyan circle with "+" icon, bottom-right corner
 */
import { Plus } from "lucide-react";

export default function FloatingActionButton() {
  return (
    <button
      className="fixed bottom-8 right-8 w-14 h-14 rounded-full flex items-center justify-center transition-all hover:scale-105 z-50"
      style={{
        background: 'linear-gradient(135deg, #00E5FF 0%, #06B6D4 100%)',
        boxShadow: '0 4px 20px rgba(0, 229, 255, 0.4), 0 0 40px rgba(0, 229, 255, 0.15)',
        color: '#0B1120',
      }}
    >
      <Plus size={24} strokeWidth={2.5} />
    </button>
  );
}
