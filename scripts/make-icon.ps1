$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

# The generated master PNG is the canonical artwork. This script only resizes it
# for Electron/Windows; it must never redraw or regenerate a different logo.
$sourcePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\assets\app-icon-master.png"))
$outputPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\assets\app-icon.png"))
$icoOutputPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\assets\app-icon.ico"))
$sourceImage = [System.Drawing.Image]::FromFile($sourcePath)
$bitmap = $null
$graphics = $null
try {
  if ($sourceImage.Width -ne $sourceImage.Height -or $sourceImage.Width -lt 256) { throw "App icon master must be square and at least 256px." }
  $bitmap = [System.Drawing.Bitmap]::new(256, 256, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.Clear([System.Drawing.Color]::Transparent)
  $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $graphics.DrawImage($sourceImage, [System.Drawing.Rectangle]::new(0, 0, 256, 256))
  $bitmap.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
  [pscustomobject]@{ Output = $outputPath; Width = 256; Height = 256; CornerAlpha = $bitmap.GetPixel(0, 0).A }

  # Windows uses different icon sizes for the taskbar, window and shell. Include
  # explicit RGBA PNG frames so each surface gets the same canonical artwork.
  $iconSizes = @(16, 20, 24, 32, 40, 48, 64, 128, 256)
  $frames = [System.Collections.Generic.List[object]]::new()
  foreach ($size in $iconSizes) {
    $frameBitmap = $null
    $frameGraphics = $null
    $frameStream = $null
    try {
      $frameBitmap = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $frameGraphics = [System.Drawing.Graphics]::FromImage($frameBitmap)
      $frameGraphics.Clear([System.Drawing.Color]::Transparent)
      $frameGraphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
      $frameGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $frameGraphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $frameGraphics.DrawImage($sourceImage, [System.Drawing.Rectangle]::new(0, 0, $size, $size))
      $frameStream = [IO.MemoryStream]::new()
      $frameBitmap.Save($frameStream, [System.Drawing.Imaging.ImageFormat]::Png)
      $frames.Add([pscustomobject]@{ Size = $size; Data = $frameStream.ToArray() })
    } finally {
      if ($frameStream) { $frameStream.Dispose() }
      if ($frameGraphics) { $frameGraphics.Dispose() }
      if ($frameBitmap) { $frameBitmap.Dispose() }
    }
  }

  $iconStream = $null
  $iconWriter = $null
  try {
    $iconStream = [IO.File]::Create($icoOutputPath)
    $iconWriter = [IO.BinaryWriter]::new($iconStream)
    $iconWriter.Write([uint16]0) # Reserved.
    $iconWriter.Write([uint16]1) # ICO image type.
    $iconWriter.Write([uint16]$frames.Count)
    $offset = 6 + (16 * $frames.Count)
    foreach ($frame in $frames) {
      $directorySize = if ($frame.Size -eq 256) { 0 } else { $frame.Size }
      $iconWriter.Write([byte]$directorySize)
      $iconWriter.Write([byte]$directorySize)
      $iconWriter.Write([byte]0) # Truecolor; no palette.
      $iconWriter.Write([byte]0) # Reserved.
      $iconWriter.Write([uint16]1) # Color planes.
      $iconWriter.Write([uint16]32) # RGBA bits per pixel.
      $iconWriter.Write([uint32]$frame.Data.Length)
      $iconWriter.Write([uint32]$offset)
      $offset += $frame.Data.Length
    }
    foreach ($frame in $frames) { $iconWriter.Write([byte[]]$frame.Data) }
  } finally {
    if ($iconWriter) { $iconWriter.Dispose() }
    if ($iconStream) { $iconStream.Dispose() }
  }
  [pscustomobject]@{ Output = $icoOutputPath; Sizes = ($iconSizes -join ", "); Frames = $frames.Count }
} finally {
  if ($graphics) { $graphics.Dispose() }
  if ($bitmap) { $bitmap.Dispose() }
  $sourceImage.Dispose()
}
