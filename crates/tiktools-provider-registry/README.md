# LIVE provider registry

`tiktools help provider` lists the available commands. Registry operations
share the TikTools application profile and run without starting the host.
Use the session commands with your normal TikTools host running.

The registry selects a provider in this order.

1. The development directory selected by `tiktools provider link <directory>`.
2. The signed package installed in the application profile.
3. The copy shipped with TikTools, when available.

`tiktools provider unlink <id>` removes the local override. `disable` stops
launches from any source until `enable` is called. Running streams can be
stopped with `tiktools provider disconnect <id> <stream>`.

## Installing a signed provider

A platform package directory contains these files.

- `provider.json` names the executable and declares the platform target, IPC
  protocol version and the executable's lowercase SHA-256 digest.
- The executable is beside the manifest. Windows uses an `.exe` extension.
- `provider.sig` contains the raw 64-byte Ed25519 signature of the exact
  `provider.json` bytes.

The public key is configured separately by the operator. Put the raw 32-byte
Ed25519 public key in `providers/trusted-keys/<key-id>.pub` within the TikTools
application data directory. Obtain it independently from the package publisher
and verify it before adding it to the profile.

```bash
tiktools provider install ./provider-package publisher
tiktools provider list
tiktools provider update ./provider-update publisher
tiktools provider rollback org.example.live
```

`install` accepts a new package or replaces one with the same provider ID.
`update` requires a bundled or previously installed provider. A successful update
preserves the prior installed release or the bundled copy for rollback.
`remove` clears the development override and installed releases for an ID.
A bundled copy remains available according to its enabled state.

Use the [offline sample](../../providers/mock/) to test the development
workflow with a provider that requires no credentials.
