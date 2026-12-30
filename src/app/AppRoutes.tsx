import { lazy } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { AppShell } from "@/app/AppShell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

// Route pages are loaded on demand so the initial window does not parse the
// database workspace, terminal, or charts before the user opens them.
const OverviewPage = lazy(() =>
  import("@/features/dashboard/OverviewPage").then((module) => ({ default: module.OverviewPage })),
);
const DatabaseManagerPage = lazy(() =>
  import("@/features/databases/DatabaseManagerPage").then((module) => ({
    default: module.DatabaseManagerPage,
  })),
);
const FileManagerPage = lazy(() =>
  import("@/features/files/FileManagerPage").then((module) => ({
    default: module.FileManagerPage,
  })),
);
const HistoryPage = lazy(() =>
  import("@/features/history/HistoryPage").then((module) => ({ default: module.HistoryPage })),
);
const LogsPage = lazy(() =>
  import("@/features/logs/LogsPage").then((module) => ({ default: module.LogsPage })),
);
const MonitoringPage = lazy(() =>
  import("@/features/monitoring/MonitoringPage").then((module) => ({
    default: module.MonitoringPage,
  })),
);
const ProjectsPage = lazy(() =>
  import("@/features/projects/ProjectsPage").then((module) => ({
    default: module.ProjectsPage,
  })),
);
const SecurityPage = lazy(() =>
  import("@/features/security/SecurityPage").then((module) => ({
    default: module.SecurityPage,
  })),
);
const ServersPage = lazy(() =>
  import("@/features/servers/ServersPage").then((module) => ({ default: module.ServersPage })),
);
const ServicesPage = lazy(() =>
  import("@/features/services/ServicesPage").then((module) => ({
    default: module.ServicesPage,
  })),
);
const SettingsPage = lazy(() =>
  import("@/features/settings/SettingsPage").then((module) => ({
    default: module.SettingsPage,
  })),
);
const StyleGuidePage = lazy(() =>
  import("@/features/style-guide/StyleGuidePage").then((module) => ({
    default: module.StyleGuidePage,
  })),
);
const TerminalPage = lazy(() =>
  import("@/features/terminal/TerminalPage").then((module) => ({
    default: module.TerminalPage,
  })),
);

function NotFoundPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Page not found" description="This route does not exist." />
      <EmptyState
        title="Nothing here"
        description="The page may have moved, or the link may be incomplete."
        action={
          <Button asChild size="sm">
            <Link to="/">Back to overview</Link>
          </Button>
        }
      />
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="servers" element={<ServersPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="monitoring" element={<MonitoringPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="databases" element={<DatabaseManagerPage />} />
        <Route path="files" element={<FileManagerPage />} />
        <Route path="terminal" element={<TerminalPage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="security" element={<SecurityPage />} />
        <Route path="settings" element={<SettingsPage />} />
        {import.meta.env.DEV ? <Route path="design" element={<StyleGuidePage />} /> : null}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export { AppRoutes };
