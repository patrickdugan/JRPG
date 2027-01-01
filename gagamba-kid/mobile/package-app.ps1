# Package Gagamba Kid: Kalye Skyline for Mobile (PWA Bundle + Capacitor iOS/Android check)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$siteDir = Join-Path $root "site"
$distDir = Join-Path $root "dist"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null

$zipPath = Join-Path $distDir "gagamba-kid-mobile-app.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

# Verify required mobile assets exist
$required = @(
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "sw.js",
  "gagamba_kid_wasm.wasm",
  "icons\icon-192.png",
  "icons\icon-512.png",
  "icons\apple-touch-icon.png",
  "js\main.js",
  "js\perf.js",
  "js\wasm-bridge.js",
  "js\input.js",
  "js\physics.js",
  "js\boss.js",
  "js\skinwalker.js",
  "js\aliens.js"
)
foreach ($rel in $required) {
  $p = Join-Path $siteDir $rel
  if (-not (Test-Path $p)) {
    throw "Missing required packaged asset: $p"
  }
}

Compress-Archive -Path "$siteDir\*" -DestinationPath $zipPath -CompressionLevel Optimal
$sizeKb = [Math]::Round((Get-Item $zipPath).Length / 1024, 1)
Write-Host "Packaged mobile PWA/Capacitor web bundle -> $zipPath ($sizeKb KB)"
