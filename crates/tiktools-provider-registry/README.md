# LIVE provider registry

`tiktools help provider` lists the available commands. Registry operations
share the RemakeLive Studio application profile and run without starting the host.
Use the session commands with your normal RemakeLive Studio host running.

The registry selects a provider in this order.

1. The development directory selected by `tiktools provider link <directory>`.
2. The selected release stored in the application profile. This can be an
   installed package or a verified copy of a formerly bundled release.
3. The copy shipped with RemakeLive Studio, when available.

`tiktools provider unlink <id>` removes the local override. After `disable`
returns, new processes stay disabled until `enable` is called. Stop a running
stream with `tiktools provider disconnect <id> <stream>`.

## Installing a signed provider

A platform package directory contains these files.

- `provider.json` names the executable and declares the platform target, IPC
  protocol version and the executable's lowercase SHA-256 digest.
- The executable is beside the manifest. Windows uses an `.exe` extension.
- `provider.sig` contains the raw 64-byte Ed25519 signature of the exact
  `provider.json` bytes.

The public key is configured separately by the operator. Put the raw 32-byte
Ed25519 public key in `providers/trusted-keys/<key-id>.pub` within the RemakeLive Studio
application data directory. Obtain it independently from the package publisher
and verify it before adding it to the profile.

```bash
tiktools provider install ./provider-package publisher --first-rollback none
tiktools provider list
tiktools provider update ./provider-update publisher
tiktools provider rollback org.example.live
```

On the first installation in a shared profile, the offline CLI cannot tell
which bundled version another host has run. Run the command without
`--first-rollback` to see the CLI's candidate version and SHA-256 release ID.
Check the version and repeat with `--first-rollback <sha256>` to pin that
exact artifact. If there is no distinct fallback, explicitly choose
`--first-rollback none` as in the example. The command checks the choice
under the registry lock before changing any release. Omit this option on
subsequent updates, which preserve the installed release.

`install` accepts a new package or replaces one with the same provider ID.
`update` requires a bundled or previously installed provider. When replacing a
bundled provider for the first time, the registry stores a verified copy in the
shared profile for rollback. Hosts using that profile can launch the pinned
copy even when their own bundle is different or missing.
`remove` clears the development override and installed releases for an ID.
A bundled copy remains available according to its enabled state. If files
remain after deselection, use `remove` again to finish cleanup.

`tiktools provider info <id>` reports the effective provider at the top level.
The separate `selection` field records the installed or bundled choice beneath
any development link. Inspecting or rolling back that choice leaves the
development link active.

An older profile may lack a pinned copy of the outgoing bundle. If the CLI
cannot preserve that copy, `rollbackWarning` reports that the verified
rollback succeeded but reversing it will require reinstalling the package.

A rollback can take effect before the filesystem confirms durability. If the
command reports a durability warning, check `selection` in
`tiktools provider info <id>` before requesting another rollback.

Use the [offline sample](../../providers/mock/) to test the development
workflow with a provider that requires no credentials.
