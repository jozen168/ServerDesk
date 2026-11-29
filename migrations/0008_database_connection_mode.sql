-- Persist the connection transport explicitly instead of inferring it from
-- an empty server_id. The rebuild also enforces the server/mode invariant at
-- the SQLite boundary.
CREATE TABLE database_connections_mode (
    id TEXT PRIMARY KEY NOT NULL,
    server_id TEXT,
    connection_mode TEXT NOT NULL CHECK (connection_mode IN ('ssh_tunnel', 'local_direct')),
    name TEXT NOT NULL,
    engine TEXT NOT NULL CHECK (engine IN ('mysql', 'postgresql')),
    host TEXT NOT NULL,
    port INTEGER NOT NULL CHECK (port BETWEEN 1 AND 65535),
    socket TEXT,
    database_name TEXT,
    username TEXT NOT NULL,
    credential_ref TEXT,
    read_only INTEGER NOT NULL DEFAULT 0 CHECK (read_only IN (0, 1)),
    ssl_mode TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    last_used_at INTEGER,
    CHECK (
        (connection_mode = 'ssh_tunnel' AND server_id IS NOT NULL AND length(trim(server_id)) > 0) OR
        (connection_mode = 'local_direct' AND server_id IS NULL)
    ),
    FOREIGN KEY (server_id) REFERENCES servers (id) ON DELETE CASCADE
);

INSERT INTO database_connections_mode (
    id, server_id, connection_mode, name, engine, host, port, socket,
    database_name, username, credential_ref, read_only, ssl_mode,
    created_at, updated_at, last_used_at
)
SELECT id, NULLIF(trim(server_id), ''),
       CASE WHEN NULLIF(trim(server_id), '') IS NULL THEN 'local_direct' ELSE 'ssh_tunnel' END,
       name, engine, host, port, socket, database_name, username,
       credential_ref, read_only, ssl_mode, created_at, updated_at, last_used_at
FROM database_connections;

CREATE TABLE database_query_history_mode (
    id TEXT PRIMARY KEY NOT NULL,
    server_id TEXT,
    connection_id TEXT NOT NULL,
    engine TEXT NOT NULL CHECK (engine IN ('mysql', 'postgresql')),
    database_name TEXT,
    sql_text TEXT NOT NULL CHECK (length(sql_text) BETWEEN 1 AND 65536),
    result TEXT NOT NULL CHECK (result IN ('success', 'failure', 'cancelled')),
    duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
    row_count INTEGER CHECK (row_count IS NULL OR row_count >= 0),
    error_summary TEXT CHECK (
        error_summary IS NULL OR length(error_summary) <= 4096
    ),
    started_at INTEGER NOT NULL,
    FOREIGN KEY (server_id) REFERENCES servers (id) ON DELETE CASCADE,
    FOREIGN KEY (connection_id) REFERENCES database_connections_mode (id) ON DELETE CASCADE
);

INSERT INTO database_query_history_mode
SELECT id, server_id, connection_id, engine, database_name, sql_text, result,
       duration_ms, row_count, error_summary, started_at
FROM database_query_history;

DROP TABLE database_query_history;
DROP TABLE database_connections;
ALTER TABLE database_connections_mode RENAME TO database_connections;
ALTER TABLE database_query_history_mode RENAME TO database_query_history;

CREATE UNIQUE INDEX idx_database_connections_server_name_unique
    ON database_connections (server_id, name COLLATE NOCASE);
CREATE UNIQUE INDEX idx_database_connections_local_name_unique
    ON database_connections (name COLLATE NOCASE)
    WHERE connection_mode = 'local_direct';
CREATE INDEX idx_database_connections_server_id
    ON database_connections (server_id);
CREATE INDEX idx_database_query_history_connection_started
    ON database_query_history (connection_id, started_at DESC);
CREATE INDEX idx_database_query_history_server_started
    ON database_query_history (server_id, started_at DESC);
CREATE INDEX idx_database_query_history_result_started
    ON database_query_history (result, started_at DESC);
CREATE INDEX idx_database_query_history_started
    ON database_query_history (started_at DESC);
