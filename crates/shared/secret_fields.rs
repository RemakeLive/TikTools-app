//! Keep CLI output and workspace upload checks consistent for compound field names.
pub(crate) fn is_secret_key(key: &str) -> bool {
    let normalized: String = key
        .bytes()
        .filter(u8::is_ascii_alphanumeric)
        .map(|byte| byte.to_ascii_lowercase() as char)
        .collect();
    // Peeling representation suffixes also covers nested forms such as
    // private_key_pem_value. Leave metadata like tokenCount or secretRef alone.
    let mut name = normalized.as_str();
    while let Some(stem) = ["value", "pem", "text", "raw", "base64"]
        .iter()
        .find_map(|suffix| name.strip_suffix(suffix))
    {
        name = stem;
    }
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
