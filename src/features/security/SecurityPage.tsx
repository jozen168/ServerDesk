import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowClockwiseIcon,
  DatabaseIcon,
  FingerprintIcon,
  HardDrivesIcon,
  ShieldCheckIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CopyButton } from "@/components/ui/copy-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getCommandErrorMessage } from "@/lib/errors";
import { isTauriRuntime } from "@/lib/tauri";
import { checkCredentialStore } from "@/services/security";
import { useDatabaseProfileStore } from "@/stores/databaseProfileStore";
import { useHostKeyStore } from "@/stores/hostKeyStore";
import { useServerStore } from "@/stores/serverStore";
import type { DatabaseProfile, ServerProfile, TrustedHostKey } from "@/types/contracts";

type CredentialStoreStatus = "checking" | "available" | "unavailable" | "preview";

type RemoveTarget = {
  server: ServerProfile;
  host: TrustedHostKey;
};

const EMPTY_HOSTS: TrustedHostKey[] = [];

function formatTimestamp(timestamp: number | null) {
  if (!timestamp) {
    return "Unknown";
  }
  return new Date(timestamp * 1000).toLocaleString();
}

function profileContext(profile: DatabaseProfile, servers: ServerProfile[]) {
  if (!profile.serverId) {
    return "This computer";
  }
  return (
    servers.find((server) => server.id === profile.serverId)?.name ?? "Server profile unavailable"
  );
}

function credentialLabel(profile: DatabaseProfile) {
  if (!profile.passwordRequired) {
    return { label: "No password required", variant: "outline" as const };
  }
  if (profile.hasCredential) {
    return { label: "Password saved", variant: "success" as const };
  }
  return { label: "No password saved", variant: "warning" as const };
}

function SecurityPage() {
  const servers = useServerStore((state) => state.servers);
  const serverStatus = useServerStore((state) => state.status);
  const serverError = useServerStore((state) => state.error);
  const fetchServers = useServerStore((state) => state.fetchServers);

  const profileScopes = useDatabaseProfileStore((state) => state.profiles);
  const fetchProfiles = useDatabaseProfileStore((state) => state.fetchProfiles);
  const allProfiles = useMemo(
    () =>
      Object.values(profileScopes)
        .flat()
        .sort((left, right) =>
          left.name.localeCompare(right.name, undefined, { sensitivity: "base" }),
        ),
    [profileScopes],
  );

  const knownHosts = useHostKeyStore((state) => state.knownHosts);
  const hostStatuses = useHostKeyStore((state) => state.status);
  const hostError = useHostKeyStore((state) => state.error);
  const fetchKnownHosts = useHostKeyStore((state) => state.fetchKnownHosts);
  const removeKnownHost = useHostKeyStore((state) => state.removeKnownHost);
  const clearHostError = useHostKeyStore((state) => state.clearError);

  const [credentialStore, setCredentialStore] = useState<{
    status: CredentialStoreStatus;
    error: string | null;
  }>({ status: "checking", error: null });
  const [removeTarget, setRemoveTarget] = useState<RemoveTarget | null>(null);
  const [removePending, setRemovePending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const checkStore = useCallback(async () => {
    if (!isTauriRuntime()) {
      setCredentialStore({ status: "preview", error: null });
      return;
    }
    setCredentialStore({ status: "checking", error: null });
    try {
      await checkCredentialStore();
      setCredentialStore({ status: "available", error: null });
    } catch (error) {
      setCredentialStore({ status: "unavailable", error: getCommandErrorMessage(error) });
    }
  }, []);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void checkStore();
    }, 0);
    return () => window.clearTimeout(handle);
  }, [checkStore]);

  useEffect(() => {
    if (serverStatus === "idle") {
      void fetchServers();
    }
  }, [fetchServers, serverStatus]);

  useEffect(() => {
    if (serverStatus !== "ready") {
      return;
    }
    void fetchProfiles(null);
    for (const server of servers) {
      void fetchProfiles(server.id);
      void fetchKnownHosts(server.id);
    }
  }, [fetchKnownHosts, fetchProfiles, serverStatus, servers]);

  const hostRows = useMemo(
    () =>
      servers.flatMap((server) =>
        (knownHosts[server.id] ?? EMPTY_HOSTS).map((host) => ({ server, host })),
      ),
    [knownHosts, servers],
  );
  const hostsLoading = servers.some((server) => {
    const status = hostStatuses[server.id] ?? "idle";
    return status === "idle" || status === "loading";
  });

  async function handleRemove() {
    if (!removeTarget) {
      return;
    }
    setRemovePending(true);
    const removed = await removeKnownHost(removeTarget.server.id, removeTarget.host.keyType);
    setRemovePending(false);
    if (removed) {
      setRemoveTarget(null);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    clearHostError();
    try {
      await Promise.all([
        checkStore(),
        fetchServers(),
        fetchProfiles(null),
        ...servers.map((server) => fetchKnownHosts(server.id)),
      ]);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Credentials"
        description="Credential storage status, saved credentials, and trusted host keys. Secret values never leave the operating system credential store."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void handleRefresh()}>
            <ArrowClockwiseIcon
              className={refreshing ? "size-3.5 animate-spin" : "size-3.5"}
              aria-hidden="true"
            />
            Refresh
          </Button>
        }
      />

      <section
        aria-label="Credential storage"
        className="rounded-lg border border-border bg-card px-4 py-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground">
              <ShieldCheckIcon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold text-foreground">
                Operating system credential store
              </h2>
              <p className="mt-0.5 max-w-[68ch] text-[11px] leading-relaxed text-muted-foreground">
                SSH passwords, key passphrases, and database passwords are stored by the operating
                system, never in SQLite, history, errors, or logs.
              </p>
            </div>
          </div>
          {credentialStore.status === "checking" ? (
            <Skeleton className="h-5 w-24" />
          ) : credentialStore.status === "available" ? (
            <Badge variant="success">Available</Badge>
          ) : credentialStore.status === "preview" ? (
            <Badge variant="outline">Desktop app only</Badge>
          ) : (
            <Badge variant="danger">Unavailable</Badge>
          )}
        </div>
        {credentialStore.status === "unavailable" ? (
          <Alert variant="destructive" className="mt-3 py-2.5">
            <WarningCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <AlertTitle>Credential store unavailable</AlertTitle>
              <AlertDescription>
                {credentialStore.error ??
                  "Start or unlock an operating system credential provider, then retry."}
              </AlertDescription>
            </div>
          </Alert>
        ) : null}
      </section>

      <section aria-label="Saved credentials" className="space-y-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
            <DatabaseIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            Saved database credentials
          </h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            Only credential presence is shown. Edit each database profile to replace or remove its
            saved password.
          </p>
        </div>
        {serverError && servers.length === 0 ? (
          <Alert variant="destructive" className="py-2.5">
            <AlertTitle>Could not load server profiles</AlertTitle>
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}
        {allProfiles.length === 0 ? (
          <EmptyState
            title="No saved database profiles"
            description="Add a database connection to save its credential in the operating system store."
            action={
              <Button asChild size="sm" variant="secondary">
                <a href="#/databases">Open databases</a>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {allProfiles.map((profile) => {
              const credential = credentialLabel(profile);
              return (
                <li
                  key={profile.id}
                  className="flex flex-col gap-2 bg-card px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] font-medium text-foreground">
                        {profile.name}
                      </span>
                      <Badge variant="outline">
                        {profile.engine === "mysql" ? "MySQL" : "PostgreSQL"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                      {profileContext(profile, servers)} · {profile.username}@{profile.host}:
                      {profile.port}
                    </p>
                  </div>
                  <Badge variant={credential.variant}>{credential.label}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Trusted host keys" className="space-y-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
            <FingerprintIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            Trusted host keys
          </h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            These fingerprints are the only host keys ServerDesk accepts for each server. Removing
            one requires accepting the server key again on the next connection.
          </p>
        </div>
        {hostError ? (
          <Alert variant="destructive" className="py-2.5">
            <WarningCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="flex-1">
              <AlertTitle>Host key action failed</AlertTitle>
              <AlertDescription>{hostError}</AlertDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={clearHostError}>
              Dismiss
            </Button>
          </Alert>
        ) : null}
        {servers.length === 0 && serverStatus !== "loading" ? (
          <EmptyState
            icon={<HardDrivesIcon className="size-4" aria-hidden="true" />}
            title="No server profiles"
            description="Add a server profile and connect once to review its trusted host key here."
            action={
              <Button asChild size="sm" variant="secondary">
                <a href="#/servers">Open servers</a>
              </Button>
            }
          />
        ) : hostsLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : hostRows.length === 0 ? (
          <EmptyState
            icon={<FingerprintIcon className="size-4" aria-hidden="true" />}
            title="No trusted host keys"
            description="The next connection to a server shows its key type and fingerprint before authentication so you can accept it explicitly."
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {hostRows.map(({ server, host }) => (
              <li
                key={`${server.id}:${host.keyType}`}
                className="flex flex-col gap-3 bg-card px-3.5 py-3 sm:flex-row"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-medium text-foreground">{server.name}</span>
                    <Badge variant="outline">{host.keyType}</Badge>
                    <span className="text-[11px] text-muted-foreground">
                      Trusted {formatTimestamp(host.verifiedAt ?? host.firstSeenAt)}
                    </span>
                  </div>
                  <div className="flex min-w-0 items-start gap-1">
                    <code className="min-w-0 break-all font-mono text-[11px] leading-5 text-foreground">
                      {host.fingerprint}
                    </code>
                    <CopyButton value={host.fingerprint} label="Copy fingerprint" />
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setRemoveTarget({ server, host })}
                  aria-label={`Remove ${host.keyType} fingerprint from ${server.name}`}
                >
                  <TrashIcon className="size-3.5" aria-hidden="true" />
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open && !removePending) {
            setRemoveTarget(null);
          }
        }}
        title="Remove trusted fingerprint?"
        description="The next connection will require explicit acceptance of the server host key again. This does not change the remote server."
        confirmLabel="Remove fingerprint"
        warningTitle="This only changes local trust."
        warningDescription="The remote server is not modified. The next connection requires host-key verification again."
        details={
          removeTarget
            ? [
                { label: "Server", value: removeTarget.server.name },
                { label: "Key type", value: removeTarget.host.keyType },
                { label: "Fingerprint", value: removeTarget.host.fingerprint },
              ]
            : undefined
        }
        onConfirm={() => void handleRemove()}
        pending={removePending}
      />
    </div>
  );
}

export { SecurityPage };
