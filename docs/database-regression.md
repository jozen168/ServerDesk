# Local database regression verification

This document records the regression coverage for issue #327. The feature
keeps local profiles in the same database and credential lifecycle as SSH
profiles, but stores an empty `server_id` for direct loopback connections. A
local profile must never create or require a fake SSH server or tunnel.

## Automated coverage

The Rust contract suite covers:

- local profile create, update, delete, credential cleanup, and scope isolation;
- no fake SSH server record when a local profile is created or deleted;
- direct loopback endpoint selection and preserved SSL/read-only settings;
- local query history with a NULL server scope and connection-level filtering;
- SQL/password redaction, bounded history, cancellation, reconnect, and cleanup;
- both MySQL and PostgreSQL adapter contracts, bounded queries, read-only writes,
  typed failures, and existing SSH tunnel forwarding.

Frontend coverage covers local profile mode switching, loopback validation,
local workspace context, local and SSH profile rendering, scoped history
filters, connection state, and workspace state.

## Verification run

Run from the repository root:

```bash
npm test -- --run
npm run check
nix shell nixpkgs#cargo nixpkgs#rustc nixpkgs#rustfmt \
  nixpkgs#gtk3.dev nixpkgs#webkitgtk_4_1.dev nixpkgs#zlib.dev \
  nixpkgs#pkg-config nixpkgs#gcc nixpkgs#glibc --command bash -c \
  'export PKG_CONFIG_PATH=$(find /nix/store \( -path "*/lib/pkgconfig" -o -path "*/share/pkgconfig" \) -type d | paste -sd: -); \
   cargo fmt --manifest-path src-tauri/Cargo.toml -- --check && \
   CARGO_BUILD_JOBS=2 cargo test --manifest-path src-tauri/Cargo.toml'
nix shell nixpkgs#cargo nixpkgs#rustc nixpkgs#clippy \
  nixpkgs#gtk3.dev nixpkgs#webkitgtk_4_1.dev nixpkgs#zlib.dev \
  nixpkgs#pkg-config nixpkgs#gcc nixpkgs#glibc --command bash -c \
  'export PKG_CONFIG_PATH=$(find /nix/store \( -path "*/lib/pkgconfig" -o -path "*/share/pkgconfig" \) -type d | paste -sd: -); \
   CARGO_BUILD_JOBS=2 cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings'
```

Results from the local run on 2026-11-29:

- frontend: 99 files and 695 tests passed;
- frontend typecheck, lint, formatting, and production build passed;
- Rust library: 542 tests passed, 1 ignored;
- Rust integration suites, including SSH tunnels, database history, profile
  contracts, MySQL, and PostgreSQL adapters, passed;
- Rust formatting and Clippy with `-D warnings` passed.

The live MySQL/PostgreSQL suites are opt-in. No fixture variables were set in
this environment and the Docker daemon was unavailable, so those suites used
their documented skip path rather than claiming a live database run. When a
fixture is available, run the commands in
[database-architecture.md](database-architecture.md#live-mysqlmariadb-fixture)
and its PostgreSQL section.

## Browser proof

The real Vite UI was exercised with Playwright against the running frontend.
The Tauri invoke boundary was narrowly stubbed so the browser could supply one
local PostgreSQL profile and one SSH-tunneled MySQL profile without requiring a
desktop WebView or live database.

The flow proved that:

1. both profiles render in the same Database workspace;
2. the SSH profile reports an active loopback tunnel;
3. the local profile reports `No tunnel` and `Direct loopback`;
4. selecting the local profile opens a local workspace without a missing-server
   placeholder.

The reusable scratch script is
`.amp/in/orb-backup/playwright/issue-327-e2e.mjs`; it is intentionally not
tracked as product test code. The inspected capture is saved in the local
verification workspace at
`.amp/in/artifacts/issue-327-local-ssh-regression.png`.

The capture also shows an existing unrelated `ServerDesk vundefined` label and
toolbar overlap in the browser shell; neither affects the database assertions.
