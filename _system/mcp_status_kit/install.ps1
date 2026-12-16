# MCP Status - installer
# Dockable After Effects panel that shows when a Claude Code agent is working in AE
# (through the After Effects MCP server), with an optional click/focus guard.
#
#   1. copies the panel files to -InstallDir
#   2. puts the panel loader into After Effects' ScriptUI Panels (newest AE by default)
#   3. adds the status hooks to %USERPROFILE%\.claude\settings.json (backup first)
#
# Usage: double-click install.cmd, or
#   powershell -ExecutionPolicy Bypass -File install.ps1 [-InstallDir <folder>] [-AeVersion 27.0 | -AllAeVersions] [-McpName aftereffects]
# Run it again to update. uninstall.cmd removes it.

param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'MCP_Status'),
    [string]$AeVersion,
    [switch]$AllAeVersions,
    [string]$McpName
)

$ErrorActionPreference = 'Stop'
$Src = Join-Path $PSScriptRoot 'files'
$LoaderName = 'MCP Status.jsx'
$Utf8Bom = New-Object System.Text.UTF8Encoding($true)
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Say($msg, $color) { if ($color) { Write-Host $msg -ForegroundColor $color } else { Write-Host $msg } }
function Fwd($p) { return ($p -replace '\\', '/') }

if (-not (Test-Path (Join-Path $Src 'mcp_status.jsx'))) { Say "files\ folder not found next to install.ps1 - unpack the whole zip first." Red; exit 1 }

# --- 1. files ---------------------------------------------------------------------
Say "`n[1/3] Files -> $InstallDir" Cyan
$guardFlag = Join-Path $InstallDir 'mcp_status\guard.on'
$guardWasOn = Test-Path $guardFlag
if ($guardWasOn) { Remove-Item $guardFlag; Start-Sleep -Seconds 1 }   # let a running guard quit before files change

New-Item -ItemType Directory -Force $InstallDir | Out-Null
New-Item -ItemType Directory -Force (Join-Path $InstallDir 'mcp_status') | Out-Null
foreach ($item in Get-ChildItem $Src) {
    if ($item.Name -eq $LoaderName) { continue }
    Copy-Item $item.FullName $InstallDir -Recurse -Force
    Say "  $($item.Name)"
}
if ($guardWasOn) { Set-Content $guardFlag 'on' }

# --- 2. After Effects loader ----------------------------------------------------------
Say "`n[2/3] After Effects panel" Cyan
$aeRoot = Join-Path $env:APPDATA 'Adobe\After Effects'
$vers = @(Get-ChildItem $aeRoot -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+\.\d+$' } | Sort-Object { [version]$_.Name } -Descending)
if ($AeVersion) { $vers = @($vers | Where-Object { $_.Name -eq $AeVersion }) }
elseif (-not $AllAeVersions) { $vers = @($vers | Select-Object -First 1) }

$loader = [IO.File]::ReadAllText((Join-Path $Src $LoaderName))
$loader = $loader.Replace('D:/_SCRIPTS_/_system/mcp_status.jsx', (Fwd (Join-Path $InstallDir 'mcp_status.jsx')))
if (-not $vers.Count) {
    Say "  No After Effects settings folder in $aeRoot. Start After Effects once, then run the installer again." Yellow
}
foreach ($v in $vers) {
    $target = Join-Path $v.FullName 'Scripts\ScriptUI Panels'
    New-Item -ItemType Directory -Force $target | Out-Null
    $dest = Join-Path $target $LoaderName
    if ((Test-Path $dest) -and ([IO.File]::ReadAllText($dest) -ne $loader)) { Copy-Item $dest "$dest.bak" -Force }
    [IO.File]::WriteAllText($dest, $loader, $Utf8Bom)
    Say "  AE $($v.Name): $dest"
}

# --- 3. Claude Code hooks -----------------------------------------------------------------
Say "`n[3/3] Claude Code hooks" Cyan

function Find-Node {
    $c = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    $cands = @(
        (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\node\node.exe'),
        (Join-Path $env:APPDATA 'nvm\current\node.exe')
    )
    # node next to the npx used by the After Effects MCP in Claude Desktop
    $desk = Join-Path $env:APPDATA 'Claude\claude_desktop_config.json'
    if (Test-Path $desk) {
        try {
            $cfg = Get-Content $desk -Raw | ConvertFrom-Json
            foreach ($p in $cfg.mcpServers.PSObject.Properties) {
                if ($p.Value.command) { $cands += (Join-Path (Split-Path $p.Value.command) 'node.exe') }
            }
        } catch {}
    }
    foreach ($n in $cands) { if ($n -and (Test-Path $n)) { return $n } }
    return $null
}

function Find-McpName {
    $files = @((Join-Path $env:APPDATA 'Claude\claude_desktop_config.json'), (Join-Path $env:USERPROFILE '.claude.json'))
    foreach ($f in $files) {
        if (-not (Test-Path $f)) { continue }
        try {
            $raw = Get-Content $f -Raw
            $cfg = $raw | ConvertFrom-Json
            if ($cfg.mcpServers) {
                foreach ($p in $cfg.mcpServers.PSObject.Properties) {
                    if (($p.Value | ConvertTo-Json -Depth 8 -Compress) -match 'mcp-aftereffects') { return $p.Name }
                }
            }
        } catch {}
    }
    return 'aftereffects'
}

$node = Find-Node
if (-not $McpName) { $McpName = Find-McpName }
$prefix = "mcp__$($McpName)__"
$hookJs = Join-Path $InstallDir 'mcp_status_hook.js'

if (-not $node) {
    Say "  Node.js not found - hooks NOT added. Install Node.js (nodejs.org) and run the installer again." Red
} else {
    $settingsPath = Join-Path $env:USERPROFILE '.claude\settings.json'
    New-Item -ItemType Directory -Force (Split-Path $settingsPath) | Out-Null
    $s = $null
    if (Test-Path $settingsPath) {
        $backup = "$settingsPath.mcp_status_backup_$(Get-Date -Format yyyyMMdd_HHmmss)"
        Copy-Item $settingsPath $backup
        Say "  backup: $backup"
        try { $s = Get-Content $settingsPath -Raw | ConvertFrom-Json } catch { Say "  settings.json is not valid JSON - hooks NOT added. Fix it and run again." Red; $s = 'bad' }
    }
    if ($s -ne 'bad') {
        if (-not $s) { $s = New-Object PSObject }
        if (-not $s.PSObject.Properties['hooks']) { $s | Add-Member -NotePropertyName hooks -NotePropertyValue (New-Object PSObject) }

        $cmd = '"' + (Fwd $node) + '" "' + (Fwd $hookJs) + '" ' + $prefix
        $hook = @{ type = 'command'; command = $cmd; timeout = 10 }
        $events = [ordered]@{
            PreToolUse       = "$($prefix).*|mcp__ccd_turn__update_plan|mcp__ccd_turn__wrap_up|TodoWrite"
            PostToolUse      = "$($prefix).*"
            PostToolUseFailure = "$($prefix).*"
            Stop            = $null
            SessionEnd       = $null
            UserPromptSubmit = $null
        }
        foreach ($ev in $events.Keys) {
            $list = New-Object System.Collections.ArrayList
            if ($s.hooks.PSObject.Properties[$ev]) {
                foreach ($entry in @($s.hooks.$ev)) {
                    $ours = $false
                    foreach ($h in @($entry.hooks)) { if ($h.command -match 'mcp_status_hook\.js') { $ours = $true } }
                    if (-not $ours) { [void]$list.Add($entry) }   # keep other hooks as they are
                }
            }
            $new = [ordered]@{}
            if ($events[$ev]) { $new.matcher = $events[$ev] }
            $new.hooks = @($hook)
            [void]$list.Add([pscustomobject]$new)
            if ($s.hooks.PSObject.Properties[$ev]) { $s.hooks.$ev = $list.ToArray() }
            else { $s.hooks | Add-Member -NotePropertyName $ev -NotePropertyValue $list.ToArray() }
        }
        [IO.File]::WriteAllText($settingsPath, (ConvertTo-Json -InputObject $s -Depth 32), $Utf8)
        Say "  hooks added to $settingsPath"
        Say "  node: $node"
        Say "  MCP tools: $($prefix)*"
    }
}

Say "`nDone." Green
Say "  - Restart After Effects, then Window > MCP Status.jsx and dock the panel."
Say "  - Restart the Claude app / Claude Code so new sessions pick up the hooks."
Say "  - Optional: tick 'Block my clicks while the agent works' in the panel.`n"
