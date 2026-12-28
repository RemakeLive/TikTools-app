# Only run on a disposable GitHub runner. NSIS registers a per-user uninstall entry.
param([switch]$BaselineOnly)

$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or !$IsWindows) { throw 'Requires a hosted Windows runner' }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if (!$BaselineOnly -and $env:GITHUB_REF_NAME -ne "v$version") { throw 'Unexpected release tag' }
$work = Join-Path $env:RUNNER_TEMP 'installer-smoke'
New-Item $work -ItemType Directory | Out-Null
$previous = Join-Path $work 'previous.exe'
$base = 'https://github.com/RemakeLive/remakelive-studio/releases/download/v4.8.0-alpha.6'
Invoke-WebRequest "$base/TikTools-4.8.0-alpha.6-windows-x86_64-installer.exe" -OutFile $previous
if ((Get-FileHash $previous -Algorithm SHA256).Hash -ne '65844e37a581e35cd87deacbeeca10ae99291351bdd93f21fd7ff51b0bc0c5c8') {
    throw 'Unexpected alpha.6 installer digest'
}

function Test-WebViewRuntime {
    $key = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
    foreach ($path in @("HKLM:\SOFTWARE\WOW6432Node\$key", "HKCU:\SOFTWARE\$key")) {
        $pv = Get-ItemPropertyValue $path 'pv' -ErrorAction SilentlyContinue
        if ($pv -and $pv -ne '0.0.0.0') { return $true }
    }
    return $false
}

if (!(Test-WebViewRuntime)) {
    $setup = Join-Path $work 'MicrosoftEdgeWebview2Setup.exe'
    Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $setup
    $signature = Get-AuthenticodeSignature $setup
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(^|, )CN=Microsoft Corporation(,|$)') {
        throw 'Unverified WebView2 bootstrapper'
    }
    $runtime = Start-Process $setup -ArgumentList '/silent /install' -Wait -PassThru
    if ($runtime.ExitCode -ne 0 -or !(Test-WebViewRuntime)) { throw 'WebView2 prerequisite failed' }
}

function Install-Desktop([string]$installer, [string]$path, [string]$expected) {
    $result = Start-Process $installer -ArgumentList "/S /NS /D=$path" -Wait -PassThru
    if ($result.ExitCode -ne 0) { throw "NSIS failed with exit code $($result.ExitCode)" }
    $entry = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\TikTools'
    if ($entry.InstallLocation.Trim('"') -ne $path) { throw 'Wrong NSIS install directory' }
    if ($expected -eq $version -and $entry.DisplayName -ne 'RemakeLive Studio') { throw 'Wrong product name' }
    $exe = Join-Path $path 'tiktools-desktop.exe'
    $reported = & $exe --version | Out-String
    if ($LASTEXITCODE -ne 0 -or $reported.Trim() -ne $expected) { throw "Incorrect version after installing $expected" }
    foreach ($name in @('tiktools-desktop.exe', 'tiktools-toolchain.exe', 'web\index.html')) {
        $file = Join-Path $path $name
        if (!(Test-Path $file -PathType Leaf)) { throw "Missing installed $name" }
        if ($expected -eq $version -and (Get-FileHash $file).Hash -ne (Get-FileHash "release\staging\TikTools\$name").Hash) {
            throw "Installed file differs from staging: $name"
        }
    }
    Write-Host "Validated $expected in $path"
}

# The release fixture is an unsigned local plugin. Only install the exact
# reviewed archive, and use a separate data directory per installation.
$plugin = Join-Path $work 'stage-alerts.plugin'
$pluginBase = 'https://github.com/RemakeLive/remakelive-studio-plugins/releases/download/stage-alerts-v0.7.2'
Invoke-WebRequest "$pluginBase/tiktools.stage-alerts-0.7.2.plugin" -OutFile $plugin
if ((Get-FileHash $plugin).Hash -ne 'f93656247ca0e832ae1ba7840a09161c10477eae4571569d6316ece90a9acef3') {
    throw 'Unexpected Stage Alerts digest'
}

function Test-StageAlerts([string]$install, [switch]$Existing) {
    $env:TIKTOOLS_HOME = "$install-profile"
    $env:TIKTOOLS_DATA_DIR = Join-Path $env:TIKTOOLS_HOME 'data'
    $env:TIKTOOLS_CLOUD_ORIGIN = ''
    if (!$Existing) {
        $exe = Join-Path $install 'tiktools-desktop.exe'
        $installProcess = Start-Process $exe -ArgumentList "--install-plugin ""$plugin"" --allow-unsigned" -PassThru
        if (!$installProcess.WaitForExit(60000) -or $installProcess.ExitCode -ne 0) { throw 'Stage Alerts install failed' }
    }
    $manifest = Join-Path $env:TIKTOOLS_HOME 'plugins\tiktools.stage-alerts\plugin.json'
    $installed = Get-Content $manifest -Raw | ConvertFrom-Json
    if ($installed.id -ne 'tiktools.stage-alerts' -or $installed.version -ne '0.7.2') { throw 'Wrong Stage Alerts installation' }
    Write-Host "Verified Stage Alerts 0.7.2 in $install profile"
}

$upgrade = Join-Path $work 'upgrade'
Install-Desktop $previous $upgrade '4.8.0-alpha.6'
Test-StageAlerts $upgrade
if ($BaselineOnly) { return }

$candidate = (Resolve-Path "release\RemakeLive-Studio-$version-windows-x86_64-installer.exe").Path
Install-Desktop $candidate $upgrade $version
Test-StageAlerts $upgrade -Existing
$fresh = Join-Path $work 'fresh'
Install-Desktop $candidate $fresh $version
Test-StageAlerts $fresh
