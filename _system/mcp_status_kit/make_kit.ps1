# make_kit.ps1
# Builds MCP_Status.zip for colleagues from the live panel files in _system.
#   MCP_Status\install.cmd / install.ps1 / uninstall.cmd / uninstall.ps1
#   MCP_Status\files\  panel, loader, hook, guard, mascot frames
# Usage: powershell -File make_kit.ps1 [-Out <zip path>]

param([string]$Out = (Join-Path $PSScriptRoot 'MCP_Status.zip'))

$ErrorActionPreference = 'Stop'
$sys = Split-Path $PSScriptRoot -Parent
$stage = Join-Path $PSScriptRoot ("_stage_" + [guid]::NewGuid().ToString('N'))
$kit = Join-Path $stage 'MCP_Status'
$files = Join-Path $kit 'files'
New-Item -ItemType Directory -Force $files | Out-Null

foreach ($f in 'install.ps1', 'uninstall.ps1') { Copy-Item (Join-Path $PSScriptRoot $f) $kit }
Set-Content (Join-Path $kit 'install.cmd')   "@echo off`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"%~dp0install.ps1`" %*`r`npause" -Encoding ASCII
Set-Content (Join-Path $kit 'uninstall.cmd') "@echo off`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"%~dp0uninstall.ps1`" %*`r`npause" -Encoding ASCII

foreach ($f in 'mcp_status.jsx', 'mcp_status_hook.js', 'mcp_guard.ps1', 'mcp_guard_start.vbs') { Copy-Item (Join-Path $sys $f) $files }
Copy-Item (Join-Path $sys 'loaders\MCP Status.jsx') $files
New-Item -ItemType Directory -Force (Join-Path $files 'mcp_status_art') | Out-Null
Copy-Item (Join-Path $sys 'mcp_status_art\*.png') (Join-Path $files 'mcp_status_art')

if (Test-Path $Out) { Remove-Item $Out }
Compress-Archive -Path $kit -DestinationPath $Out
Remove-Item $stage -Recurse -Force
"kit: $Out"
