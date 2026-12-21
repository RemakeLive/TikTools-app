//! An opaque grant for one verified native plugin page. No control endpoint
//! accepts a grant, package identity, or arbitrary downstream method name.
use super::{documents::valid_id, GATEWAY_PLUGIN_ID};
use crate::AppCore;
use serde::Deserialize;
use serde_json::{json, Value};
use std::path::Path;
use tiktools_plugin_installer::InstalledPackageEvidence;

pub(super) const ACCESS: &str = "widgets.documents";

#[derive(PartialEq, Eq)]
pub struct WidgetSession {
    proof: InstalledPackageEvidence,
    activation: u64,
}

#[derive(Deserialize)]
#[serde(
    tag = "method",
    content = "params",
    deny_unknown_fields,
    rename_all_fields = "camelCase"
)]
pub enum WidgetRequest {
    #[serde(rename = "overlaysV1.status")]
    Status {},
    #[serde(rename = "overlaysV1.documentsList")]
    List {},
    #[serde(rename = "overlaysV1.documentsGet")]
    Get { id: String },
    #[serde(rename = "overlaysV1.documentsCreate")]
    Create { kind: String },
    #[serde(rename = "overlaysV1.documentsSave")]
    Save {
        id: Option<String>,
        title: String,
        template: String,
        behavior: Value,
    },
    #[serde(rename = "overlaysV1.documentsDelete")]
    Delete { id: String },
    #[serde(rename = "overlaysV1.copyDocumentUrl")]
    Copy { id: String },
}

impl AppCore {
    /// Cheap routing predicate only. A candidate still requires full verification.
    pub fn is_widget_page(plugin: &str, page: &str) -> bool {
        plugin == GATEWAY_PLUGIN_ID && page == "overlays"
    }

    /// Called before loading the native window, never by a plugin RPC.
    pub fn widget_session(
        &self,
        plugin: &str,
        page: &str,
        directory: &Path,
    ) -> Option<WidgetSession> {
        if !Self::is_widget_page(plugin, page) || directory != self.db.paths().plugins.join(plugin)
        {
            return None;
        }
        self.with_widget_grant(Some)
    }

    // Match the existing plugin invocation -> store order. Keep the store
    // lease through the operation. Compilation can start the toolchain, so
    // do not hold a loader lifecycle lock across that call.
    fn with_widget_grant<T>(&self, apply: impl FnOnce(WidgetSession) -> Option<T>) -> Option<T> {
        let id = GATEWAY_PLUGIN_ID;
        let _invocation = self.plugin_state.invocation_gate.lock().ok()?;
        let store = self
            .plugin_packages()
            .ok()?
            .installer
            .try_lock_store()
            .ok()?;
        let paths = self.db.paths();
        if !store
            .matches_roots(&paths.plugins, &paths.plugin_store())
            .ok()?
            || !self.plugin_ready(id)
        {
            return None;
        }
        let plugin = self.require_discovered(id).ok()?;
        let manifest = &plugin.manifest;
        let ui = manifest.ui.as_ref()?;
        if plugin.source != tiktools_plugin_loader::PluginSource::User
            || plugin.directory != paths.plugins.join(id)
            || manifest.schema_version != 3
            || ui.mode != tiktools_plugin_api::ui::PluginUiMode::Webview
            || ui.entry.as_deref() != Some("ui/index.html")
            || !ui.pages.iter().any(|page| page.id == "overlays")
            || !manifest.capabilities.iter().any(|item| item == ACCESS)
            || !manifest.permissions.iter().any(|item| item == ACCESS)
        {
            return None;
        }
        let receipt = store.receipt(id).ok()??;
        if receipt.origin.registry_name() != Some(tiktools_plugin_registry::OFFICIAL_REGISTRY_NAME)
            || receipt.cloud_artifact.is_none()
            || receipt.granted_permissions != manifest.permissions
            || receipt.granted_capabilities != manifest.capabilities
        {
            return None;
        }
        let proof = store.inspect_verified(id).ok()?;
        let InstalledPackageEvidence::Verified {
            publisher, version, ..
        } = &proof
        else {
            return None;
        };
        if publisher != "tiktools" || version != &manifest.version {
            return None;
        }
        let disk = std::fs::read_to_string(plugin.directory.join("plugin.json")).ok()?;
        let parsed = tiktools_plugin_api::PluginManifest::from_json_str(&disk).ok()?;
        if serde_json::to_value(parsed).ok()? != serde_json::to_value(manifest).ok()? {
            return None;
        }
        let activation = self.ensure_widget_activation()?;
        apply(WidgetSession { proof, activation })
    }

    // Only after verifying the package under the invocation gate. Fresh
    // installs default to enabled without a persisted activation row.
    fn ensure_widget_activation(&self) -> Option<u64> {
        let mut activation = self.plugin_state.activation.write().ok()?;
        let row = activation
            .entry(GATEWAY_PLUGIN_ID.to_owned())
            .or_insert_with(|| crate::plugin_runtime::PluginActivation {
                installed: true,
                enabled: true,
                generation: self
                    .plugin_state
                    .activation_revision
                    .fetch_add(1, std::sync::atomic::Ordering::AcqRel),
            });
        (row.installed && row.enabled).then_some(row.generation)
    }

    fn widget_activation(&self) -> Option<u64> {
        let activation = self.plugin_state.activation.read().ok()?;
        let row = activation.get(GATEWAY_PLUGIN_ID)?;
        (row.installed && row.enabled).then_some(row.generation)
    }

    /// Must run on a blocking worker. Revalidate the issuing page after
    /// package verification and before admitting any document operation.
    pub fn run_widget_request(
        &self,
        session: &WidgetSession,
        request: WidgetRequest,
        live: impl Fn() -> bool,
        admit: impl FnOnce() -> bool,
    ) -> Option<Value> {
        self.with_widget_grant(|current| {
            if &current != session || !live() || !admit() {
                return None;
            }
            let result = self.apply_widget_request(request)?;
            (live() && self.widget_activation() == Some(session.activation)).then_some(result)
        })
    }

    fn apply_widget_request(&self, request: WidgetRequest) -> Option<Value> {
        use WidgetRequest::*;
        let existing = |id: &str| {
            valid_id(id)
                && self
                    .documents_index()
                    .is_ok_and(|ids| ids.iter().any(|s| s == id))
        };
        match request {
            Status {} => {
                let status = tokio::runtime::Handle::current()
                    .block_on(self.widgets_status())
                    .ok()?;
                Some(json!({"state": status.state, "port": status.port,"error":null}))
            }
            List {} => serde_json::to_value(self.widgets_documents_list().ok()?).ok(),
            Get { id } if existing(&id) => {
                serde_json::to_value(self.widgets_documents_get(&id).ok()?).ok()
            }
            Create { kind } => {
                serde_json::to_value(self.widgets_documents_create(&kind).ok()?).ok()
            }
            Save {
                id,
                title,
                behavior,
                template,
            } if id.as_deref().is_none_or(existing)
                && template.len() <= 256 * 1024
                && behavior.to_string().len() <= 4096 =>
            {
                serde_json::to_value(
                    self.widgets_documents_save(id.as_deref(), &title, &behavior, &template)
                        .ok()?,
                )
                .ok()
            }
            Delete { id } if existing(&id) => {
                self.widgets_documents_delete(&id).ok()?;
                Some(json!({"ok":true}))
            }
            Copy { id } if existing(&id) => {
                serde_json::to_value(self.widgets_copy_document_url(&id).ok()?).ok()
            }
            _ => None,
        }
    }
}

#[test]
fn only_typed_operations_and_closed_fields_are_admitted() {
    for (method, params) in [
        ("overlaysV1.status", json!({"pluginId":"other"})),
        ("overlaysV1.documentsGet", json!({"id":"doc","path":"file"})),
        ("overlaysV1.documentsSave", json!({"id":"doc"})),
        ("app.state.get", json!({})),
    ] {
        assert!(
            serde_json::from_value::<WidgetRequest>(json!({"method":method,"params":params}))
                .is_err()
        );
    }
    assert!(serde_json::from_value::<WidgetRequest>(
        json!({"method":"overlaysV1.documentsGet","params":{"id":"doc"}})
    )
    .is_ok());
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::control::widgets::tests::{close_documents, document_core};

    #[test]
    fn only_the_owning_activation_invalidates_document_access() {
        let (core, root) = document_core();
        assert_eq!(core.widget_activation(), None);
        let original = core.ensure_widget_activation().unwrap();
        assert_eq!(core.ensure_widget_activation(), Some(original));
        core.set_plugin_activation("example.other", true, true);
        core.set_plugin_activation("example.other", true, false);
        core.clear_plugin_activation("example.other");
        assert_eq!(core.widget_activation(), Some(original));
        core.set_plugin_activation(GATEWAY_PLUGIN_ID, true, false);
        assert_eq!(core.ensure_widget_activation(), None);
        assert_eq!(core.widget_activation(), None);
        core.set_plugin_activation(GATEWAY_PLUGIN_ID, true, true);
        let enabled = core.widget_activation().unwrap();
        assert_ne!(enabled, original);
        core.clear_plugin_activation(GATEWAY_PLUGIN_ID);
        assert_eq!(core.widget_activation(), None);
        let reinstalled = core.ensure_widget_activation().unwrap();
        assert_ne!(reinstalled, enabled);
        assert_ne!(reinstalled, original);
        close_documents(core, root);
    }

    #[test]
    fn only_indexed_documents_can_be_changed_and_duplicates_keep_the_source() {
        let (core, root) = document_core();
        let list = core.apply_widget_request(WidgetRequest::List {}).unwrap();
        let id = list[0]["id"].as_str().unwrap().to_owned();
        let original = core
            .apply_widget_request(WidgetRequest::Get { id: id.clone() })
            .unwrap();
        let save = |id| WidgetRequest::Save {
            id,
            title: "Copy".to_owned(),
            template: original["template"].as_str().unwrap().to_owned(),
            behavior: original["behavior"].clone(),
        };
        assert!(core
            .apply_widget_request(save(Some("unindexed".into())))
            .is_none());
        assert!(core
            .apply_widget_request(WidgetRequest::Delete {
                id: "unindexed".into()
            })
            .is_none());
        let copy = core.apply_widget_request(save(None)).unwrap();
        assert_ne!(copy["id"], original["id"]);
        let duplicate = copy["id"].as_str().unwrap().to_owned();
        assert!(core
            .apply_widget_request(save(Some(duplicate.clone())))
            .is_some());
        assert_eq!(
            core.apply_widget_request(WidgetRequest::Delete { id: duplicate })
                .unwrap(),
            json!({"ok":true})
        );
        assert_eq!(
            core.apply_widget_request(WidgetRequest::Get { id })
                .unwrap(),
            original
        );
        assert!(core
            .widget_session(
                GATEWAY_PLUGIN_ID,
                "overlays",
                &core.db.paths().plugins.join(GATEWAY_PLUGIN_ID)
            )
            .is_none());
        close_documents(core, root);
    }
}
