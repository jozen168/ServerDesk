//! Shared request validation for live database adapters.
//!
//! Both SQLx adapters accept only a local loopback endpoint, whether it is the
//! listener published by an SSH tunnel or a local-direct database listener.
//! Malformed input is rejected before any driver sees secret material.

use super::{errors::DatabaseError, traits::DatabaseConnectRequest};

pub const LOOPBACK_VALIDATION_MESSAGE: &str =
    "Database connections must target a loopback endpoint on the local machine or an SSH tunnel.";

/// Validates and canonicalizes endpoint, account, and timeout fields shared by
/// MySQL and PostgreSQL.
///
/// Returning the normalized request is important: validating `localhost` and
/// then passing the original request to a driver would leave the final network
/// target implicit. Every adapter uses this return value, so the only accepted
/// host aliases become an explicit loopback address before a socket opens.
pub fn validate_connect_request(
    request: &DatabaseConnectRequest,
) -> Result<DatabaseConnectRequest, DatabaseError> {
    let mut normalized = request.clone();
    normalized.host = normalize_loopback_host(&request.host)?;

    if request.port == 0 {
        return Err(DatabaseError::validation(
            "A database port must be between 1 and 65535.",
        ));
    }

    let username = request.username.trim();
    if username.is_empty() {
        return Err(DatabaseError::validation(
            "A database username is required.",
        ));
    }
    if username.chars().any(char::is_control) {
        return Err(DatabaseError::validation(
            "The database username is not valid.",
        ));
    }

    if request
        .database
        .as_deref()
        .is_some_and(|database| database.chars().any(char::is_control))
    {
        return Err(DatabaseError::validation("The database name is not valid."));
    }

    if request.connect_timeout.is_zero() {
        return Err(DatabaseError::validation(
            "A database connect timeout is required.",
        ));
    }

    Ok(normalized)
}

/// Accepts only the loopback names that can safely represent a local-direct
/// database endpoint. `localhost` is canonicalized so DNS configuration cannot
/// change where a local profile connects.
pub fn normalize_loopback_host(host: &str) -> Result<String, DatabaseError> {
    if host.is_empty() {
        return Err(DatabaseError::validation("A database host is required."));
    }
    if host != host.trim()
        || host.chars().any(char::is_control)
        || host.chars().any(char::is_whitespace)
    {
        return Err(DatabaseError::validation("The database host is not valid."));
    }

    match host.to_ascii_lowercase().as_str() {
        "localhost" | "127.0.0.1" => Ok("127.0.0.1".to_string()),
        "::1" => Ok("::1".to_string()),
        _ => Err(DatabaseError::validation(LOOPBACK_VALIDATION_MESSAGE)),
    }
}

pub fn is_loopback_host(host: &str) -> bool {
    matches!(host, "127.0.0.1" | "::1")
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;
    use crate::database::DatabasePassword;

    fn request() -> DatabaseConnectRequest {
        DatabaseConnectRequest {
            host: "127.0.0.1".to_string(),
            port: 5432,
            socket: None,
            database: Some("app".to_string()),
            username: "app".to_string(),
            password: DatabasePassword::new("fixture-password"),
            read_only: true,
            ssl_mode: Some("preferred".to_string()),
            connect_timeout: Duration::from_secs(5),
        }
    }

    #[test]
    fn accepts_only_loopback_endpoints() {
        assert_eq!(
            validate_connect_request(&request())
                .expect("valid request")
                .host,
            "127.0.0.1"
        );

        let mut loopback = request();
        loopback.host = "::1".to_string();
        assert!(validate_connect_request(&loopback).is_ok());

        let mut localhost = request();
        localhost.host = "LOCALHOST".to_string();
        assert_eq!(
            validate_connect_request(&localhost)
                .expect("localhost alias")
                .host,
            "127.0.0.1"
        );

        for host in [
            "db.internal",
            "0.0.0.0",
            "127.0.0.2",
            "::",
            "[::1]",
            "127.0.0.1 ",
            "127.0.0.1\n",
        ] {
            let mut candidate = request();
            candidate.host = host.to_string();
            assert!(
                validate_connect_request(&candidate).is_err(),
                "host {host:?} must be rejected"
            );
        }
    }

    #[test]
    fn rejects_malformed_account_and_timeout_fields() {
        for mutate in [
            |request: &mut DatabaseConnectRequest| request.port = 0,
            |request: &mut DatabaseConnectRequest| request.username = " ".to_string(),
            |request: &mut DatabaseConnectRequest| request.username = "app\nuser".to_string(),
            |request: &mut DatabaseConnectRequest| request.database = Some("app\0".to_string()),
            |request: &mut DatabaseConnectRequest| request.connect_timeout = Duration::ZERO,
        ] {
            let mut candidate = request();
            mutate(&mut candidate);
            assert!(validate_connect_request(&candidate).is_err());
        }
    }

    #[test]
    fn loopback_check_is_exact() {
        for host in ["127.0.0.1", "::1"] {
            assert!(is_loopback_host(host));
        }
        for host in ["localhost", "127.0.0.2", "::", "0.0.0.0", ""] {
            assert!(!is_loopback_host(host));
        }
    }

    #[test]
    fn normalization_does_not_change_tunnel_loopback_targets() {
        for host in ["127.0.0.1", "::1"] {
            assert_eq!(normalize_loopback_host(host).expect("loopback"), host);
        }
    }
}
