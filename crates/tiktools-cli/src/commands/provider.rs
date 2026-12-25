//! Local provider management and live session commands.
use super::spec::{DomainSpec, VerbSpec};
use serde_json::{json, Value};
use std::path::PathBuf;
use tiktools_provider_registry::{valid_key_id, InstallMode, ProviderEntry, ProviderRegistry};

pub(crate) const SPEC: DomainSpec = DomainSpec {
    domain: "provider",
    summary: "manage LIVE providers",
    verbs: &[
        VerbSpec::new(
            "channels",
            "provider channels <id> [keyword]",
            "browse public live channels as a guest",
        ),
        VerbSpec::new("list", "provider list", "list providers"),
        VerbSpec::new(
            "sessions",
            "provider sessions",
            "list active provider streams",
        ),
        VerbSpec::new(
            "connect",
            "provider connect <id> <stream> <channel>",
            "connect a provider stream",
        )
        .destructive(),
        VerbSpec::new(
            "disconnect",
            "provider disconnect <id> <stream>",
            "disconnect a provider stream",
        )
        .destructive(),
        VerbSpec::new("info", "provider info <id>", "inspect a provider"),
        VerbSpec::new("link", "provider link <directory>", "link a local provider").destructive(),
        VerbSpec::new("unlink", "provider unlink <id>", "remove a local override").destructive(),
        VerbSpec::new(
            "install",
            "provider install <directory> <key-id> [--first-rollback <sha256|none>]",
            "install or replace a provider from a signed package directory",
        )
        .destructive(),
        VerbSpec::new(
            "update",
            "provider update <directory> <key-id> [--first-rollback <sha256|none>]",
            "replace an existing bundled or installed provider with a signed package",
        )
        .destructive(),
        VerbSpec::new("enable", "provider enable <id>", "enable a provider").destructive(),
        VerbSpec::new("disable", "provider disable <id>", "disable a provider").destructive(),
        VerbSpec::new(
            "rollback",
            "provider rollback <id>",
            "restore the previous installed release or the bundled provider",
        )
        .destructive(),
        VerbSpec::new("remove", "provider remove <id>", "remove a provider").destructive(),
    ],
};

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Command {
    List,
    Sessions,
    Channels(String, String),
    Connect {
        id: String,
        stream: String,
        channel: String,
    },
    Disconnect {
        id: String,
        stream: String,
    },
    Info(String),
    Link(PathBuf),
    Unlink(String),
    Install(PathBuf, String, Option<String>),
    Update(PathBuf, String, Option<String>),
    Enable(String),
    Disable(String),
    Rollback(String),
    Remove(String),
}

pub(crate) fn parse(args: &[String]) -> Result<Command, String> {
    match args {
        [verb, id, rest @ ..] if verb == "channels" && !id.is_empty() && rest.len() <= 1 => {
            Ok(Command::Channels(id.clone(), rest.first().cloned().unwrap_or_default()))
        }
        [verb] if verb == "list" => Ok(Command::List),
        [verb] if verb == "sessions" => Ok(Command::Sessions),
        [verb, id, stream, channel] if verb == "connect" => Ok(Command::Connect {
            id: id.clone(),
            stream: stream.clone(),
            channel: channel.clone(),
        }),
        [verb, id, stream] if verb == "disconnect" => Ok(Command::Disconnect {
            id: id.clone(),
            stream: stream.clone(),
        }),
        [verb, value] if !value.is_empty() => match verb.as_str() {
            "info" => Ok(Command::Info(value.clone())),
            "link" => Ok(Command::Link(value.into())),
            "unlink" => Ok(Command::Unlink(value.clone())),
            "enable" => Ok(Command::Enable(value.clone())),
            "disable" => Ok(Command::Disable(value.clone())),
            "rollback" => Ok(Command::Rollback(value.clone())),
            "remove" => Ok(Command::Remove(value.clone())),
            _ => Err(format!("unknown provider command: {verb}")),
        },
        [verb, path, key, flag, digest]
            if !path.is_empty() && valid_key_id(key) && flag == "--first-rollback"
                && (digest == "none" || (digest.len() == 64 && digest.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase()))) =>
        {
            let confirmation = Some(digest.clone());
            match verb.as_str() {
                "install" => Ok(Command::Install(path.into(), key.clone(), confirmation)),
                "update" => Ok(Command::Update(path.into(), key.clone(), confirmation)),
                _ => Err(format!("unknown provider command: {verb}")),
            }
        }
        [verb, path, key] if !path.is_empty() && valid_key_id(key) => match verb.as_str() {
            "install" => Ok(Command::Install(path.into(), key.clone(), None)),
            "update" => Ok(Command::Update(path.into(), key.clone(), None)),
            _ => Err(format!("unknown provider command: {verb}")),
        },
        _ => Err("usage: provider <list|info|sessions|connect|disconnect|link|unlink|install|update|enable|disable|rollback|remove> ...".into()),
    }
}

impl Command {
    /// Route live operations through the same transport and error handling
    /// as raw control calls. Registry-only operations run without a host.
    pub(crate) fn as_rpc(&self) -> Option<Vec<String>> {
        let (method, params) = match self {
            Self::Channels(id, keyword) => (
                "live.provider.channels",
                json!({"providerId":id,"keyword":keyword}),
            ),
            Self::Sessions => ("live.provider.sessions", json!({})),
            Self::Connect {
                id,
                stream,
                channel,
            } => (
                "live.provider.connect",
                json!({"providerId": id, "stream": stream, "channel": channel}),
            ),
            Self::Disconnect { id, stream } => (
                "live.provider.disconnect",
                json!({"providerId": id, "stream": stream}),
            ),
            _ => return None,
        };
        Some(vec!["rpc".into(), method.into(), params.to_string()])
    }
}

pub(crate) fn execute(command: Command) -> Result<Value, String> {
    let state = tiktools_core::paths::AppPaths::from_environment()
        .data
        .join("providers");
    let bundled = tiktools_core::paths::bundled_provider_root();
    let registry = ProviderRegistry::new(state, bundled);
    let value = |result| serde_json::to_value(result).map_err(|e| e.to_string());
    match command {
        Command::List => value(registry.list().map_err(|e| e.to_string())?),
        Command::Info(id) => {
            serde_json::to_value(registry.inspect(&id).map_err(|error| error.to_string())?)
                .map_err(|error| error.to_string())
        }
        Command::Link(path) => {
            serde_json::to_value(registry.link(&path).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())
        }
        Command::Unlink(id) => {
            registry.unlink(&id).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "unlinked": true}))
        }
        Command::Enable(id) => {
            registry.set_enabled(&id, true).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "enabled": true}))
        }
        Command::Disable(id) => {
            registry
                .set_enabled(&id, false)
                .map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "enabled": false}))
        }
        Command::Rollback(id) => {
            rollback_output(registry.rollback(&id).map_err(|e| e.to_string())?)
        }
        Command::Remove(id) => {
            registry.remove(&id).map_err(|e| e.to_string())?;
            Ok(json!({"id": id, "removed": true}))
        }
        Command::Install(dir, key_id, confirmation) => {
            let registry = registry.offline_install(confirmation);
            serde_json::to_value(
                registry
                    .apply_directory(&dir, &key_id, InstallMode::Install)
                    .map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())
        }
        Command::Update(dir, key_id, confirmation) => {
            let registry = registry.offline_install(confirmation);
            serde_json::to_value(
                registry
                    .apply_directory(&dir, &key_id, InstallMode::Update)
                    .map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())
        }
        Command::Sessions
        | Command::Channels(..)
        | Command::Connect { .. }
        | Command::Disconnect { .. } => {
            Err("provider session commands require a running host".into())
        }
    }
}

fn rollback_output(mut entry: ProviderEntry) -> Result<Value, String> {
    if let Some(warning) = &mut entry.durability_warning {
        warning.push_str(&format!(
            ". Inspect the selection field with tiktools provider info {} before requesting another rollback.",
            entry.id
        ));
    }
    serde_json::to_value(entry).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_key_path_traversal_and_wrong_arity() {
        assert!(parse(&["install".into(), "package".into(), "../key".into()]).is_err());
        assert!(parse(&["enable".into()]).is_err());
        assert_eq!(
            parse(&["update".into(), "package".into(), "official".into()]).unwrap(),
            Command::Update("package".into(), "official".into(), None)
        );
        assert!(parse(&["install".into(), "package".into(), "CON".into()]).is_err());
    }

    #[test]
    fn first_rollback_accepts_only_an_exact_digest_or_none() {
        let args =
            |value: &str| ["install", "pkg", "key", "--first-rollback", value].map(str::to_owned);
        assert_eq!(
            parse(&args("none")).unwrap(),
            Command::Install("pkg".into(), "key".into(), Some("none".into()))
        );
        assert!(parse(&args(&"e".repeat(64))).is_ok());
        assert!(parse(&args("auto")).is_err());
    }

    #[test]
    fn routes_sessions_to_control_and_unlink_to_local_registry() {
        let directory = parse(&["channels".into(), "example.live".into(), "art".into()]).unwrap();
        let rpc = directory.as_rpc().unwrap();
        assert_eq!(rpc[1], "live.provider.channels");
        assert_eq!(
            serde_json::from_str::<Value>(&rpc[2]).unwrap(),
            json!({"providerId":"example.live","keyword":"art"})
        );
        let sessions = parse(&["sessions".into()]).unwrap();
        assert_eq!(
            sessions.as_rpc().unwrap(),
            ["rpc", "live.provider.sessions", "{}"],
        );
        let unlink = parse(&["unlink".into(), "org.remakelive.mock".into()]).unwrap();
        assert_eq!(unlink, Command::Unlink("org.remakelive.mock".into()));
        assert!(unlink.as_rpc().is_none());
    }
    #[test]
    fn rollback_output_reports_visible_selection_with_a_durability_warning() {
        let output = rollback_output(ProviderEntry {
            id: "org.remakelive.mock".into(),
            enabled: true,
            source: Some(tiktools_provider_registry::ProviderSource::Local),
            manifest: None,
            rollback_available: true,
            error: None,
            durability_warning: Some("selection changed, but durability is unconfirmed".to_owned()),
            rollback_warning: None,
            selection: Some(tiktools_provider_registry::ProviderSelection {
                source: tiktools_provider_registry::ProviderSource::Bundled,
                release_digest: Some("a".repeat(64)),
                manifest: None,
                error: None,
            }),
        })
        .unwrap();
        assert_eq!(output["source"], "local");
        assert_eq!(output["selection"]["source"], "bundled");
        assert_eq!(output["selection"]["releaseDigest"], "a".repeat(64));
        let warning = output["durabilityWarning"].as_str().unwrap();
        assert!(warning.contains("tiktools provider info org.remakelive.mock"));
    }
}
