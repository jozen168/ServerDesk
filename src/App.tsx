import { HashRouter } from "react-router-dom";
import { AppRoutes } from "@/app/AppRoutes";
import { ThemeSync } from "@/app/ThemeSync";
import { AppErrorBoundary } from "@/components/shared/AppErrorBoundary";

function App() {
  return (
    <>
      <ThemeSync />
      <AppErrorBoundary variant="app">
        <HashRouter>
          <AppRoutes />
        </HashRouter>
      </AppErrorBoundary>
    </>
  );
}

export default App;
