# make_frames.ps1
# Draws the pixel mascot frames for the MCP Status panel (PNG, nearest-neighbour).
#   dance_0..7  - agent working in AE
#   idle_0/1    - free (open / blink)
#   sleep_0/1   - agent quiet (stale)
# Rerun after changing the sprite: powershell -File make_frames.ps1

Add-Type -AssemblyName System.Drawing
$Out   = $PSScriptRoot
$W = 18; $H = 13; $Scale = 4

$C = @{
    body    = [System.Drawing.Color]::FromArgb(217, 119, 87)
    shade   = [System.Drawing.Color]::FromArgb(184, 92, 64)
    eye     = [System.Drawing.Color]::FromArgb(31, 30, 29)
    spark   = [System.Drawing.Color]::FromArgb(245, 230, 211)
    zz      = [System.Drawing.Color]::FromArgb(150, 150, 150)
}

function New-Frame { ,(New-Object 'object[,]' $W, $H) }   # comma: keep the 2D array from being unrolled
function Px($f, $x, $y, $col) { if ($x -ge 0 -and $x -lt $W -and $y -ge 0 -and $y -lt $H) { $f[$x, $y] = $col } }

# p: dy, dx, armL, armR (up|mid|down), legs (normal|stepA|stepB), eyes (open|blink|closed), spark (none|left|right), z (0|1|2)
function Draw($p) {
    $f = New-Frame
    $dx = 1 + $p.dx
    $top = 3 + $p.dy
    $bottom = $top + 5
    # body 10x6 with a darker bottom row
    for ($y = $top; $y -le $bottom; $y++) {
        for ($x = 3; $x -le 12; $x++) { Px $f ($x + $dx - 1) $y ($(if ($y -eq $bottom) { $C.shade } else { $C.body })) }
    }
    # eyes
    foreach ($ex in 5, 10) {
        switch ($p.eyes) {
            'open'   { Px $f ($ex + $dx - 1) ($top + 1) $C.eye; Px $f ($ex + $dx - 1) ($top + 2) $C.eye }
            'blink'  { Px $f ($ex + $dx - 1) ($top + 2) $C.eye }
            'closed' { Px $f ($ex + $dx - 2) ($top + 2) $C.eye; Px $f ($ex + $dx - 1) ($top + 2) $C.eye }
        }
    }
    # arms (2 px each)
    $armY = $top + 2
    $arm = @{
        up   = @(@(2, -1), @(1, -2));
        mid  = @(@(2, 0),  @(1, 0));
        down = @(@(2, 1),  @(1, 2))
    }
    foreach ($a in $arm[$p.armL]) { Px $f ($a[0] + $dx - 1) ($armY + $a[1]) $C.body }
    foreach ($a in $arm[$p.armR]) { Px $f ((15 - $a[0]) + $dx - 1) ($armY + $a[1]) $C.body }
    # legs from body to the ground (row 11); a lifted pair stops one row short
    $ground = 11
    $legs = @(4, 6, 9, 11)
    for ($i = 0; $i -lt 4; $i++) {
        $end = $ground
        if ($p.legs -eq 'stepA' -and $i -lt 2) { $end = $ground - 1 }
        if ($p.legs -eq 'stepB' -and $i -ge 2) { $end = $ground - 1 }
        for ($y = $bottom + 1; $y -le $end; $y++) { Px $f ($legs[$i] + $dx - 1) $y $C.body }
    }
    # sparkle (+)
    if ($p.spark -ne 'none') {
        $sx = if ($p.spark -eq 'left') { 1 } else { 16 }
        foreach ($o in @(@(0, 0), @(-1, 1), @(0, 1), @(1, 1), @(0, 2))) { Px $f ($sx + $o[0]) (0 + $o[1]) $C.spark }
    }
    # z
    if ($p.z -gt 0) {
        $zx = if ($p.z -eq 1) { 13 } else { 14 }; $zy = if ($p.z -eq 1) { 1 } else { 0 }
        foreach ($o in @(@(0,0),@(1,0),@(2,0),@(3,0),@(2,1),@(1,2),@(0,3),@(1,3),@(2,3),@(3,3))) { Px $f ($zx + $o[0]) ($zy + $o[1]) $C.zz }
    }
    return ,$f
}

function Save($f, $name) {
    $bmp = New-Object System.Drawing.Bitmap ($W * $Scale), ($H * $Scale), ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::Transparent)
    for ($y = 0; $y -lt $H; $y++) { for ($x = 0; $x -lt $W; $x++) {
        $col = $f[$x, $y]
        if ($col) { $b = [System.Drawing.SolidBrush]::new([System.Drawing.Color]$col); $g.FillRectangle($b, $x * $Scale, $y * $Scale, $Scale, $Scale); $b.Dispose() }
    } }
    $g.Dispose()
    $bmp.Save((Join-Path $Out "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}

function P($dy, $dx, $al, $ar, $legs, $eyes, $spark, $z) { @{ dy = $dy; dx = $dx; armL = $al; armR = $ar; legs = $legs; eyes = $eyes; spark = $spark; z = $z } }

$dance = @(
    (P  0  0 'mid'  'mid'  'normal' 'open' 'none'  0),
    (P -1 -1 'up'   'down' 'normal' 'open' 'left'  0),
    (P  0  0 'mid'  'mid'  'stepA'  'open' 'none'  0),
    (P  1  0 'down' 'down' 'normal' 'open' 'none'  0),
    (P  0  0 'mid'  'mid'  'normal' 'open' 'none'  0),
    (P -1  1 'down' 'up'   'normal' 'open' 'right' 0),
    (P  0  0 'mid'  'mid'  'stepB'  'open' 'none'  0),
    (P  1  0 'up'   'up'   'normal' 'blink' 'none' 0)
)
for ($i = 0; $i -lt $dance.Count; $i++) { Save (Draw $dance[$i]) "dance_$i" }

Save (Draw (P 0 0 'down' 'down' 'normal' 'open'  'none' 0)) 'idle_0'
Save (Draw (P 0 0 'down' 'down' 'normal' 'blink' 'none' 0)) 'idle_1'
Save (Draw (P 1 0 'down' 'down' 'normal' 'closed' 'none' 1)) 'sleep_0'
Save (Draw (P 1 0 'down' 'down' 'normal' 'closed' 'none' 2)) 'sleep_1'
"frames written to $Out"
