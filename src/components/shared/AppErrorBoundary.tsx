import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";

type AppErrorBoundaryProps = {
  children: ReactNode;
  /** Page boundaries keep the shell usable; app boundaries cover the whole window. */
  variant?: "page" | "app";
};

type AppErrorBoundaryState = {
  failed: boolean;
};

class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { failed: true };
  }

  private retry = () => {
    this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) {
      return this.props.children;
    }

    if (this.props.variant === "app") {
      return (
        <div className="grid min-h-dvh place-items-center bg-background px-5 py-10 text-foreground">
          <div className="w-full max-w-lg space-y-4">
            <ErrorState
              title="ServerDesk could not start this screen"
              message="The interface failed to render. Reload the app to continue. Saved profiles and local data were not changed."
            />
            <Button size="sm" onClick={() => window.location.reload()}>
              Reload app
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3" role="alert">
        <ErrorState
          title="This page failed to render"
          message="Use Try again, or open another page from the sidebar. Saved profiles and data were not changed."
          onRetry={this.retry}
        />
      </div>
    );
  }
}

export { AppErrorBoundary };
