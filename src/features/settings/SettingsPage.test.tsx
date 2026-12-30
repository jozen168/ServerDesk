import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";
import { usePreferencesStore } from "@/stores/preferencesStore";
import { useServerStore } from "@/stores/serverStore";

describe("SettingsPage", () => {
  beforeEach(() => {
    usePreferencesStore.setState({
      preferences: DEFAULT_PREFERENCES,
      status: "unavailable",
      error: null,
    });
  });

  it("shows the web preview state for browser storage", () => {
    render(<SettingsPage />);

    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByText("Web preview")).toBeInTheDocument();
    expect(screen.getByText(/Preferences are stored locally in SQLite/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Updates" })).toBeInTheDocument();
    expect(screen.getByText("v0.1.3")).toBeInTheDocument();
  });

  it("applies a theme immediately and stores it", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    await user.click(screen.getByRole("button", { name: /Dark/ }));

    expect(usePreferencesStore.getState().preferences.theme).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(JSON.parse(localStorage.getItem("serverdesk-preferences") ?? "null")).toMatchObject({
      theme: "dark",
    });
  });

  it("resets preferences to defaults", async () => {
    const user = userEvent.setup();
    usePreferencesStore.setState({
      preferences: {
        theme: "dark",
        monitoringIntervalSeconds: 120,
        lastActiveServerId: "server-1",
      },
    });
    render(<SettingsPage />);

    await user.click(screen.getByRole("button", { name: "Reset defaults" }));

    expect(usePreferencesStore.getState().preferences).toEqual(DEFAULT_PREFERENCES);
    expect(JSON.parse(localStorage.getItem("serverdesk-preferences") ?? "null")).toEqual(
      DEFAULT_PREFERENCES,
    );
  });

  it("rejects an interval below the safe minimum", () => {
    act(() => {
      usePreferencesStore.getState().setMonitoringInterval(1);
    });

    expect(usePreferencesStore.getState().error).toContain("between 5 and 300 seconds");
  });

  it("shows the last active server name and a clear message for a deleted server", () => {
    usePreferencesStore.setState({
      preferences: {
        ...DEFAULT_PREFERENCES,
        lastActiveServerId: "server-1",
      },
    });
    useServerStore.setState({
      servers: [
        {
          id: "server-1",
          name: "Production",
          host: "198.51.100.24",
          port: 22,
          username: "deploy",
          authType: "password",
          credentialRef: null,
          groupName: null,
          tags: [],
          notes: null,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      status: "ready",
      error: null,
    });
    const { rerender } = render(<SettingsPage />);

    expect(screen.getByText("Production · 198.51.100.24")).toBeInTheDocument();
    expect(screen.queryByText("server-1")).not.toBeInTheDocument();

    useServerStore.setState({ servers: [], status: "ready", error: null });
    rerender(<SettingsPage />);

    expect(screen.getByText("Server no longer exists")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeInTheDocument();
  });
});
