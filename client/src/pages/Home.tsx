/**
 * AuditLens Dashboard — Home Page
 * Layout: Fixed sidebar (220px) + scrollable main content
 * Grid: Row 1 = HealthGauge + 3 StatCards (equal height)
 *        Row 2 = Rankings Chart (full width)
 *        Row 3 = Keywords Table (full width)
 */
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import HealthGauge from "@/components/HealthGauge";
import StatCards from "@/components/StatCards";
import RankingsChart from "@/components/RankingsChart";
import KeywordsTable from "@/components/KeywordsTable";
import FloatingActionButton from "@/components/FloatingActionButton";

export default function Home() {
  return (
    <div className="min-h-screen" style={{ background: '#0B1120' }}>
      {/* Sidebar */}
      <Sidebar />

      {/* Main content area */}
      <div className="ml-[220px] min-h-screen flex flex-col">
        {/* Top Bar */}
        <TopBar />

        {/* Dashboard Content */}
        <main className="px-6 pb-8 flex-1">
          {/* Row 1: Health Gauge + 3 Stat Cards — all same height */}
          <div className="grid grid-cols-4 gap-5 mb-5" style={{ gridAutoRows: '1fr' }}>
            <HealthGauge />
            <StatCards />
          </div>

          {/* Row 2: Rankings Over Time */}
          <div className="mb-5">
            <RankingsChart />
          </div>

          {/* Row 3: Top Performing Keywords */}
          <KeywordsTable />
        </main>
      </div>

      {/* Floating Action Button */}
      <FloatingActionButton />
    </div>
  );
}
