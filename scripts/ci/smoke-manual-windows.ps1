# Only run on a disposable GitHub runner. NSIS registers a per-user uninstall entry.
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or !$IsWindows) { throw 'Requires a hosted Windows runner' }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ($env:GITHUB_REF_NAME -ne "v$version") { throw 'Unexpected release tag' }
$work = Join-Path $env:RUNNER_TEMP 'installer-smoke'
New-Item $work -ItemType Directory | Out-Null
$previous = Join-Path $work 'previous.exe'
$base = 'https://github.com/RemakeLive/TikTools-app/releases/download/v4.8.0-alpha.4'
Invoke-WebRequest "$base/TikTools-4.8.0-alpha.4-windows-x86_64-installer.exe" -OutFile $previous
if ((Get-FileHash $previous).Hash -ne '064cf5aab049cf9ce4e72588e62a3e8b0ad844bd893a9ddc1b55c63b59279086') {
    throw 'Unexpected alpha.4 installer digest'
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

$candidate = (Resolve-Path "release\TikTools-$version-windows-x86_64-installer.exe").Path
$upgrade = Join-Path $work 'upgrade'
Install-Desktop $previous $upgrade '4.8.0-alpha.4'
Install-Desktop $candidate $upgrade $version
Install-Desktop $candidate (Join-Path $work 'fresh') $version
