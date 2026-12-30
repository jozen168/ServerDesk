//! Locks down the production webview Content Security Policy.

#[test]
fn production_csp_is_restrictive_and_has_no_remote_script_sources() {
    let config: serde_json::Value =
        serde_json::from_str(include_str!("../tauri.conf.json")).expect("tauri config JSON");
    let csp = config["app"]["security"]["csp"]
        .as_str()
        .expect("production csp must be a string");
    for directive in [
        "default-src 'self'",
        "script-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-src 'none'",
        "connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost",
    ] {
        assert!(csp.contains(directive), "missing directive: {directive}");
    }
    assert!(
        !csp.contains("unsafe-eval"),
        "unsafe-eval must not be allowed"
    );
    let without_ipc = csp
        .replace("http://ipc.localhost", "")
        .replace("https://ipc.localhost", "");
    assert!(
        !without_ipc.contains("http://"),
        "no remote HTTP sources in production CSP"
    );
    assert!(
        !without_ipc.contains("https://"),
        "no remote HTTPS sources in production CSP"
    );

    let dev_csp = config["app"]["security"]["devCsp"]
        .as_str()
        .expect("development csp must be a string");
    assert!(dev_csp.contains("http://localhost:1420"));
    assert!(!dev_csp.contains("unsafe-eval"));
}
