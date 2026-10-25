$edgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edgePath)) {
  $edgePath = "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
}

$screens = @(
  @{ name = "screen_1_project.png"; url = "http://localhost:8080/?screen=project" },
  @{ name = "screen_2_3d.png"; url = "http://localhost:8080/?screen=3d" },
  @{ name = "screen_3_blueprints.png"; url = "http://localhost:8080/?screen=blueprints" },
  @{ name = "screen_4_catalog.png"; url = "http://localhost:8080/?screen=catalog" },
  @{ name = "screen_5_materials.png"; url = "http://localhost:8080/?screen=materials" },
  @{ name = "screen_6_estimate.png"; url = "http://localhost:8080/?screen=estimate" }
)

foreach ($s in $screens) {
  $outPath = Join-Path (Get-Location) "screenshots\$($s.name)"
  Write-Host "Capturing $($s.name)..."
  & $edgePath --headless --hide-scrollbars --window-size=1600,1000 --virtual-time-budget=2500 --screenshot="$outPath" $s.url
  Start-Sleep -Milliseconds 500
}

Write-Host "All screenshots captured successfully!"
