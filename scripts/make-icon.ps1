Add-Type -AssemblyName System.Drawing
$base=Split-Path $PSScriptRoot
$original=[System.Drawing.Image]::FromFile((Join-Path $base 'build/lotus.png'))
function New-LotusBitmap([int]$size) {
  $bmp=[System.Drawing.Bitmap]::new($size,$size)
  $g=[System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($original,0,0,$size,$size)
  $g.Dispose()
  return $bmp
}
$logo=New-LotusBitmap 192
$logo.Save((Join-Path $base 'src/assets/lotus.png'),[Drawing.Imaging.ImageFormat]::Png)
$logo.Dispose()
$sizes = @(16, 24, 32, 48, 64, 128, 256)
$entries = @()
foreach ($size in $sizes) {
  $bmp = New-LotusBitmap $size
  $stream = New-Object System.IO.MemoryStream
  $bmp.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
  $entries += , @($size, $stream.ToArray())
  $bmp.Dispose()
  $stream.Dispose()
}

$target = Join-Path (Split-Path $PSScriptRoot) 'build\icon.ico'
$file = New-Object System.IO.FileStream($target, [System.IO.FileMode]::Create)
$writer = New-Object System.IO.BinaryWriter($file)
$writer.Write([UInt16]0)
$writer.Write([UInt16]1)
$writer.Write([UInt16]$entries.Count)
$offset = 6 + 16 * $entries.Count
foreach ($entry in $entries) {
  $size = $entry[0]
  $bytes = $entry[1]
  $dimension = if ($size -ge 256) { 0 } else { $size }
  $writer.Write([Byte]$dimension)
  $writer.Write([Byte]$dimension)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]32)
  $writer.Write([UInt32]$bytes.Length)
  $writer.Write([UInt32]$offset)
  $offset += $bytes.Length
}
foreach ($entry in $entries) {
  $writer.Write($entry[1])
}
$writer.Close()
Write-Output "icon.ico создан: $target ($((Get-Item $target).Length) байт)"

$original.Dispose()
