/**
 * SnapshotContext
 * Provides a way to pass loaded snapshot data from ProjectDetail to tool pages.
 * 
 * Flow:
 * 1. User clicks "View Full Results" in ProjectDetail
 * 2. ProjectDetail fetches the full snapshot via tRPC, stores it in this context
 * 3. Navigation happens to the tool page (e.g. /orphan-scan?snapshot=123)
 * 4. Tool page reads the snapshot from context and rehydrates its UI
 * 5. A banner shows indicating the user is viewing historical data
 */
import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export interface SnapshotData {
  id: number;
  scanType: string;
  label: string;
  createdAt: string;
  resultJson: string; // The full JSON payload
}

interface SnapshotContextValue {
  /** The currently loaded snapshot, or null */
  snapshot: SnapshotData | null;
  /** Load a snapshot into context (called before navigation) */
  loadSnapshot: (data: SnapshotData) => void;
  /** Clear the snapshot (called when user dismisses the historical view) */
  clearSnapshot: () => void;
}

const SnapshotContext = createContext<SnapshotContextValue>({
  snapshot: null,
  loadSnapshot: () => {},
  clearSnapshot: () => {},
});

export function SnapshotProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<SnapshotData | null>(null);

  const loadSnapshot = useCallback((data: SnapshotData) => {
    setSnapshot(data);
  }, []);

  const clearSnapshot = useCallback(() => {
    setSnapshot(null);
  }, []);

  return (
    <SnapshotContext.Provider value={{ snapshot, loadSnapshot, clearSnapshot }}>
      {children}
    </SnapshotContext.Provider>
  );
}

export function useSnapshot() {
  return useContext(SnapshotContext);
}
