import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { SnapshotProvider } from "./contexts/SnapshotContext";
import Home from "./pages/Home";
import SiteAudit from "./pages/SiteAudit";
import BulkAudit from "./pages/BulkAudit";
import RobotsTxt from "./pages/RobotsTxt";
import Redirects from "./pages/Redirects";
import OrphanPages from "./pages/OrphanPages";
import OrphanScan from "./pages/OrphanScan";
import OrphanProject from "./pages/OrphanProject";
import DuplicateContent from "./pages/DuplicateContent";
import Projects from "./pages/Projects";
import ProjectDetail from "./pages/ProjectDetail";
import ThinContent from "./pages/ThinContent";
import PageSpeed from "./pages/PageSpeed";

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/site-audit"} component={SiteAudit} />
      <Route path={"/bulk-audit"} component={BulkAudit} />
      <Route path={"/robots-txt"} component={RobotsTxt} />
      <Route path={"/redirects"} component={Redirects} />
      <Route path={"/orphan-pages"} component={OrphanPages} />
      <Route path={"/orphan-pages/scan"} component={OrphanScan} />
      <Route path={"/orphan-pages/project/:id"} component={OrphanProject} />
      <Route path={"/duplicates"} component={DuplicateContent} />
      <Route path={"/thin-content"} component={ThinContent} />
      <Route path={"/page-speed"} component={PageSpeed} />
      <Route path={"/projects"} component={Projects} />
      <Route path={"/projects/:id"} component={ProjectDetail} />
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <SnapshotProvider>
            <Router />
          </SnapshotProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
