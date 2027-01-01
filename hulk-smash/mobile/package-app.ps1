$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$siteDir = Join-Path $root "site"
$distDir = Join-Path $root "dist"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null

$zipPath = Join-Path $distDir "hulk-smash-mobile-app.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

$required = @(
  "index.html", "styles.css", "manifest.webmanifest", "sw.js", "hulk_smash_wasm.wasm",
  "icons\icon-192.png", "icons\icon-512.png", "icons\apple-touch-icon.png",
  "js\main.js", "js\perf.js", "js\wasm-bridge.js", "js\hulk.js", "js\ironman.js", "js\physics.js", "js\city.js", "js\military.js", "js\audio.js", "js\hud.js", "js\input.js"
)
foreach ($rel in $required) {
  $p = Join-Path $siteDir $rel
  if (-not (Test-Path $p)) { throw "Missing required asset: $p" }
}

Compress-Archive -Path "$siteDir\*" -DestinationPath $zipPath -CompressionLevel Optimal
$sizeKb = [Math]::Round((Get-Item $zipPath).Length / 1024, 1)
Write-Host "Packaged HULK mobile PWA bundle -> $zipPath ($sizeKb KB)"
