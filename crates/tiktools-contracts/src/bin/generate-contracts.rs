use std::{env, fs, path::PathBuf};
use tiktools_contracts::event_catalog::EVENTS;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let output = env::args_os()
        .nth(1)
        .map(PathBuf::from)
        .ok_or("usage: generate-contracts <output-json>")?;
    if let Some(parent) = output.parent() {
        fs::create_dir_all(parent)?;
    }
    let schema = tiktools_contracts::automation_contract_schema();
    fs::write(
        output,
        format!("{}\n", serde_json::to_string_pretty(&schema)?),
    )?;
    // Only the migration generator needs the original names and payloads.
    if env::args_os().nth(2).as_deref() == Some(std::ffi::OsStr::new("--v1-inputs")) {
        let inputs: Vec<_> = EVENTS
            .iter()
            .filter_map(|entry| {
                let legacy = entry.legacy_id?;
                Some(serde_json::json!({
                    "id": entry.id,
                    "legacyId": legacy,
                    "legacyDataInterface": entry.legacy_data_interface,
                }))
            })
            .collect();
        println!("{}", serde_json::to_string(&inputs)?);
    }
    Ok(())
}
