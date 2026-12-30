import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseProfileDialog } from "@/features/databases/DatabaseProfileDialog";
import {
  createDatabaseProfile,
  testDatabaseProfileDraft,
  updateDatabaseProfile,
} from "@/services/databaseProfiles";
import { useDatabaseProfileStore } from "@/stores/databaseProfileStore";
import type {
  DatabaseCapabilities,
  DatabaseProfile,
  DatabaseTestResult,
  ServerProfile,
} from "@/types/contracts";

vi.mock("@/services/databaseProfiles", () => ({
  listDatabaseProfiles: vi.fn(),
  getDatabaseProfile: vi.fn(),
  createDatabaseProfile: vi.fn(),
  updateDatabaseProfile: vi.fn(),
  deleteDatabaseProfile: vi.fn(),
  testDatabaseProfile: vi.fn(),
  testDatabaseProfileDraft: vi.fn(),
  connectDatabaseProfile: vi.fn(),
  reconnectDatabaseProfile: vi.fn(),
  disconnectDatabaseProfile: vi.fn(),
  getDatabaseConnectionState: vi.fn(),
}));

const server: ServerProfile = {
  id: "server-1",
  name: "Production",
  host: "198.51.100.24",
  port: 22,
  username: "deploy",
  authType: "password",
  credentialRef: "serverdesk:ssh:server-1",
  groupName: null,
  tags: [],
  notes: null,
  createdAt: 1,
  updatedAt: 1,
};

const profile: DatabaseProfile = {
  id: "profile-1",
  serverId: server.id,
  connectionMode: "ssh_tunnel",
  name: "Primary",
  engine: "postgresql",
  host: "127.0.0.1",
  port: 5432,
  socket: null,
  databaseName: "app",
  username: "app",
  hasCredential: true,
  passwordRequired: true,
  readOnly: true,
  sslMode: "required",
  createdAt: 1,
  updatedAt: 1,
  lastUsedAt: null,
};

const capabilities: DatabaseCapabilities = {
  engine: "postgresql",
  version: "16.2.0",
  flags: {
    schemas: true,
    sequences: true,
    materializedViews: true,
    viewManagement: true,
    routines: true,
    routineEdit: true,
    triggers: true,
    triggerEdit: true,
    roles: true,
    sessions: true,
    transactions: true,
    savepoints: true,
    cancelQuery: true,
    explain: true,
    checkConstraints: true,
    generatedColumns: true,
    identityColumns: true,
    autoIncrementColumns: false,
    columnTypeChange: true,
    columnRename: true,
    tableRename: true,
    tableDuplicate: true,
    columnReorder: false,
    databaseRename: true,
    indexRename: true,
    partialIndexes: true,
    queryTimeout: true,
  },
  actions: ["browse_databases", "run_query"],
};

const testResult: DatabaseTestResult = {
  profileId: profile.id,
  serverId: server.id,
  engine: "postgresql",
  version: { version: "16.2.0", raw: "PostgreSQL 16.2" },
  databaseName: "app",
  readOnly: true,
  capabilities,
  latencyMs: 11,
  testedAt: 2,
};

function enableTauriRuntime() {
  Object.defineProperty(window, "__TAURI_INTERNALS__", {
    configurable: true,
    value: {},
  });
}

function renderDialog(
  editing: DatabaseProfile | null = null,
  options: { servers?: ServerProfile[]; activeServerId?: string | null } = {},
) {
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  render(
    <MemoryRouter>
      <DatabaseProfileDialog
        servers={options.servers ?? [server]}
        activeServerId={options.activeServerId === undefined ? server.id : options.activeServerId}
        profile={editing}
        onOpenChange={onOpenChange}
        onSaved={onSaved}
      />
    </MemoryRouter>,
  );
  return { onOpenChange, onSaved };
}

describe("DatabaseProfileDialog", () => {
  beforeEach(() => {
    enableTauriRuntime();
    vi.clearAllMocks();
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
  });

  it("tests unsaved values and reports version, latency, and active database", async () => {
    const user = userEvent.setup();
    vi.mocked(testDatabaseProfileDraft).mockResolvedValue(testResult);
    renderDialog();

    await user.type(screen.getByLabelText("Profile name"), "Primary");
    await user.type(screen.getByLabelText("Username"), "app");
    await user.type(screen.getByLabelText("Database (optional)"), "app");
    await user.type(screen.getByLabelText("Database password"), "fixture-password");
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    expect(await screen.findByText("Connection test passed")).toBeInTheDocument();
    expect(screen.getByText(/PostgreSQL 16.2 responded in 11 ms/)).toBeInTheDocument();
    expect(screen.getByText(/Active database: app/)).toBeInTheDocument();
    expect(testDatabaseProfileDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        serverId: server.id,
        name: "Primary",
        engine: "postgresql",
        host: "127.0.0.1",
        port: 5432,
        databaseName: "app",
        username: "app",
        readOnly: false,
        sslMode: null,
        password: "fixture-password",
      }),
      null,
    );
    expect(createDatabaseProfile).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("fixture-password");
  });

  it("preserves non-secret fields and explains a database authentication failure", async () => {
    const user = userEvent.setup();
    const secret = "fixture-secret-password";
    vi.mocked(testDatabaseProfileDraft).mockRejectedValue({
      code: "database_auth",
      message: "The database rejected the username or password.",
    });
    renderDialog();

    await user.type(screen.getByLabelText("Profile name"), "Primary");
    await user.clear(screen.getByLabelText("Host"));
    await user.type(screen.getByLabelText("Host"), "10.0.0.5");
    await user.type(screen.getByLabelText("Username"), "app");
    await user.type(screen.getByLabelText("Database password"), secret);
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    expect(await screen.findByText("Database authentication failed")).toBeInTheDocument();
    expect(screen.getByText("The database rejected the username or password.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Check the database username and password, and confirm the account can connect from the server.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Profile name")).toHaveValue("Primary");
    expect(screen.getByLabelText("Host")).toHaveValue("10.0.0.5");
    expect(screen.getByLabelText("Username")).toHaveValue("app");
    expect(screen.getByLabelText("Database password")).toHaveValue(secret);
    expect(document.body.textContent).not.toContain(secret);
  });

  it("distinguishes SSH tunnel, timeout, and permission causes", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText("Profile name"), "Primary");
    await user.type(screen.getByLabelText("Username"), "app");
    await user.type(screen.getByLabelText("Database password"), "fixture-password");

    for (const [code, title] of [
      ["authentication", "Authentication failed"],
      ["tunnel", "Database tunnel failed"],
      ["timeout", "Connection timed out"],
      ["permission", "Permission denied"],
    ] as const) {
      vi.mocked(testDatabaseProfileDraft).mockRejectedValue({
        code,
        message: `${title} fixture detail.`,
      });
      await user.click(screen.getByRole("button", { name: "Test connection" }));
      expect(await screen.findByText(title)).toBeInTheDocument();
      expect(screen.getByText(`${title} fixture detail.`)).toBeInTheDocument();
    }
  });

  it("never echoes the saved password into an edit form", async () => {
    const user = userEvent.setup();
    const fixtureSecret = "fixture-saved-password";
    vi.mocked(updateDatabaseProfile).mockResolvedValue(profile);
    const { onOpenChange, onSaved } = renderDialog(profile);

    const password = screen.getByLabelText("Database password");
    expect(password).toHaveValue("");
    expect(password).toHaveAttribute("placeholder", "Leave blank to keep the saved password");
    expect(screen.getByText("Password saved")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(fixtureSecret);
    expect(document.body.innerHTML).not.toContain(fixtureSecret);

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(updateDatabaseProfile).toHaveBeenCalledWith(
        profile.id,
        expect.objectContaining({
          name: "Primary",
          host: "127.0.0.1",
          port: 5432,
          username: "app",
          readOnly: true,
          sslMode: "required",
          password: null,
        }),
      );
    });
    expect(onSaved).toHaveBeenCalledWith(profile);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("validates required fields before saving or testing", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Save connection" }));

    expect(screen.getByText("Database profile name is required.")).toBeInTheDocument();
    expect(screen.getByText("Database username is required.")).toBeInTheDocument();
    expect(createDatabaseProfile).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Test connection" }));
    expect(screen.getByText("Database profile name is required.")).toBeInTheDocument();
    expect(testDatabaseProfileDraft).not.toHaveBeenCalled();
  });

  it("requires a password before the first test", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText("Profile name"), "Primary");
    await user.type(screen.getByLabelText("Username"), "app");
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    expect(
      await screen.findByText("Enter the database password before testing this profile."),
    ).toBeInTheDocument();
    expect(testDatabaseProfileDraft).not.toHaveBeenCalled();
  });

  it("switches between local and SSH modes and disables the server field locally", async () => {
    const user = userEvent.setup();
    renderDialog();

    const mode = screen.getByLabelText("Connection type");
    expect(mode).toHaveTextContent("Server database · SSH tunnel");
    expect(screen.getByLabelText("Server")).not.toBeDisabled();

    await user.click(mode);
    await user.click(
      await screen.findByRole("option", { name: "Local database · direct loopback" }),
    );
    expect(screen.getByLabelText("Server")).toBeDisabled();
    expect(screen.getByText(/The database listener must be on localhost/)).toBeInTheDocument();

    await user.click(mode);
    await user.click(await screen.findByRole("option", { name: "Server database · SSH tunnel" }));
    expect(screen.getByLabelText("Server")).not.toBeDisabled();
  });

  it("explains that SSH mode needs a server and uses local TLS wording in local mode", async () => {
    const user = userEvent.setup();
    renderDialog(null, { servers: [], activeServerId: null });

    expect(
      screen.getByText(
        "TLS is negotiated between the database driver and the local database server.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Connection type"));
    await user.click(await screen.findByRole("option", { name: "Server database · SSH tunnel" }));

    const alert = screen
      .getByText(/Add a server profile before choosing a server database connection/)
      .closest("p");
    expect(alert).not.toBeNull();
    expect(
      within(alert as HTMLElement).getByRole("link", { name: "Open servers" }),
    ).toHaveAttribute("href", "/servers");
    expect(screen.getByLabelText("Connection type")).toHaveTextContent(
      "Local database · direct loopback",
    );
  });

  it("creates a local profile without an SSH server", async () => {
    const user = userEvent.setup();
    vi.mocked(createDatabaseProfile).mockImplementation(async (input) => ({
      id: "profile-local",
      serverId: input.serverId,
      connectionMode: input.connectionMode,
      name: input.name,
      engine: input.engine,
      host: input.host,
      port: input.port,
      socket: input.socket ?? null,
      databaseName: input.databaseName ?? null,
      username: input.username,
      hasCredential: true,
      passwordRequired: true,
      readOnly: input.readOnly,
      sslMode: input.sslMode ?? null,
      createdAt: 1,
      updatedAt: 1,
      lastUsedAt: null,
    }));
    const { onOpenChange, onSaved } = renderDialog(null, { servers: [], activeServerId: null });

    await user.type(screen.getByLabelText("Profile name"), "Local app");
    await user.type(screen.getByLabelText("Username"), "app");
    await user.type(screen.getByLabelText("Database password"), "fixture-password");
    await user.click(screen.getByRole("button", { name: "Save connection" }));

    await waitFor(() => {
      expect(createDatabaseProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          serverId: "",
          host: "127.0.0.1",
          port: 5432,
          username: "app",
          password: "fixture-password",
        }),
      );
    });
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ serverId: "" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(document.body.textContent).not.toContain("fixture-password");
  });

  it("tests local values and preserves them after a typed failure", async () => {
    const user = userEvent.setup();
    vi.mocked(testDatabaseProfileDraft).mockRejectedValue({
      code: "validation",
      message: "Local connections may use only localhost, 127.0.0.1, or ::1.",
    });
    renderDialog(null, { servers: [], activeServerId: null });

    await user.type(screen.getByLabelText("Profile name"), "Local app");
    await user.clear(screen.getByLabelText("Host"));
    await user.type(screen.getByLabelText("Host"), "localhost");
    await user.type(screen.getByLabelText("Username"), "app");
    await user.type(screen.getByLabelText("Database password"), "fixture-password");
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    expect(await screen.findByText("Check the connection details")).toBeInTheDocument();
    expect(screen.getByLabelText("Profile name")).toHaveValue("Local app");
    expect(screen.getByLabelText("Host")).toHaveValue("localhost");
    expect(screen.getByLabelText("Username")).toHaveValue("app");
    expect(testDatabaseProfileDraft).toHaveBeenCalledWith(
      expect.objectContaining({ serverId: "", host: "localhost" }),
      null,
    );
  });

  it("tests and saves a passwordless profile without sending a password", async () => {
    const user = userEvent.setup();
    vi.mocked(testDatabaseProfileDraft).mockResolvedValue(testResult);
    vi.mocked(createDatabaseProfile).mockImplementation(async (input) => ({
      id: "profile-passwordless",
      serverId: input.serverId,
      connectionMode: input.connectionMode,
      name: input.name,
      engine: input.engine,
      host: input.host,
      port: input.port,
      socket: input.socket ?? null,
      databaseName: input.databaseName ?? null,
      username: input.username,
      hasCredential: false,
      passwordRequired: false,
      readOnly: input.readOnly,
      sslMode: input.sslMode ?? null,
      createdAt: 1,
      updatedAt: 1,
      lastUsedAt: null,
    }));
    const { onSaved } = renderDialog(null, { servers: [], activeServerId: null });

    await user.type(screen.getByLabelText("Profile name"), "Local passwordless");
    await user.type(screen.getByLabelText("Username"), "app");
    await user.click(screen.getByLabelText("No password"));
    expect(screen.queryByLabelText("Database password")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() =>
      expect(testDatabaseProfileDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Local passwordless",
          passwordRequired: false,
          password: null,
        }),
        null,
      ),
    );
    await user.click(screen.getByRole("button", { name: "Save connection" }));

    await waitFor(() =>
      expect(createDatabaseProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Local passwordless",
          passwordRequired: false,
          password: null,
        }),
      ),
    );
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ passwordRequired: false }));
  });

  it("saves a MySQL profile with all non-secret fields", async () => {
    const user = userEvent.setup();
    vi.mocked(createDatabaseProfile).mockImplementation(async (input) => ({
      id: "profile-mysql",
      serverId: input.serverId,
      connectionMode: input.connectionMode,
      name: input.name,
      engine: input.engine,
      host: input.host,
      port: input.port,
      socket: input.socket ?? null,
      databaseName: input.databaseName ?? null,
      username: input.username,
      hasCredential: true,
      passwordRequired: true,
      readOnly: input.readOnly,
      sslMode: input.sslMode ?? null,
      createdAt: 1,
      updatedAt: 1,
      lastUsedAt: null,
    }));
    const { onOpenChange, onSaved } = renderDialog();

    await user.type(screen.getByLabelText("Profile name"), "MySQL app");
    await user.click(screen.getByLabelText("Engine"));
    await user.click(await screen.findByRole("option", { name: "MySQL" }));
    await user.clear(screen.getByLabelText("Port"));
    await user.type(screen.getByLabelText("Port"), "3307");
    await user.type(screen.getByLabelText("Socket (optional)"), "/var/run/mysqld/mysqld.sock");
    await user.type(screen.getByLabelText("Database (optional)"), "app");
    await user.type(screen.getByLabelText("Username"), "app");
    await user.click(screen.getByLabelText("Read-only connection"));
    await user.type(screen.getByLabelText("Database password"), "fixture-password");
    await user.click(screen.getByRole("button", { name: "Save connection" }));

    await waitFor(() => {
      expect(createDatabaseProfile).toHaveBeenCalledWith({
        serverId: server.id,
        connectionMode: "ssh_tunnel",
        name: "MySQL app",
        engine: "mysql",
        host: "127.0.0.1",
        port: 3307,
        socket: "/var/run/mysqld/mysqld.sock",
        databaseName: "app",
        username: "app",
        readOnly: true,
        sslMode: null,
        passwordRequired: true,
        password: "fixture-password",
      });
    });
    expect(onSaved).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
