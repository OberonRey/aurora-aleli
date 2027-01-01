# Crea el instalador de Windows con el programa ya compilado, los modelos de IA y las licencias.
# Necesita Inno Setup 7 en herramientas\inno (https://jrsoftware.org/isinfo.php).
param([string]$Origen, [string]$Salida = (Join-Path $PSScriptRoot 'herramientas\.cache\instalador'))
$ErrorActionPreference = 'Stop'
$version = (Get-Content (Join-Path $PSScriptRoot 'src-tauri\tauri.conf.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
if (-not $Origen) { throw 'Indica -Origen: la carpeta con Aurora Aleli.exe, modelos y Licencias.' }
$Origen = (Resolve-Path $Origen).Path
foreach ($n in 'Aurora Aleli.exe', 'modelos\onnxruntime.dll', 'Licencias') { if (-not (Test-Path (Join-Path $Origen $n))) { throw "Falta $n en $Origen." } }
New-Item -ItemType Directory -Force $Salida | Out-Null
& (Join-Path $PSScriptRoot 'herramientas\inno\ISCC.exe') /Q "/DVersion=$version" "/DOrigen=$Origen" "/DSalida=$Salida" (Join-Path $PSScriptRoot 'instalador\aurora.iss')
if ($LASTEXITCODE) { throw 'No se pudo crear el instalador.' }
Get-Item (Join-Path $Salida "Aurora-Aleli-$version-instalador.exe") | ForEach-Object { '{0} ({1:N0} MB)' -f $_.Name, ($_.Length / 1MB) }
