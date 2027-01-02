# Crea los instaladores de Windows con el programa ya compilado: el completo, con los modelos de IA, y el ligero,
# que los descarga cuando hacen falta. Con -Solo completo o -Solo ligero crea uno de los dos.
# Necesita Inno Setup 7 en herramientas\inno (https://jrsoftware.org/isinfo.php).
param([string]$Origen, [string]$Salida = (Join-Path $PSScriptRoot 'herramientas\.cache\instalador'), [ValidateSet('', 'completo', 'ligero')][string]$Solo = '')
$ErrorActionPreference = 'Stop'
$version = (Get-Content (Join-Path $PSScriptRoot 'src-tauri\tauri.conf.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
if (-not $Origen) { throw 'Indica -Origen: la carpeta con Aurora Aleli.exe, modelos y Licencias.' }
$Origen = (Resolve-Path $Origen).Path
foreach ($n in @('Aurora Aleli.exe', 'Licencias') + $(if ($Solo -ne 'ligero') { 'modelos\onnxruntime.dll' })) { if (-not (Test-Path (Join-Path $Origen $n))) { throw "Falta $n en $Origen." } }
New-Item -ItemType Directory -Force $Salida | Out-Null
$inno = Join-Path $PSScriptRoot 'herramientas\inno\ISCC.exe'; $guion = Join-Path $PSScriptRoot 'instalador\aurora.iss'
foreach ($t in @('completo', 'ligero') | Where-Object { -not $Solo -or $_ -eq $Solo }) {
    [string[]]$extra = if ($t -eq 'ligero') { @('/DLigera') } else { @() }
    & $inno /Q "/DVersion=$version" "/DOrigen=$Origen" "/DSalida=$Salida" @extra $guion
    if ($LASTEXITCODE) { throw "No se pudo crear el instalador $t." }
    Get-Item (Join-Path $Salida "Aurora-Aleli-$version-instalador$(if ($t -eq 'ligero') { '-ligero' }).exe") | ForEach-Object { '{0} ({1:N0} MB)' -f $_.Name, ($_.Length / 1MB) }
}
