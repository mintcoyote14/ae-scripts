# policy_watch.ps1
# Watches the organisation-managed Claude policy files and reports changes:
#   %USERPROFILE%\.claude\remote-settings.json   (managed settings: hooks, permissions, auto mode)
#   %USERPROFILE%\.claude\policy-limits.json     (feature restrictions)
# On a change: Windows notification, a readable diff appended to CHANGES.log and a
# dated copy in snapshots\. Also says when the MCP Status hook becomes allowed.
# Run by Windows Task Scheduler (task "Claude policy watch"); -Test fakes a notification.

param([switch]$Test)

$ErrorActionPreference = 'Stop'
$Here      = $PSScriptRoot
$Snaps     = Join-Path $Here 'snapshots'
$Log       = Join-Path $Here 'CHANGES.log'
$ClaudeDir = Join-Path $env:USERPROFILE '.claude'
$Watched   = @('remote-settings.json', 'policy-limits.json')
$HookDir   = Join-Path (Split-Path $Here -Parent) 'mcp_status'   # MCP Status state folder

New-Item -ItemType Directory -Force $Snaps | Out-Null

function Write-Log($text) {
    $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm'
    Add-Content -Path $Log -Value ("[$stamp] " + $text) -Encoding UTF8
}

# Windows toast that stays on screen until dismissed and then sits in Action Center.
# "Open log" opens CHANGES.log. Shown under the PowerShell app id (no registration needed).
$ToastAppId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
function Show-Note($title, $lines) {
    [void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    [void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
    $esc = { param($s) [Security.SecurityElement]::Escape([string]$s) }
    $logUri = & $esc ([Uri]$Log).AbsoluteUri
    $body = (@($lines) | Select-Object -First 2 | ForEach-Object { "<text>$(& $esc $_)</text>" }) -join ''
    $xml = @"
<toast scenario="reminder" activationType="protocol" launch="$logUri">
  <visual><binding template="ToastGeneric"><text>$(& $esc $title)</text>$body</binding></visual>
  <actions>
    <action content="Open log" activationType="protocol" arguments="$logUri"/>
    <action content="Dismiss" activationType="system" arguments="dismiss"/>
  </actions>
</toast>
"@
    $doc = New-Object Windows.Data.Xml.Dom.XmlDocument
    $doc.LoadXml($xml)
    $toast = New-Object Windows.UI.Notifications.ToastNotification $doc
    $toast.Tag = 'policy'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($ToastAppId).Show($toast)
}

# flatten JSON into "path = value" lines so changes read like a list
function Get-Flat($node, $path, $out) {
    if ($null -eq $node) { $out[$path] = 'null'; return }
    if ($node -is [System.Management.Automation.PSCustomObject]) {
        $props = @($node.PSObject.Properties)
        if (-not $props.Count) { $out[$path] = '{}' }
        foreach ($p in $props) { Get-Flat $p.Value ($(if ($path) { "$path.$($p.Name)" } else { $p.Name })) $out }
    } elseif ($node -is [System.Array]) {
        if (-not $node.Count) { $out[$path] = '[]' }
        for ($i = 0; $i -lt $node.Count; $i++) { Get-Flat $node[$i] "$path[$i]" $out }
    } else {
        $out[$path] = ($node | ConvertTo-Json -Compress)
    }
}

function Read-Flat($file) {
    $h = @{}
    if (Test-Path $file) {
        $raw = Get-Content $file -Raw
        if ($raw.Trim()) { Get-Flat ($raw | ConvertFrom-Json) '' $h }
    }
    return $h
}

function Get-HookState {
    $rs = Join-Path $ClaudeDir 'remote-settings.json'
    $raw = if (Test-Path $rs) { Get-Content $rs -Raw } else { '{}' }
    $cfg = $raw | ConvertFrom-Json
    if ($raw -match 'mcp_status_hook') { return 'allowed (managed hook added)' }
    if ($cfg.PSObject.Properties['allowManagedHooksOnly'] -and $cfg.allowManagedHooksOnly) { return 'blocked (allowManagedHooksOnly)' }
    return 'allowed (personal hooks run)'
}

if ($Test) {
    Show-Note 'Claude policy watch (test)' @('Test notification - the watcher works.', "MCP Status hook: $(Get-HookState)")
    exit 0
}

$notes = @()
foreach ($name in $Watched) {
    $cur  = Join-Path $ClaudeDir $name
    $last = Join-Path $Snaps "$name.last"
    if (-not (Test-Path $cur)) { continue }

    $curHash = (Get-FileHash $cur).Hash
    if (-not (Test-Path $last)) {
        Copy-Item $cur $last
        Copy-Item $cur (Join-Path $Snaps ("{0}_{1}" -f (Get-Date -Format 'yyyyMMdd_HHmm'), $name))
        Write-Log "baseline $name saved"
        continue
    }
    if ($curHash -eq (Get-FileHash $last).Hash) { continue }

    $old = Read-Flat $last
    $new = Read-Flat $cur
    $lines = @()
    foreach ($k in ($new.Keys | Sort-Object)) {
        if (-not $old.ContainsKey($k))      { $lines += "  + $k = $($new[$k])" }
        elseif ($old[$k] -ne $new[$k])      { $lines += "  ~ $k : $($old[$k]) -> $($new[$k])" }
    }
    foreach ($k in ($old.Keys | Sort-Object)) {
        if (-not $new.ContainsKey($k))      { $lines += "  - $k (was $($old[$k]))" }
    }
    if ($lines.Count) {
        Write-Log ("$name changed:`r`n" + ($lines -join "`r`n"))
        $notes += "$name - $($lines.Count) change(s)"
    }
    Copy-Item $cur (Join-Path $Snaps ("{0}_{1}" -f (Get-Date -Format 'yyyyMMdd_HHmm'), $name))
    Copy-Item $cur $last -Force
}

# MCP Status hook: report when its state flips
$stateFile = Join-Path $Snaps 'hook_state.last'
$hook = Get-HookState
$prevHook = if (Test-Path $stateFile) { (Get-Content $stateFile -Raw).Trim() } else { '' }
if ($hook -ne $prevHook) {
    Set-Content $stateFile $hook
    if ($prevHook) {
        Write-Log "MCP Status hook: $prevHook -> $hook"
        $notes += "MCP Status hook: $hook"
    } else {
        Write-Log "MCP Status hook: $hook"
    }
}

if ($notes.Count) {
    Show-Note 'Claude policy changed' @(($notes -join '; '), 'Details: CHANGES.log')
}
