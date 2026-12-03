# Fetch real global wind field grid (10m wind speed & direction) from Open-Meteo
$ErrorActionPreference = "Stop"
$dataDir = Join-Path $PSScriptRoot "..\data"

$lats = @()
$lons = @()
# 13 lon (-165..165 step 27.5) x 7 lat (-60..60 step 20) = 91 grid points
$latGrid = @(-60, -40, -20, 0, 20, 40, 60)
$lonGrid = @(-165, -135, -105, -75, -45, -15, 15, 45, 75, 105, 135, 165)

$points = @()
foreach ($la in $latGrid) {
    foreach ($lo in $lonGrid) {
        $points += @{ lat = $la; lon = $lo }
    }
}

Write-Host "Fetching real wind vectors for $($points.Count) global grid points..."
$batchSize = 42
$gridOut = @()

for ($offset = 0; $offset -lt $points.Count; $offset += $batchSize) {
    $end = [math]::Min($offset + $batchSize - 1, $points.Count - 1)
    $chunk = $points[$offset..$end]
    $laStr = ($chunk | ForEach-Object { $_.lat }) -join ","
    $loStr = ($chunk | ForEach-Object { $_.lon }) -join ","
    $url = "https://api.open-meteo.com/v1/forecast?latitude=$laStr&longitude=$loStr&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms"
    $resp = Invoke-RestMethod -Uri $url -TimeoutSec 30

    for ($i = 0; $i -lt $chunk.Count; $i++) {
        $pt = $chunk[$i]
        $cur = $resp[$i].current
        $spd = if ($null -ne $cur.wind_speed_10m) { [math]::Round($cur.wind_speed_10m, 2) } else { 3.0 }
        $dir = if ($null -ne $cur.wind_direction_10m) { [math]::Round($cur.wind_direction_10m, 1) } else { 270.0 }
        # Meteorological direction is "from"; flow vector is +180 deg
        $rad = ($dir + 180) * [math]::PI / 180.0
        $u = [math]::Round($spd * [math]::Sin($rad), 2)
        $v = [math]::Round($spd * [math]::Cos($rad), 2)
        $gridOut += @{
            lat = $pt.lat
            lon = $pt.lon
            speed = $spd
            dir = $dir
            u = $u
            v = $v
        }
    }
}

$outObj = @{
    source = "Open-Meteo Global 10m Wind Field"
    generated_utc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    lats = $latGrid
    lons = $lonGrid
    points = $gridOut
}

$windPath = Join-Path $dataDir "wind_grid.json"
[System.IO.File]::WriteAllText($windPath, ($outObj | ConvertTo-Json -Depth 6), [System.Text.UTF8Encoding]::new($false))
Write-Host "Saved $($gridOut.Count) wind vectors to $windPath"
