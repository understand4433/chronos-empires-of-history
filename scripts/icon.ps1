Add-Type -AssemblyName System.Drawing
$bmp=New-Object System.Drawing.Bitmap 256,256
$g=[Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode=[Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([Drawing.Color]::FromArgb(27,40,41))
$gold=[Drawing.Color]::FromArgb(220,193,139)
$pen=[Drawing.Pen]::new($gold,3)
$brush=[Drawing.SolidBrush]::new($gold)
$g.DrawEllipse($pen,46,46,164,164)
$g.DrawEllipse($pen,51,51,154,154)
$g.TranslateTransform(128,128)
for($i=0;$i -lt 8;$i++){
 $r=if($i%2){68}else{111}
 $points=[Drawing.PointF[]]@([Drawing.PointF]::new(0,-$r),[Drawing.PointF]::new(10,-14),[Drawing.PointF]::new(0,0))
 $g.FillPolygon($brush,$points)
 $points[1]=[Drawing.PointF]::new(-10,-14)
 $g.DrawPolygon($pen,$points)
 $g.RotateTransform(45)
}
$g.FillEllipse($brush,-9,-9,18,18)
$stream=[IO.MemoryStream]::new()
$bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
$bytes=$stream.ToArray()
$out=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PSScriptRoot '..\native\chronos.ico')))
$out.Write([uint16]0);$out.Write([uint16]1);$out.Write([uint16]1)
$out.Write([byte]0);$out.Write([byte]0);$out.Write([byte]0);$out.Write([byte]0)
$out.Write([uint16]1);$out.Write([uint16]32);$out.Write([uint32]$bytes.Length);$out.Write([uint32]22);$out.Write($bytes)
$out.Dispose();$g.Dispose();$bmp.Dispose();$stream.Dispose();$pen.Dispose();$brush.Dispose()

