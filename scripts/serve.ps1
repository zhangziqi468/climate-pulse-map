$port = 8000
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()
Write-Host "Serving $root at http://localhost:$port/ (Ctrl+C to stop)"

$mimeTypes = @{
    ".html"    = "text/html; charset=utf-8"
    ".css"     = "text/css; charset=utf-8"
    ".js"      = "application/javascript; charset=utf-8"
    ".json"    = "application/json; charset=utf-8"
    ".geojson" = "application/geo+json; charset=utf-8"
    ".svg"     = "image/svg+xml"
    ".png"     = "image/png"
    ".ico"     = "image/x-icon"
}

try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        try {
            $reqPath = $ctx.Request.Url.AbsolutePath
            if ($reqPath -eq "/") { $reqPath = "/index.html" }

            $relPath = $reqPath.TrimStart("/").Replace("/", "\")
            $filePath = Join-Path $root $relPath

            if ((Test-Path $filePath) -and -not (Get-Item $filePath).PSIsContainer) {
                $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
                $ctx.Response.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
                $bytes = [System.IO.File]::ReadAllBytes($filePath)
                $ctx.Response.ContentLength64 = $bytes.Length
                if ($ctx.Request.HttpMethod -ne "HEAD") {
                    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
                }
            } else {
                $ctx.Response.StatusCode = 404
            }
        } catch {
            Write-Host "Request error: $($_.Exception.Message)"
        } finally {
            try { $ctx.Response.OutputStream.Close() } catch {}
        }
    }
} finally {
    $listener.Stop()
}
