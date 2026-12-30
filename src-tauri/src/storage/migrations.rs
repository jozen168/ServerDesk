use rusqlite::Connection;

use crate::storage::StorageError;

const MIGRATIONS: &[(&str, &str)] = &[
    (
        "0001_initial",
        include_str!("../../../migrations/0001_initial.sql"),
    ),
    (
        "0002_unique_server_names",
        include_str!("../../../migrations/0002_unique_server_names.sql"),
    ),
    (
        "0003_project_detection",
        include_str!("../../../migrations/0003_project_detection.sql"),
    ),
    (
        "0004_operation_history",
        include_str!("../../../migrations/0004_operation_history.sql"),
    ),
    (
        "0005_database_manager",
        include_str!("../../../migrations/0005_database_manager.sql"),
    ),
    (
        "0006_database_action_history",
        include_str!("../../../migrations/0006_database_action_history.sql"),
    ),
    (
        "0007_local_database_profiles",
        include_str!("../../../migrations/0007_local_database_profiles.sql"),
    ),
    (
        "0008_database_connection_mode",
        include_str!("../../../migrations/0008_database_connection_mode.sql"),
    ),
    (
        "0009_database_password_required",
        include_str!("../../../migrations/0009_database_password_required.sql"),
    ),
];

pub(crate) fn run_migrations(connection: &mut Connection) -> Result<(), StorageError> {
    let current_version: i32 =
        connection.pragma_query_value(None, "user_version", |row| row.get(0))?;

    for (index, (name, sql)) in MIGRATIONS.iter().enumerate() {
        let version = (index + 1) as i32;
        if version <= current_version {
            continue;
        }

        let transaction = connection.transaction()?;
        transaction
            .execute_batch(sql)
            .map_err(|error| StorageError::Migration(format!("{name}: {error}")))?;
        transaction.pragma_update(None, "user_version", version)?;
        transaction.commit()?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn user_version(connection: &Connection) -> i32 {
        connection
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("read user_version")
    }

    #[test]
    fn upgrades_an_existing_database_and_reapplies_the_latest_migration() {
        let mut connection = Connection::open_in_memory().expect("in-memory database");
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .expect("enable foreign keys");

        for (index, (name, sql)) in MIGRATIONS.iter().enumerate().take(5) {
            connection
                .execute_batch(sql)
                .unwrap_or_else(|error| panic!("{name}: {error}"));
            connection
                .pragma_update(None, "user_version", (index + 1) as i32)
                .expect("set version");
        }

        assert_eq!(user_version(&connection), 5);

        connection
            .execute(
                "INSERT INTO operation_history (
                    id, category, operation, safe_summary, result, started_at, duration_ms
                ) VALUES ('legacy-row', 'service', 'service-restart', 'Restarted nginx', 'success', 1, 5)",
                [],
            )
            .expect("insert legacy history row");

        connection
            .execute(
                "INSERT INTO servers (
                    id, name, host, port, username, auth_type, tags, created_at, updated_at
                ) VALUES ('legacy-server', 'Legacy', '198.51.100.10', 22, 'deploy', 'password', '[]', 1, 1)",
                [],
            )
            .expect("insert legacy server");
        connection
            .execute(
                "INSERT INTO database_connections (
                    id, server_id, name, engine, host, port, username, created_at, updated_at
                ) VALUES ('legacy-connection', 'legacy-server', 'Primary', 'postgresql', '127.0.0.1', 5432, 'app', 1, 1)",
                [],
            )
            .expect("insert legacy database connection");
        run_migrations(&mut connection).expect("upgrade existing database");

        assert_eq!(user_version(&connection), 9);
        let preserved: String = connection
            .query_row(
                "SELECT category FROM operation_history WHERE id = 'legacy-row'",
                [],
                |row| row.get(0),
            )
            .expect("preserved history row");
        assert_eq!(preserved, "service");
        let mode: String = connection
            .query_row(
                "SELECT connection_mode FROM database_connections WHERE id = 'legacy-connection'",
                [],
                |row| row.get(0),
            )
            .expect("migrated database connection");
        assert_eq!(mode, "ssh_tunnel");
        connection
            .execute(
                "INSERT INTO operation_history (
                    id, category, operation, safe_summary, result, started_at, duration_ms
                ) VALUES ('database-row', 'database', 'database-drop', 'Dropped app', 'success', 2, 6)",
                [],
            )
            .expect("database category is accepted after upgrade");

        // The migration runner skips applied versions, but every object in the
        // latest migration is also guarded so a manual reapply is safe.
        connection
            .execute_batch(MIGRATIONS[5].1)
            .expect("reapply database action history migration");
        assert_eq!(user_version(&connection), 9);
    }
}
