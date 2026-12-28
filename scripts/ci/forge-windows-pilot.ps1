param([ValidateSet('Desktop', 'WebView', 'Workspace', 'WorkspaceLlvm', 'CargoIpc', 'CargoDiscovery', 'CargoSync', 'Release', 'Parity')][string]$Mode = 'Parity')
$ErrorActionPreference = 'Stop'
function Run-Native([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with $LASTEXITCODE" }
}
if ($env:RUNNER_OS -ne 'Windows' -or $env:RUNNER_ARCH -ne 'X64') { throw 'Requires Windows x64' }
if ($env:RUSTUP_TOOLCHAIN -ne '1.100.1-x86_64-pc-windows-msvc') { throw 'Wrong Rust toolchain' }
if (-not $env:INCLUDE -or -not (Get-Command link.exe -ErrorAction SilentlyContinue)) { throw 'Missing MSVC environment' }
if (-not (Get-Command mold-link.exe -ErrorAction SilentlyContinue)) { throw 'Missing mold-link.exe (install via scripts/ci/install-windows-mold.ps1)' }
$env:CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER = 'mold-link'
$perl = 'C:\Strawberry\perl\bin\perl.exe'
if (-not (Test-Path $perl)) { throw 'Missing native Strawberry Perl' }
$perlOs = Run-Native $perl @('-e', 'print $^O')
if ($perlOs -ne 'MSWin32') { throw 'Expected native Windows Perl' }
$env:OPENSSL_SRC_PERL = $perl
foreach ($name in @('RUSTC_WRAPPER', 'RUSTC_WORKSPACE_WRAPPER')) {
    Remove-Item "Env:$name" -ErrorAction SilentlyContinue
}
$version = 'v0.2.3'
$name = "forge-${version}-x86_64-pc-windows-msvc.tar.gz"
$expected = 'de69e94701b5cf0fde3437d897d19e08cc676c703d3a9f62cef120362ea42b91'
$root = Join-Path $env:RUNNER_TEMP ('forge-pilot-' + [guid]::NewGuid().ToString('N'))
$null = New-Item $root -ItemType Directory
$zip = Join-Path $root $name
$release = "https://github.com/0xtlt/forge/releases/download/$version"
Run-Native curl.exe @('-q', '-fsSL', '--proto', '=https', '--max-time', '120', "$release/$name", '-o', $zip)
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ine $expected) { throw 'Forge archive SHA256 mismatch' }
Run-Native tar.exe @('-xzf', $zip, '-C', $root, './bin/forge.exe', './backend/rustc_codegen_forge.dll')
$forge = Join-Path $root 'bin/forge.exe'
$backend = Join-Path $root 'backend/rustc_codegen_forge.dll'
$useStore = $env:TIKTOOLS_FORGE_STORE -eq '1' -and $Mode -in @('Desktop', 'WebView')
$env:FORGE_HOME = if ($useStore) { 'C:\fw-forge-home' } else { Join-Path $root 'home' }
$env:FORGE_NATIVE_CACHE = '0'
$env:FORGE_BACKEND = $backend
$env:FORGE_EXPERIMENTAL_WINDOWS = '1'
$env:FORGE_NO_LLVM_FALLBACK = '1'
$env:FORGE_JOBS = '2'
$env:FORGE_THREADS = '1'
$reported = @(Run-Native $forge @('--forge-version'))
if ($reported[0] -notmatch '^forge v0\.2\.3 \(1a743bd24ca2,') { throw 'Incorrect Forge release' }
$rust = Run-Native rustc @('-vV')
if ($rust[0] -ne 'rustc 1.100.1 (20ddd0171 2026-11-25)' -or
    $rust -notcontains 'host: x86_64-pc-windows-msvc') { throw 'Incompatible rustc identity' }
$rust | Write-Output
Run-Native cargo @('fetch', '--locked', '--target', 'x86_64-pc-windows-msvc')
$metadata = (Run-Native cargo @('metadata', '--locked', '--offline', '--format-version', '1', '--filter-platform', 'x86_64-pc-windows-msvc') | Out-String) | ConvertFrom-Json
$client = @($metadata.packages | Where-Object { $_.name -eq 'tiktools-js-client' })
if ($client.Count -ne 1) { throw 'Expected one locked RemakeLive Studio JS runtime dependency' }
$runtime = @(Get-Content (Join-Path (Split-Path $client[0].manifest_path) 'runtimes.lock'))
$tag = $runtime[0]
$targetRow = @($runtime | Where-Object { $_ -match '^x86_64-pc-windows-msvc\s' })
if ($tag -notmatch '^[a-zA-Z0-9._-]+$' -or $targetRow.Count -ne 1 -or
    $targetRow[0] -notmatch '^x86_64-pc-windows-msvc\s+([a-zA-Z0-9._-]+)\s+([a-f0-9]{64})$') {
    throw 'Invalid Windows asset in the locked RemakeLive Studio JS runtime'
}
$asset, $digest = $Matches[1], $Matches[2]
$env:TIKTOOLS_JS_CACHE_DIR = Join-Path $root 'js-cache'
$null = New-Item $env:TIKTOOLS_JS_CACHE_DIR -ItemType Directory
$binary = Join-Path $env:TIKTOOLS_JS_CACHE_DIR $digest
$url = "https://github.com/RemakeLive/remakelive-studio-js-runtime/releases/download/$tag/$asset"
Run-Native curl.exe @('-q', '-fsSL', '--proto', '=https', '--proto-redir', '=https', '--max-time', '120', $url, '-o', $binary)
if ((Get-FileHash $binary -Algorithm SHA256).Hash -ine $digest) { throw 'Windows JS runtime SHA256 mismatch' }
# The dependency build script still verifies its signed runtimes.lock before using the cached binary.
$env:FORGE_OFFLINE = '1'
$strict = @('--no-llvm-fallback', '--no-store', '--unwind')
if ($useStore) {
    $strict = @('--no-llvm-fallback', '--unwind')
    $null = New-Item $env:FORGE_HOME -ItemType Directory -Force
    if ($env:GITHUB_ENV) {
        "TIKTOOLS_WINDOWS_FORGE_EXE=$forge" | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8
    }
}
$env:CARGO_TARGET_DIR = 'C:\fw-forge'
$env:CARGO_BUILD_BUILD_DIR = 'C:\fw-forge-build'
if ($useStore) { Run-Native $forge @('store', 'status') }
if ($Mode.StartsWith('Cargo')) {
    # Stock Cargo + libtest, exact tests, one process per selection.
    $env:CARGO_TARGET_DIR = 'C:\fw-stock'
    $env:CARGO_BUILD_BUILD_DIR = 'C:\fw-stock-build'
    $reportDir = Join-Path $env:RUNNER_TEMP 'forge-workspace-report'
    $null = New-Item $reportDir -ItemType Directory -Force
    $log = Join-Path $reportDir 'cargo-fixtures.log'
    $failed = @()
    $selected = @(
        @{ Package = 'tiktools-cli'; Target = @('--test', 'client_integration'); Name = 'connected_concurrent_calls_share_clients' }
        @{ Package = 'tiktools-core'; Target = '--lib'; Name = 'services::token_import::discovery::tests::discovers_libraries_and_profiles_without_reading_credentials' }
        @{ Package = 'tiktools-cloud-sync'; Target = '--lib'; Name = 'protocol_fence::tests::cutover_fences_all_v1_leases_and_recovers_preparing_after_restart' }
    )
    $fixtureIndex = @{ CargoIpc = 0; CargoDiscovery = 1; CargoSync = 2 }
    foreach ($test in @($selected[$fixtureIndex[$Mode]])) {
        $title = "$($test.Package) $($test.Name)"
        "Stock Cargo: $title" | Tee-Object -FilePath $log -Append
        $arguments = @('test', '--locked', '-p', $test.Package) + @($test.Target) + @($test.Name, '--', '--exact', '--test-threads=1', '--nocapture')
        if ($Mode -eq 'CargoIpc') {
            "Building stock Cargo IPC fixture (no test execution yet)" | Tee-Object -FilePath $log -Append
            cargo test --locked -p tiktools-cli --test client_integration --no-run 2>&1 | Tee-Object -FilePath $log -Append
            if ($LASTEXITCODE -ne 0) { throw 'Stock Cargo IPC fixture build failed' }
            "Build succeeded; executing exact stock Cargo IPC fixture" | Tee-Object -FilePath $log -Append
        }
        $lines = @()
        cargo @arguments 2>&1 | Tee-Object -FilePath $log -Append | ForEach-Object {
            $lines += "$_"
            Write-Output $_
        }
        $code = $LASTEXITCODE
        if ($code -ne 0 -or -not ($lines -match '^running 1 test$')) { $failed += $title }
    }
    if ($failed.Count) { throw "Stock Cargo failures or missing exact cases: $($failed -join '; ')" }
    exit 0
}
if ($Mode -eq 'Release') {
    # Release artifacts must be compiled in this run. A restored Cargo target
    # could otherwise satisfy fingerprints with units produced by the stock
    # compiler, so use an uncached target directory and copy only the verified
    # final executable into the packaging layout.
    $repository = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
    $forgeTarget = 'C:\fw-release-target'
    $env:CARGO_TARGET_DIR = $forgeTarget
    $env:CARGO_BUILD_BUILD_DIR = 'C:\fw-release-build'
    $buildStarted = Get-Date
    Run-Native $forge (@('build') + $strict + @('--release', '--locked', '-p', 'tiktools-desktop'))
    $buildSeconds = [int]((Get-Date) - $buildStarted).TotalSeconds
    $built = Join-Path $forgeTarget 'release\tiktools-desktop.exe'
    if (-not (Test-Path $built)) { throw 'Forge did not produce the Windows desktop executable' }
    Run-Native node @('scripts/release/check-windows-pe.ts', $built)
    $packageTarget = Join-Path $repository 'target\release'
    $null = New-Item $packageTarget -ItemType Directory -Force
    Copy-Item $built (Join-Path $packageTarget 'tiktools-desktop.exe') -Force
    $digest = (Get-FileHash (Join-Path $packageTarget 'tiktools-desktop.exe') -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($env:GITHUB_STEP_SUMMARY) {
        "Windows release executable built with pinned Forge v0.2.3 in $buildSeconds s; SHA256: $digest" | Add-Content $env:GITHUB_STEP_SUMMARY
    }
    exit 0
}
if ($Mode -eq 'Desktop') {
    $env:CARGO_PROFILE_RELEASE_OPT_LEVEL = '0'
    $env:CARGO_PROFILE_RELEASE_DEBUG = '0'
    Run-Native $forge (@('build') + $strict + @('--release', '--locked', '-p', 'tiktools-cli', '--features', 'tiktools-cli/local-web', '-p', 'tiktools-desktop'))
    Run-Native node @('scripts/release/check-windows-pe.ts', "$env:CARGO_TARGET_DIR/release/tiktools-desktop.exe")
    if ($useStore) { Run-Native $forge @('store', 'status') }
    exit 0
}
if ($Mode -eq 'WebView') {
    $env:TIKTOOLS_TEST_BUNDLED_PLUGIN_UI = Join-Path $root 'bundled.mjs'
    Run-Native bun @('build', 'node_modules/@tiktools/plugin-ui/src/broker.ts', '--target=browser', "--outfile=$env:TIKTOOLS_TEST_BUNDLED_PLUGIN_UI")
    $target = 'window::smoke::native_dev_origin::inline_broker_accepts_the_owned_native_dev_parent'
    $lines = @(Run-Native $forge (@('test') + $strict + @('-p', 'tiktools-desktop', '--bin', 'tiktools-desktop', '--locked', $target, '--', '--exact', '--ignored', '--test-threads=1', '--nocapture')))
    $lines | Write-Output
    if (-not ($lines -cmatch 'NATIVE_INLINE_BROKER_OK WebView2')) { throw 'Native WebView2 broker smoke did not pass' }
    if ($useStore) { Run-Native $forge @('store', 'status') }
    exit 0
}
if ($Mode -eq 'Workspace' -or $Mode -eq 'WorkspaceLlvm') {
    $reportDir = Join-Path $env:RUNNER_TEMP 'forge-workspace-report'
    $null = New-Item $reportDir -ItemType Directory -Force
    $junit = Join-Path $reportDir 'workspace.xml'
    $options = $strict
    if ($Mode -eq 'WorkspaceLlvm') {
        Remove-Item Env:FORGE_NO_LLVM_FALLBACK
        $options = @('--llvm', '--no-store')
        $env:CARGO_TARGET_DIR = 'C:\fw-llvm'
        $env:CARGO_BUILD_BUILD_DIR = 'C:\fw-llvm-build'
    }
    Run-Native $forge (@('test', '--fast') + $options + @('--workspace', '--locked', '--test-threads', '2', '--no-fail-fast', '--junit', $junit))
    [xml]$report = Get-Content $junit -Raw
    $cases = @($report.SelectNodes('//testcase[not(skipped)]'))
    if (-not $cases.Count -or $report.SelectSingleNode('//testcase/failure|//testcase/error|//testcase/flakyFailure')) { throw 'Windows workspace did not produce a passing test report' }
    Run-Native $forge (@('test') + $options + @('--workspace', '--locked', '--doc', '--', '--test-threads=1'))
    "Windows x64 $Mode executed $($cases.Count) workspace cases and doctests. Compare workspace JUnit artifacts for exact case outcomes." | Add-Content $env:GITHUB_STEP_SUMMARY
    exit 0
}
$common = @('-p', 'tiktools-desktop', '--bin', 'tiktools-desktop', '--locked')
$env:CARGO_TARGET_DIR = 'C:\fw-cargo'
$env:CARGO_BUILD_BUILD_DIR = 'C:\fw-cargo-build'
$baseline = @(Run-Native cargo (@('test') + $common + @('--', '--test-threads=2')))
$baseline | Write-Output
$env:CARGO_TARGET_DIR = 'C:\fw-forge'
$env:CARGO_BUILD_BUILD_DIR = 'C:\fw-forge-build'
$junit = Join-Path $root 'forge.xml'
Run-Native $forge (@('test', '--fast') + $strict + $common + @('--test-threads', '2', '--no-fail-fast', '--junit', $junit))

[xml]$report = Get-Content $junit -Raw
$stock = @($baseline | ForEach-Object {
    if ($_ -cmatch '^test (\S+) \.\.\. (ok|ignored)(?:,.*)?$') { "$($Matches[1]):$($Matches[2])" }
})
$native = @($report.SelectNodes('//testcase') | ForEach-Object {
    if ($_.SelectSingleNode('failure|error|flakyFailure')) { throw "Forge testcase failed: $($_.name)" }
    $status = if ($_.SelectSingleNode('skipped')) { 'ignored' } else { 'ok' }
    "$($_.name):$status"
})
if (-not ($stock -cmatch ':ok$') -or -not ($native -cmatch ':ok$')) { throw 'No passing tests' }
if (($stock | Sort-Object -CaseSensitive -Unique).Count -ne $stock.Count -or
    ($native | Sort-Object -CaseSensitive -Unique).Count -ne $native.Count) { throw 'Duplicate testcase identities' }
$diff = @(Compare-Object $stock $native -CaseSensitive)
if ($diff.Count) { $diff | Format-Table | Out-String | Write-Output; throw 'Cargo/Forge test inventory mismatch' }
"Windows x64 MSVC desktop binary parity: $($native.Count) exact test names and outcomes. No packaged WebView claim." | Add-Content $env:GITHUB_STEP_SUMMARY
