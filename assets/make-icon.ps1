Add-Type -AssemblyName System.Drawing
$out = Split-Path -Parent $MyInvocation.MyCommand.Path
function Make($size, $name) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)
  $s = $size / 256.0
  $m = 28 * $s; $w = $size - 2*$m; $fold = 62 * $s
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddLine($m, $m, $m + $w, $m)
  $p.AddLine($m + $w, $m, $m + $w, $m + $w - $fold)
  $p.AddLine($m + $w, $m + $w - $fold, $m + $w - $fold, $m + $w)
  $p.AddLine($m + $w - $fold, $m + $w, $m, $m + $w)
  $p.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,255,224,122))), $p)
  $f = New-Object System.Drawing.Drawing2D.GraphicsPath
  $f.AddLine($m + $w, $m + $w - $fold, $m + $w - $fold, $m + $w - $fold)
  $f.AddLine($m + $w - $fold, $m + $w - $fold, $m + $w - $fold, $m + $w)
  $f.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,222,184,70))), $f)
  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255,47,75,255)), ([Math]::Max(2, 14*$s))
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
  $g.DrawLine($pen, $m + 34*$s, $m + 60*$s, $m + $w - 40*$s, $m + 60*$s)
  if ($size -ge 32) { $g.DrawLine($pen, $m + 34*$s, $m + 100*$s, $m + $w - 70*$s, $m + 100*$s) }
  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
Make 256 'icon.png'
Make 32 'tray.png'
Make 16 'tray16.png'
