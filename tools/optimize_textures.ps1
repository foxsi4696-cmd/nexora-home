[System.Reflection.Assembly]::LoadWithPartialName("System.Drawing") | Out-Null

$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$encoderParams = New-Object System.Drawing.Imaging.EncoderParameters(1)

function Compress-JpgFile($filePath, $maxDim = 512, $quality = 82) {
    $encoderParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]$quality)
    $img = [System.Drawing.Image]::FromFile($filePath)
    $origW = $img.Width
    $origH = $img.Height
    $origSize = (Get-Item $filePath).Length

    $targetW = $origW
    $targetH = $origH

    if ($targetW -gt $maxDim -or $targetH -gt $maxDim) {
        if ($targetW -ge $targetH) {
            $targetH = [math]::Round($targetH * ($maxDim / $targetW))
            $targetW = $maxDim
        } else {
            $targetW = [math]::Round($targetW * ($maxDim / $targetH))
            $targetH = $maxDim
        }
    }

    $bmp = New-Object System.Drawing.Bitmap($targetW, $targetH)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.DrawImage($img, 0, 0, $targetW, $targetH)
    $img.Dispose()
    $g.Dispose()

    $tmpPath = $filePath + ".tmp.jpg"
    $bmp.Save($tmpPath, $codec, $encoderParams)
    $bmp.Dispose()

    $newSize = (Get-Item $tmpPath).Length
    if ($newSize -lt $origSize) {
        Move-Item -Path $tmpPath -Destination $filePath -Force
        Write-Output "Optimized $($filePath | Split-Path -Leaf): $origW x $origH ($([math]::Round($origSize/1KB))KB) -> $targetW x $targetH ($([math]::Round($newSize/1KB))KB)"
    } else {
        Remove-Item $tmpPath -Force
        Write-Output "Kept original $($filePath | Split-Path -Leaf) ($([math]::Round($origSize/1KB))KB)"
    }
}

$files = Get-ChildItem -Path "assets\textures" -Recurse -Filter *.jpg
foreach ($f in $files) {
    $isColor = $f.Name -match "color|diffuse"
    $maxD = if ($isColor) { 1024 } else { 512 }
    $qual = if ($isColor) { 82 } else { 80 }
    Compress-JpgFile $f.FullName $maxD $qual
}
