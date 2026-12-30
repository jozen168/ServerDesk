import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SecurityPage } from "@/features/security/SecurityPage";
import { listDatabaseProfiles } from "@/services/databaseProfiles";
import { deleteKnownHost, listKnownHosts } from "@/services/knownHosts";
import { checkCredentialStore } from "@/services/security";
import { listServers } from "@/services/servers";
import { useDatabaseProfileStore } from "@/stores/databaseProfileStore";
import { useHostKeyStore } from "@/stores/hostKeyStore";
import { useServerStore } from "@/stores/serverStore";
import type { DatabaseProfile, ServerProfile, TrustedHostKey } from "@/types/contracts";

vi.mock("@/services/servers", () => ({ listServers: vi.fn() }));
vi.mock("@/services/databaseProfiles", () => ({ listDatabaseProfiles: vi.fn() }));
vi.mock("@/services/knownHosts", () => ({
  listKnownHosts: vi.fn(),
  trustHostKey: vi.fn(),
  rejectHostKey: vi.fn(),
  deleteKnownHost: vi.fn(),
}));
vi.mock("@/services/security", () => ({ checkCredentialStore: vi.fn() }));

const server: ServerProfile = {
  id: "server-1",
  name: "Production",
  host: "198.51.100.24",
  port: 22,
  username: "deploy",
  authType: "password",
  credentialRef: "serverdesk:ssh:test",
  groupName: null,
  tags: [],
  notes: null,
  createdAt: 1,
  updatedAt: 1,
};

function profile(
  id: string,
  serverId: string,
  name: string,
  overrides: Partial<DatabaseProfile> = {},
): DatabaseProfile {
  return {
    id,
    serverId,
    connectionMode: serverId ? "ssh_tunnel" : "local_direct",
    name,
    engine: "postgresql",
    host: "127.0.0.1",
    port: 5432,
    socket: null,
    databaseName: "app",
    username: "app",
    hasCredential: true,
    passwordRequired: true,
    readOnly: false,
    sslMode: null,
    createdAt: 1,
    updatedAt: 1,
    lastUsedAt: null,
    ...overrides,
  };
}

const hostKey: TrustedHostKey = {
  id: "host-1",
  serverId: server.id,
  keyType: "ssh-ed25519",
  fingerprint: "SHA256:trusted",
  firstSeenAt: 1,
  verifiedAt: 2,
};

describe("SecurityPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "__TAURI_INTERNALS__", { configurable: true, value: {} });
    useServerStore.setState({
      servers: [],
      status: "idle",
      error: null,
    });
    useDatabaseProfileStore.setState({
      profiles: {},
      status: {},
      snapshots: {},
      connectionStates: {},
      testResults: {},
      busy: {},
      error: null,
      commandError: null,
    });
    useHostKeyStore.setState({ knownHosts: {}, status: {}, error: null });
    vi.mocked(listServers).mockResolvedValue([server]);
    vi.mocked(listDatabaseProfiles).mockImplementation((serverId) =>
      Promise.resolve(
        serverId === server.id
          ? [profile("p-ssh", server.id, "Primary")]
          : [
              profile("p-local", "", "Local without password", {
                passwordRequired: false,
                hasCredential: false,
              }),
            ],
      ),
    );
    vi.mocked(listKnownHosts).mockResolvedValue([hostKey]);
    vi.mocked(checkCredentialStore).mockResolvedValue(undefined);
    vi.mocked(deleteKnownHost).mockResolvedValue(undefined);
  });

  it("shows credential availability, saved credential presence, and removes trusted host keys", async () => {
    const user = userEvent.setup();
    render(<SecurityPage />);

    expect(await screen.findByText("Available")).toBeInTheDocument();
    expect(await screen.findByText("Primary")).toBeInTheDocument();
    expect(screen.getByText("Password saved")).toBeInTheDocument();
    expect(screen.getByText("Local without password")).toBeInTheDocument();
    expect(screen.getByText("No password required")).toBeInTheDocument();
    expect(await screen.findByText("SHA256:trusted")).toBeInTheDocument();
    expect(screen.getAllByText("Production").length).toBeGreaterThan(0);
    expect(screen.queryByText(/fixture-secret/)).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Remove ssh-ed25519 fingerprint from Production" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Remove trusted fingerprint?" });
    expect(dialog).toHaveTextContent("This only changes local trust.");
    await user.click(screen.getByRole("button", { name: "Remove fingerprint" }));

    await waitFor(() => expect(deleteKnownHost).toHaveBeenCalledWith(server.id, "ssh-ed25519"));
    await waitFor(() => expect(screen.queryByText("SHA256:trusted")).not.toBeInTheDocument());
  });

  it("reports when the operating system credential store is unavailable", async () => {
    vi.mocked(checkCredentialStore).mockRejectedValue({
      code: "credential_unavailable",
      message: "The OS credential store is unavailable.",
    });
    render(<SecurityPage />);

    expect(await screen.findByText("Unavailable")).toBeInTheDocument();
    expect(screen.getByText("The OS credential store is unavailable.")).toBeInTheDocument();
  });
});
