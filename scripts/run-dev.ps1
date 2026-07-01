$ErrorActionPreference = "Stop"

$workspace = Split-Path -Parent $PSScriptRoot
$tempDir = Join-Path $workspace ".tmp"
$nodeBin = "C:\Users\Ninh\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin"
$pnpm = "C:\Users\Ninh\.cache\codex-runtimes\codex-primary-runtime\dependencies\bin\pnpm.cmd"

New-Item -ItemType Directory -Force -Path $tempDir | Out-Null

$env:TEMP = $tempDir
$env:TMP = $tempDir
$env:PATH = "$nodeBin;$env:PATH"

Set-Location -LiteralPath $workspace
& $pnpm dev
