# Install mold 3.1.0 Windows x86-64 PE/COFF tools (mold-link.exe, mold-lib.exe).
# Verifies the GitHub Release archive digest before extracting onto PATH.
param(
    [string]$Destination = $(if ($env:RUNNER_TEMP) { Join-Path $env:RUNNER_TEMP 'mold-3.1.0' } elseif ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'TikTools\mold-3.1.0' } else { Join-Path $env:TEMP 'mold-3.1.0' })
)

$ErrorActionPreference = 'Stop'
$Version = '3.1.0'
$Archive = "mold-$Version-x86_64-windows.zip"
$Url = "https://github.com/rui314/mold/releases/download/v$Version/$Archive"
$ExpectedSha256 = '7809959a179e9d8f466e840656c92db50d6b7ad31fc02db66bb747d058c8ca82'

$bin = Join-Path $Destination 'bin'
$link = Join-Path $bin 'mold-link.exe'
$lib = Join-Path $bin 'mold-lib.exe'
if ((Test-Path $link) -and (Test-Path $lib)) {
    Write-Host "Reusing mold $Version at $bin"
} else {
    $root = Split-Path $Destination -Parent
    if (-not (Test-Path $root)) {
        $null = New-Item $root -ItemType Directory -Force
    }
    if (Test-Path $Destination) {
        Remove-Item $Destination -Recurse -Force
    }
    $null = New-Item $Destination -ItemType Directory -Force
    $zip = Join-Path $Destination $Archive
    & curl.exe -q -fsSL --proto '=https' --proto-redir '=https' --retry 2 --max-time 120 $Url -o $zip
    if ($LASTEXITCODE -ne 0) { throw "Failed to download $Url" }
    $actual = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $ExpectedSha256) {
        throw "mold archive SHA256 mismatch: expected $ExpectedSha256, got $actual"
    }
    Expand-Archive -LiteralPath $zip -DestinationPath $Destination -Force
    Remove-Item $zip -Force
    if (-not (Test-Path $link) -or -not (Test-Path $lib)) {
        throw "mold archive did not contain bin/mold-link.exe and bin/mold-lib.exe"
    }
    Write-Host "Installed mold $Version to $bin"
}

$env:Path = "$bin;$env:Path"
$env:CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER = 'mold-link'
if ($env:GITHUB_PATH) {
    $bin | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8
}
if ($env:GITHUB_ENV) {
    "CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER=mold-link" | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8
}
Write-Host "Configured CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER=mold-link"
& mold-link.exe /? 2>&1 | Select-Object -First 3 | ForEach-Object { Write-Host $_ }
