# Native desktop plugin broker smoke

This opt-in test uses an ephemeral loopback development shell, actual
`DesktopApp`/Wry construction, the production plugin custom protocol and a
disposable declarative fixture. It verifies read-only settings, initial and
live locale and theme updates, tour launch delivery, one shared subscription
and one release per topic across the modern hosted, legacy
hosted, and self-bundled broker, both initialization orders, and the sandbox's
opaque execution origin. No backend plugin process is started.

It is not a Vite startup or staged SonicBoom end-to-end test. The headless
Chromium app suite is not a substitute for either native engine. Run the
smoke once per engine after repinning, installing the exact lockfile, and
regenerating app-hosted modules. Use a debug/test-profile build. On Linux
reuse strict Forge build/distro setup and run under DBus + Xvfb. On Windows
use WebView2 Evergreen on a desktop-capable runner, the repository's usual
MSVC setup, and the native cargo wrapper.

## Linux (WebKitGTK)

```sh
sandbox=$(mktemp -d /tmp/tiktools-dev-broker.XXXXXX)
trap 'rm -rf "$sandbox"' EXIT
export TIKTOOLS_TEST_BUNDLED_PLUGIN_UI="$sandbox/bundled.mjs"
export GDK_BACKEND=x11 LIBGL_ALWAYS_SOFTWARE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1
bun build node_modules/@tiktools/plugin-ui/src/broker.ts --target=browser \
  --outfile="$TIKTOOLS_TEST_BUNDLED_PLUGIN_UI"
dbus-run-session -- xvfb-run -a node scripts/build/cargo-with-linker.mjs --forge test \
  -p tiktools-desktop --bin tiktools-desktop --locked \
  window::smoke::native_dev_origin::inline_broker_accepts_the_owned_native_dev_parent \
  -- --exact --ignored --test-threads=1
```

## Windows (WebView2)

```powershell
$root = Join-Path $env:TEMP ("tiktools-dev-broker-" + [guid]::NewGuid().ToString("N"))
$env:TIKTOOLS_TEST_BUNDLED_PLUGIN_UI = Join-Path $root "bundled.mjs"
New-Item -Type Directory $root | Out-Null
try {
  bun build node_modules/@tiktools/plugin-ui/src/broker.ts --target=browser --outfile="$env:TIKTOOLS_TEST_BUNDLED_PLUGIN_UI"
  if ($LASTEXITCODE) { throw "The SDK bundle could not be built" }
  node scripts/build/cargo-with-linker.mjs test -p tiktools-desktop --bin tiktools-desktop --locked window::smoke::native_dev_origin::inline_broker_accepts_the_owned_native_dev_parent -- --exact --ignored --test-threads=1
  if ($LASTEXITCODE) { throw "Native WebView smoke failed" }
} finally {
  Remove-Item -Recurse -Force $root
}
```

On a hosted runner, build once using the normal desktop lane or reuse its
output, then run this smoke manually or as a bounded step of up to one
minute (it has a 25-second in-process deadline). If the compile and runtime
are combined into a dedicated manual job, cap the whole job at 10 minutes
and report build failures/timeouts separately from runtime. This does not
start a duplicate automatic workflow.

The app fixture answers broker messages from the identified opaque iframe
only and never supplies native privileges or credentials. Unit coverage checks
the exact configured port, null packaged/pop-out responses and no package/cache
shadowing. A separate native follow-up can narrow the debug
`frame-ancestors` directive to the actual selected port; this change leaves
the existing CSP, sandbox, navigation and IPC untouched.

The test allocates its own empty profile in the Rust subprocess's temporary
directory, including an isolated WebView2 user-data folder. The wrapper may
select /dev/shm when the launcher used /tmp for the SDK bundle; that is
intentional. A failure trace separates main-page HTTP delivery, native
navigation and IPC, custom-protocol asset requests, and broker phases.
No fixture can signal success without both real iframe round trips.
