import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AppErrorBoundary } from "@/components/shared/AppErrorBoundary";

function Thrower({ shouldThrow, secret }: { shouldThrow: boolean; secret: string }) {
  if (shouldThrow) {
    throw new Error(secret);
  }
  return <p>Page content</p>;
}

describe("AppErrorBoundary", () => {
  it("shows a page fallback, hides error details, and recovers on retry", async () => {
    const user = userEvent.setup();
    const consoleError = console.error;
    console.error = () => {};
    let shouldThrow = true;
    const { rerender } = render(
      <AppErrorBoundary>
        <Thrower shouldThrow={shouldThrow} secret="fixture-secret-dsn" />
      </AppErrorBoundary>,
    );

    expect(screen.getByText("This page failed to render")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("fixture-secret-dsn");

    shouldThrow = false;
    rerender(
      <AppErrorBoundary>
        <Thrower shouldThrow={shouldThrow} secret="fixture-secret-dsn" />
      </AppErrorBoundary>,
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    console.error = consoleError;

    expect(screen.getByText("Page content")).toBeInTheDocument();
    expect(screen.queryByText("This page failed to render")).not.toBeInTheDocument();
  });

  it("shows a full-window fallback with a reload action for app failures", () => {
    const consoleError = console.error;
    console.error = () => {};
    try {
      render(
        <AppErrorBoundary variant="app">
          <Thrower shouldThrow secret="fixture-secret-dsn" />
        </AppErrorBoundary>,
      );
    } finally {
      console.error = consoleError;
    }

    expect(screen.getByText("ServerDesk could not start this screen")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload app" })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("fixture-secret-dsn");
  });
});
