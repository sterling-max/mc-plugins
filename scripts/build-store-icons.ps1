# Original geometric artwork for the five additional official catalog packages.
# No third-party logos or source imagery. Windows System.Drawing; output is static PNG.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$pluginRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../plugins'))
$palette = @{ 'github-releases' = '#B49AFF'; 'qbittorrent' = '#65B5FF'; 'rss-manager' = '#FFAF65'; 'vault' = '#6AE3BC'; 'yts' = '#FF7DAB' }
foreach ($pluginId in $palette.Keys) {
    $bitmap = [Drawing.Bitmap]::new(512, 512)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.Clear([Drawing.Color]::Transparent)
    $tile = [Drawing.Drawing2D.GraphicsPath]::new()
    $tile.AddArc(32,32,192,192,180,90); $tile.AddArc(288,32,192,192,270,90)
    $tile.AddArc(288,288,192,192,0,90); $tile.AddArc(32,288,192,192,90,90); $tile.CloseFigure()
    $background = [Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(32,32),[Drawing.Point]::new(480,480),[Drawing.ColorTranslator]::FromHtml('#162337'),[Drawing.ColorTranslator]::FromHtml('#080F1B'))
    $accent = [Drawing.ColorTranslator]::FromHtml($palette[$pluginId])
    $border = [Drawing.Pen]::new($accent,2)
    $halo = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(24,$accent))
    $pen = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#E1EFFF'),18)
    $pen.StartCap = $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [Drawing.Drawing2D.LineJoin]::Round
    $graphics.FillPath($background,$tile); $graphics.DrawPath($border,$tile)
    $graphics.FillEllipse($halo,80,42,352,352)
    switch ($pluginId) {
        'github-releases' {
            $graphics.DrawLine($pen,192,162,192,350); $graphics.DrawLine($pen,192,256,320,190)
            foreach ($point in @(@(192,154),@(192,350),@(320,186))) { $graphics.DrawEllipse($pen,($point[0]-22),($point[1]-22),44,44) }
        }
        'qbittorrent' {
            $graphics.DrawLine($pen,256,154,256,298); $graphics.DrawLine($pen,210,254,256,300); $graphics.DrawLine($pen,302,254,256,300)
            $graphics.DrawLines($pen,[Drawing.Point[]]@([Drawing.Point]::new(154,306),[Drawing.Point]::new(154,350),[Drawing.Point]::new(358,350),[Drawing.Point]::new(358,306)))
        }
        'rss-manager' {
            $graphics.DrawArc($pen,80,236,224,224,270,90); $graphics.DrawArc($pen,-12,144,408,408,270,90)
            $dot = [Drawing.SolidBrush]::new($pen.Color); $graphics.FillEllipse($dot,172,330,40,40); $dot.Dispose()
        }
        'vault' {
            $graphics.DrawArc($pen,202,144,108,132,180,180); $graphics.DrawRectangle($pen,176,238,160,120)
            $graphics.DrawLine($pen,256,278,256,314)
        }
        'yts' {
            $graphics.DrawRectangle($pen,150,164,212,184)
            $graphics.DrawPolygon($pen,[Drawing.Point[]]@([Drawing.Point]::new(236,220),[Drawing.Point]::new(236,294),[Drawing.Point]::new(290,257)))
            foreach ($x in @(180,224,268,312)) { $graphics.DrawLine($pen,$x,164,$x,182); $graphics.DrawLine($pen,$x,330,$x,348) }
        }
    }
    $outputPath = Join-Path $pluginRoot "$pluginId/media/icon.png"
    $bitmap.Save($outputPath,[Drawing.Imaging.ImageFormat]::Png)
    $pen.Dispose(); $halo.Dispose(); $border.Dispose(); $background.Dispose(); $tile.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
