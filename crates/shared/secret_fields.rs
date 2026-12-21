//! Keep CLI output and workspace upload checks consistent for compound field names.
pub(crate) fn is_secret_key(key: &str) -> bool {
    let normalized: String = key
        .bytes()
        .filter(u8::is_ascii_alphanumeric)
        .map(|byte| byte.to_ascii_lowercase() as char)
        .collect();
    let name = ["value", "pem", "text"]
        .iter()
        .find_map(|suffix| normalized.strip_suffix(suffix))
        .unwrap_or(&normalized);
    [
        "password",
        "passwd",
        "secret",
        "token",
        "cookie",
        "authorization",
        "apikey",
        "privatekey",
        "secretkey",
        "signingkey",
        "credential",
        "credentials",
    ]
    .iter()
    .any(|suffix| name.ends_with(suffix))
}
