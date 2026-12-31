# Compila el programa de Windows. Las descargas y archivos intermedios se quedan en esta carpeta.
$ErrorActionPreference = 'Stop'
$env:CARGO_HOME = Join-Path $PSScriptRoot 'herramientas\cargo'
Push-Location (Join-Path $PSScriptRoot 'src-tauri')
try {
  cargo build --release
  if ($LASTEXITCODE) { throw 'La compilación falló.' }
  Copy-Item 'target\release\aurora-aleli.exe' (Join-Path $PSScriptRoot 'Aurora Aleli.exe') -Force
} finally { Pop-Location }
