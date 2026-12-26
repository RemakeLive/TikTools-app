//! One operation per process. Only private stdin can supply a credential.
use serde::{Deserialize, Serialize};
use std::{
    io::{self, IsTerminal, Read, Write as _},
    process::ExitCode,
};
use tiktools_minimal_cloud::{Backend, Backup, Client, Credentials, Error, Restore, Write};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Input {
    backend: Target,
    operation: Operation,
}

#[derive(Deserialize)]
#[serde(tag = "mode", rename_all = "kebab-case", deny_unknown_fields)]
enum Target {
    Hosted {
        credentials: Credentials,
    },
    Custom {
        origin: String,
        credentials: Credentials,
    },
    Local {
        origin: String,
    },
    Automation {
        port: std::num::NonZeroU16,
        token: String,
    },
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "lowercase", deny_unknown_fields)]
enum Operation {
    List {},
    Session {},
    Get {
        id: String,
    },
    Put {
        id: String,
        write: Write,
    },
    Restore {
        id: String,
        restore: Restore,
        confirm: bool,
    },
    Delete {
        id: String,
        expected_revision: u64,
    },
    Export {},
    Import {
        backup: Backup,
    },
    Catalog {},
}

fn encode(value: impl Serialize) -> Result<Vec<u8>, Error> {
    serde_json::to_vec(&value).map_err(|_| Error::Protocol)
}

async fn run(input: Input, mutation: bool) -> Result<(Vec<u8>, ExitCode), Error> {
    if matches!(input.operation, Operation::Restore { confirm: false, .. }) {
        return Err(Error::InvalidInput);
    }
    let (client, hosted) = match input.backend {
        Target::Hosted { credentials } => (
            Client::connect(Backend::default(), Some(credentials)).await?,
            true,
        ),
        Target::Custom {
            origin,
            credentials,
        } => (
            Client::connect(Backend::authenticated(&origin)?, Some(credentials)).await?,
            true,
        ),
        Target::Local { origin } => (
            Client::connect(Backend::single_owner(&origin)?, None).await?,
            false,
        ),
        Target::Automation { port, token } => (Client::local(port, &token)?, false),
    };
    let result = execute(&client, input.operation).await;
    let mut exit = ExitCode::SUCCESS;
    if hosted {
        if let Err(error) = client.logout().await {
            eprintln!("session revocation unconfirmed ({error})");
            if mutation && result.is_ok() {
                eprintln!("write succeeded, do not repeat it");
            }
            exit = ExitCode::from(5);
        }
    }
    if mutation && result.as_ref().is_err_and(|error| error.uncertain_write()) {
        eprintln!("write outcome unknown, read current state before retrying");
    }
    result.map(|output| (output, exit))
}

async fn execute(client: &Client, operation: Operation) -> Result<Vec<u8>, Error> {
    match operation {
        Operation::Session {} => encode(client.session().await?),
        Operation::List {} => encode(client.list().await?),
        Operation::Get { id } => encode(client.get(&id).await?),
        Operation::Put { id, write } => encode(client.put(&id, &write).await?),
        Operation::Restore { id, restore, .. } => encode(client.restore(&id, &restore).await?),
        Operation::Delete {
            id,
            expected_revision,
        } => encode(client.delete(&id, expected_revision).await?),
        Operation::Export {} => encode(client.export().await?),
        Operation::Import { backup } => encode(client.import(&backup).await?),
        Operation::Catalog {} => encode(client.catalog().await?),
    }
}

fn read_input() -> Option<Input> {
    if std::env::args_os().len() != 1 || io::stdin().is_terminal() {
        return None;
    }
    let mut bytes = Vec::new();
    let limit = 1024 * 1024;
    io::stdin().take(limit + 1).read_to_end(&mut bytes).ok()?;
    if bytes.len() > limit as usize {
        return None;
    }
    serde_json::from_slice(&bytes).ok()
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    let Some(input) = read_input() else {
        eprintln!("expected one private JSON request on stdin and no arguments");
        return ExitCode::from(2);
    };
    tiktools_tls::ensure_default_crypto_provider();
    let mutation = matches!(
        input.operation,
        Operation::Put { .. }
            | Operation::Restore { .. }
            | Operation::Delete { .. }
            | Operation::Import { .. }
    );
    match run(input, mutation).await {
        Ok((mut output, exit)) => {
            output.push(b'\n');
            let mut stdout = io::stdout().lock();
            if stdout
                .write_all(&output)
                .and_then(|()| stdout.flush())
                .is_err()
            {
                if mutation {
                    eprintln!("write committed but output lost, do not repeat it");
                } else {
                    eprintln!("cannot write result to stdout");
                }
                return ExitCode::from(4);
            }
            exit
        }
        Err(error) => {
            eprintln!("{error}");
            ExitCode::from(match error {
                Error::Configuration | Error::InvalidInput => 2,
                Error::Http(_) if mutation && error.uncertain_write() => 4,
                Error::Http(_) => 3,
                Error::Protocol | Error::Transport => 4,
            })
        }
    }
}
