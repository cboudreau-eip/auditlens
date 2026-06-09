/**
 * NeonSEO Dashboard — Home Page
 * Now driven by real data from the dashboard stats API
 */
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import HealthGauge from "@/components/HealthGauge";
import StatCards from "@/components/StatCards";
import ScoreTimelineChart from "@/components/RankingsChart";
import RecentActivity from "@/components/KeywordsTable";
import FloatingActionButton from "@/components/FloatingActionButton";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";

export default function Home() {
  let { user, loading: authLoading, isAuthenticated, logout } = useAuth();

  const { data: stats, isLoading } = trpc.dashboard.stats.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  const avgScore = stats?.avgScore ?? 0;
  const totalErrors = stats?.totalErrors ?? 0;
  const totalWarnings = stats?.totalWarnings ?? 0;
  const totalPassed = stats?.totalPassed ?? 0;
  const totalScans = stats?.totalScans ?? 0;
  const totalPagesScanned = stats?.totalPagesScanned ?? 0;
  const projectCount = stats?.projectCount ?? 0;
  const sitemapCount = stats?.sitemapCount ?? 0;
  const timeline = stats?.scoreTimeline ?? [];
  const recentAudits = stats?.recentAudits ?? [];

  return (
    <div className="min-h-screen" style={{ background: 'var(--sw-void)' }}>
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
            <HealthGauge
              score={avgScore}
              errors={totalErrors}
              warnings={totalWarnings}
              passed={totalPassed}
              loading={isLoading}
            />
            <StatCards
              totalScans={totalScans}
              totalPagesScanned={totalPagesScanned}
              projectCount={projectCount}
              sitemapCount={sitemapCount}
              loading={isLoading}
            />
          </div>
          {/* Note: StatCards renders 3 separate <div> children that slot into cols 2-4 of the 4-col grid */}

          {/* Row 2: Score Timeline */}
          <div className="mb-5">
            <ScoreTimelineChart data={timeline} loading={isLoading} />
          </div>

          {/* Row 3: Recent Activity */}
          <RecentActivity audits={recentAudits} loading={isLoading} />
        </main>
      </div>

      {/* Floating Action Button */}
      <FloatingActionButton />
    </div>
  );
}
