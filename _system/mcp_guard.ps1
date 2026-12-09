# mcp_guard.ps1
# Click & focus guard for the "MCP Status" After Effects panel.
# While a Claude agent works in After Effects (busy files from mcp_status_hook.js):
#
#  1. Focus guard: every MCP call (AfterFX.exe -r) brings After Effects to the front.
#     The guard catches that at once (system foreground event) and gives the focus back
#     to the window you were using, so your typing keeps going there and AE works behind.
#  2. Click guard: the After Effects window is dimmed by a dark film that swallows clicks
#     and keys, with the pixel mascot dancing in the middle. The film is owned by the
#     AE window, so other apps stay above it.
#
#  - Double-click the dimmed area (or the mascot) to unlock until the current agent turn ends.
#  - Runs while STATUS_DIR\guard.on exists and After Effects is running.
#    The panel toggle creates/removes guard.on.
#  - Single instance (named mutex).

$ErrorActionPreference = 'SilentlyContinue'
$StatusDir = Join-Path $PSScriptRoot 'mcp_status'   # files live next to this script
$GuardFlag = Join-Path $StatusDir 'guard.on'
$StaleMin  = 15

$created = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\AeMcpClickGuard', [ref]$created)
if (-not $created) { exit 0 }

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public static class GuardWin32 {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr h, int i, IntPtr v);

    // SetForegroundWindow from a background process: borrow the input queue of the
    // current foreground thread for the call.
    public static void Force(IntPtr target) {
        if (target == IntPtr.Zero || !IsWindow(target)) return;
        uint pid;
        uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
        uint me = GetCurrentThreadId();
        bool attached = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
        SetForegroundWindow(target);
        if (attached) AttachThreadInput(me, fgThread, false);
    }
}

public static class FocusKeeper {
    delegate void WinEventProc(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time);
    [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, WinEventProc proc, uint pid, uint tid, uint flags);

    static WinEventProc proc = OnForeground;   // keep the delegate alive
    static IntPtr hook = IntPtr.Zero;

    public static volatile bool Active;        // agent busy, guard on, not unlocked
    public static IntPtr AeMain = IntPtr.Zero;
    public static uint AePid;
    public static IntPtr Film = IntPtr.Zero;
    public static IntPtr LastOther = IntPtr.Zero;   // last foreground window that is not AE
    public static int Bounces;

    public static void Start() {
        if (hook == IntPtr.Zero) hook = SetWinEventHook(3, 3, IntPtr.Zero, proc, 0, 0, 0);   // EVENT_SYSTEM_FOREGROUND, out of context
    }

    static void OnForeground(IntPtr h, uint ev, IntPtr hwnd, int o, int c, uint t, uint time) {
        if (hwnd == IntPtr.Zero) return;
        if (hwnd == AeMain) {
            if (Active) { Bounces++; Restore(); }
            return;
        }
        uint pid;
        GuardWin32.GetWindowThreadProcessId(hwnd, out pid);
        if (pid == AePid && hwnd != Film) return;   // AE dialogs: leave them alone
        LastOther = hwnd;
    }

    public static void Restore() {
        IntPtr t = LastOther;
        if (t != IntPtr.Zero && GuardWin32.IsWindow(t) && GuardWin32.IsWindowVisible(t)) GuardWin32.Force(t);
        else if (Film != IntPtr.Zero) GuardWin32.Force(Film);
    }
}

public class GuardForm : Form {
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams {
        get { CreateParams cp = base.CreateParams; cp.ExStyle |= 0x80; return cp; }   // WS_EX_TOOLWINDOW: no Alt+Tab entry
    }
}
'@

# --- film ---------------------------------------------------------------------
$form = New-Object GuardForm
$form.FormBorderStyle = 'None'
$form.ShowInTaskbar = $false
$form.StartPosition = 'Manual'
$form.BackColor = [System.Drawing.Color]::Black
$form.Opacity = 0.35                    # light dim
$form.KeyPreview = $true
$form.Cursor = [System.Windows.Forms.Cursors]::No
[void]$form.Handle                      # create the window now
[FocusKeeper]::Film = $form.Handle
[FocusKeeper]::Start()

# --- dancing mascot: its own small window above the film, so it is not dimmed ------
$ArtDir = Join-Path $PSScriptRoot 'mcp_status_art'
$frames = New-Object System.Collections.ArrayList
foreach ($i in 0..7) { $p = Join-Path $ArtDir "dance_$i.png"; if (Test-Path $p) { [void]$frames.Add([System.Drawing.Image]::FromFile($p)) } }

$key = [System.Drawing.Color]::FromArgb(255, 0, 255)   # transparency key
$mascot = New-Object GuardForm
$mascot.FormBorderStyle = 'None'
$mascot.ShowInTaskbar = $false
$mascot.StartPosition = 'Manual'
$mascot.BackColor = $key
$mascot.TransparencyKey = $key
$mascot.Size = New-Object System.Drawing.Size(320, 170)
$mascot.KeyPreview = $true
$mascot.Cursor = [System.Windows.Forms.Cursors]::No
$mascot.GetType().GetProperty('DoubleBuffered', [Reflection.BindingFlags]'NonPublic,Instance').SetValue($mascot, $true)
[void]$mascot.Handle

$fontBig   = New-Object System.Drawing.Font('Segoe UI', 13, [System.Drawing.FontStyle]::Bold)
$fontSmall = New-Object System.Drawing.Font('Segoe UI', 10)
$center    = New-Object System.Drawing.StringFormat
$center.Alignment = 'Center'
$shadow    = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(20, 20, 20))
$grey      = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(200, 200, 200))
$script:frame = 0

$mascot.Add_Paint({
    param($s, $e)
    $g = $e.Graphics
    $g.InterpolationMode = 'NearestNeighbor'
    $g.PixelOffsetMode = 'Half'
    $g.TextRenderingHint = 'SingleBitPerPixelGridFit'   # no anti-aliasing: no pink fringe on the key colour
    $w = $s.ClientSize.Width
    if ($frames.Count) {
        $img = $frames[$script:frame % $frames.Count]
        $iw = $img.Width * 2; $ih = $img.Height * 2
        $g.DrawImage($img, [int](($w - $iw) / 2), 0, $iw, $ih)
    }
    foreach ($t in @(@('Agent is working in After Effects', $fontBig, 112, [System.Drawing.Brushes]::White),
                     @('double-click to unlock', $fontSmall, 138, $grey))) {
        $g.DrawString($t[0], $t[1], $shadow, (New-Object System.Drawing.RectangleF(1, ($t[2] + 1), $w, 24)), $center)
        $g.DrawString($t[0], $t[1], $t[3], (New-Object System.Drawing.RectangleF(0, $t[2], $w, 24)), $center)
    }
})

$anim = New-Object System.Windows.Forms.Timer
$anim.Interval = 110
$anim.Add_Tick({ $script:frame++; $mascot.Invalidate() })

$script:unlockedSince = $null   # 'since' of the busy period the user unlocked
$script:currentSince  = $null
$script:ownerSet      = [IntPtr]::Zero
$script:wasBusy       = $false

function Hide-Guard {
    $anim.Stop()
    if ($mascot.Visible) { $mascot.Hide() }
    if ($form.Visible) { $form.Hide() }
}

function Show-Guard($bounds, $aeHwnd) {
    if ($form.Bounds -ne $bounds) { $form.Bounds = $bounds }
    $loc = New-Object System.Drawing.Point(($bounds.X + [int](($bounds.Width - $mascot.Width) / 2)), ($bounds.Y + [int](($bounds.Height - $mascot.Height) / 2)))
    if ($mascot.Location -ne $loc) { $mascot.Location = $loc }
    if (-not $form.Visible) { $form.Show() }
    if (-not $mascot.Visible) { $mascot.Show() }
    if ($script:ownerSet -ne $aeHwnd) {
        [void][GuardWin32]::SetWindowLongPtr($form.Handle, -8, $aeHwnd)          # GWL_HWNDPARENT: film stays above AE only
        [void][GuardWin32]::SetWindowLongPtr($mascot.Handle, -8, $form.Handle)   # mascot stays above the film
        $script:ownerSet = $aeHwnd
    }
    if (-not $anim.Enabled) { $anim.Start() }
}

$unlock = { $script:unlockedSince = $script:currentSince; [FocusKeeper]::Active = $false; Hide-Guard }
$swallowKeys = { param($s, $e) $e.Handled = $true; $e.SuppressKeyPress = $true }
foreach ($w in $form, $mascot) { $w.Add_DoubleClick($unlock); $w.Add_KeyDown($swallowKeys) }

# --- state ----------------------------------------------------------------------
function Get-BusySince {
    $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $best = $null
    foreach ($f in Get-ChildItem $StatusDir -Filter *.txt -File) {
        $kv = @{}
        foreach ($line in [IO.File]::ReadAllLines($f.FullName)) {
            $i = $line.IndexOf('='); if ($i -gt 0) { $kv[$line.Substring(0, $i)] = $line.Substring($i + 1) }
        }
        if ($kv.state -ne 'busy') { continue }
        $last = [int64]($kv.last)
        if ($kv.phase -ne 'running' -and ($now - $last) -gt $StaleMin * 60000) { continue }   # stale flag
        if (-not $best -or [int64]$kv.since -lt [int64]$best) { $best = $kv.since }
    }
    return $best
}

function Get-AeProcess {
    foreach ($p in Get-Process AfterFX) { if ($p.MainWindowHandle -ne [IntPtr]::Zero) { return $p } }
    return $null
}

function Set-Idle {
    [FocusKeeper]::Active = $false
    Hide-Guard
    $script:wasBusy = $false
}

# --- loop -----------------------------------------------------------------------
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 300
$timer.Add_Tick({
    $aeProc = Get-AeProcess
    if (-not (Test-Path $GuardFlag) -or -not (Get-Process AfterFX)) {
        [FocusKeeper]::Active = $false
        $timer.Stop(); $anim.Stop(); $mascot.Close(); $form.Close(); $ctx.ExitThread(); return
    }
    if (-not $aeProc) { Set-Idle; return }
    $ae = $aeProc.MainWindowHandle
    [FocusKeeper]::AeMain = $ae
    [FocusKeeper]::AePid = [uint32]$aeProc.Id
    if ([FocusKeeper]::LastOther -eq [IntPtr]::Zero) {
        # no foreground change seen yet: remember the window in front now (unless it is AE)
        $fg = [GuardWin32]::GetForegroundWindow(); $fgPid = [uint32]0
        [void][GuardWin32]::GetWindowThreadProcessId($fg, [ref]$fgPid)
        if ($fg -ne [IntPtr]::Zero -and $fgPid -ne [uint32]$aeProc.Id) { [FocusKeeper]::LastOther = $fg }
    }

    $since = Get-BusySince
    $script:currentSince = $since
    if (-not $since -or $since -eq $script:unlockedSince) {
        if (-not $since) { $script:unlockedSince = $null }
        Set-Idle
        return
    }

    # busy from here on
    [FocusKeeper]::Active = $true

    if ([GuardWin32]::IsIconic($ae) -or -not [GuardWin32]::IsWindowVisible($ae)) {
        Hide-Guard
        return
    }

    $r = New-Object GuardWin32+RECT
    [void][GuardWin32]::GetWindowRect($ae, [ref]$r)
    $b = New-Object System.Drawing.Rectangle($r.Left, $r.Top, ($r.Right - $r.Left), ($r.Bottom - $r.Top))
    Show-Guard $b $ae

    # busy just started while you were in AE: move the keyboard onto the film
    if (-not $script:wasBusy -and [GuardWin32]::GetForegroundWindow() -eq $ae) {
        [GuardWin32]::Force($form.Handle)
    }
    # safety net if a foreground event was missed
    elseif ([GuardWin32]::GetForegroundWindow() -eq $ae) {
        [FocusKeeper]::Restore()
    }
    $script:wasBusy = $true
})
$timer.Start()

$ctx = New-Object System.Windows.Forms.ApplicationContext
[System.Windows.Forms.Application]::Run($ctx)
$mutex.ReleaseMutex()
