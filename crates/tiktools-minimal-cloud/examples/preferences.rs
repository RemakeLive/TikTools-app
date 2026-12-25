//! Send just the two supported desktop fields to an explicit local experiment.
use serde::Deserialize;
use std::{io, num::NonZeroU16};
use tiktools_minimal_cloud::{Client, Document, Theme, Write};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Input {
    port: NonZeroU16,
    token: String,
    expected_revision: u64,
    preferences: Desktop,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Desktop {
    theme: Theme,
    reduced_motion: bool,
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), &'static str> {
    tiktools_tls::ensure_default_crypto_provider();
    let input: Input = serde_json::from_reader(io::stdin().lock()).map_err(|_| "invalid input")?;
    let client = Client::local(input.port, &input.token).map_err(|_| "invalid configuration")?;
    let write = Write {
        expected_revision: input.expected_revision,
        document: Document::Preferences {
            theme: input.preferences.theme,
            reduced_motion: input.preferences.reduced_motion,
        },
    };
    let record = client.put("desktop", &write).await.map_err(|error| {
        eprintln!("{error}");
        "desktop write failed"
    })?;
    println!("{}", record.revision);
    Ok(())
}
