# MCP Status - uninstaller
# Removes the status hooks from %USERPROFILE%\.claude\settings.json (backup first),
# the panel loader from every After Effects version and stops the guard.
# -RemoveFiles also deletes the installed files folder.
#
# Usage: double-click uninstall.cmd, or
#   powershell -ExecutionPolicy Bypass -File uninstall.ps1 [-InstallDir <folder>] [-RemoveFiles]

param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'MCP_Status'),
    [switch]$RemoveFiles
)

$ErrorActionPreference = 'Stop'
$Utf8 = New-Object System.Text.UTF8Encoding($false)
function Say($msg, $color) { if ($color) { Write-Host $msg -ForegroundColor $color } else { Write-Host $msg } }

# guard: removing the flag makes a running guard quit
$flag = Join-Path $InstallDir 'mcp_status\guard.on'
if (Test-Path $flag) { Remove-Item $flag; Say "guard stopped" }

# hooks
$settingsPath = Join-Path $env:USERPROFILE '.claude\settings.json'
if (Test-Path $settingsPath) {
    $s = $null
    try { $s = Get-Content $settingsPath -Raw | ConvertFrom-Json } catch { Say "settings.json is not valid JSON - hooks left as they are." Red }
    if ($s -and $s.PSObject.Properties['hooks']) {
        Copy-Item $settingsPath "$settingsPath.mcp_status_backup_$(Get-Date -Format yyyyMMdd_HHmmss)"
        foreach ($p in @($s.hooks.PSObject.Properties)) {
            $keep = @()
            foreach ($entry in @($p.Value)) {
                $ours = $false
                foreach ($h in @($entry.hooks)) { if ($h.command -match 'mcp_status_hook\.js') { $ours = $true } }
                if (-not $ours) { $keep += $entry }
            }
            if ($keep.Count) { $s.hooks.($p.Name) = $keep } else { $s.hooks.PSObject.Properties.Remove($p.Name) }
        }
        if (-not @($s.hooks.PSObject.Properties).Count) { $s.PSObject.Properties.Remove('hooks') }
        [IO.File]::WriteAllText($settingsPath, (ConvertTo-Json -InputObject $s -Depth 32), $Utf8)
        Say "hooks removed from $settingsPath"
    }
}

# loaders (only our own file, recognised by its header)
$aeRoot = Join-Path $env:APPDATA 'Adobe\After Effects'
foreach ($v in Get-ChildItem $aeRoot -Directory -ErrorAction SilentlyContinue) {
    $l = Join-Path $v.FullName 'Scripts\ScriptUI Panels\MCP Status.jsx'
    if ((Test-Path $l) -and ((Get-Content $l -Raw) -match 'MCP Status - loader')) { Remove-Item $l; Say "removed $l" }
}

# files (only a folder that really is an MCP Status install)
if ($RemoveFiles -and (Test-Path (Join-Path $InstallDir 'mcp_status_hook.js'))) {
    Start-Sleep -Seconds 1
    Remove-Item $InstallDir -Recurse -Force
    Say "removed $InstallDir"
}

Say "Done. Restart After Effects and the Claude app." Green
