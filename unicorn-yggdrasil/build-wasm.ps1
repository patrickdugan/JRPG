$ErrorActionPreference = "Stop"
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
Push-Location $PSScriptRoot
try {
  cargo build --release --target wasm32-unknown-unknown
  Copy-Item -Force "target\wasm32-unknown-unknown\release\unicorn_yggdrasil.wasm" "site\unicorn_yggdrasil.wasm"
  $size = (Get-Item "site\unicorn_yggdrasil.wasm").Length
  Write-Host ("Built site\unicorn_yggdrasil.wasm ({0:N0} bytes)" -f $size)
} finally {
  Pop-Location
}
