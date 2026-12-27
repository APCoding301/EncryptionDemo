param(
    [int]$Port = 8080
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Prefix = "http://localhost:$Port/"

$MimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.pdf'  = 'application/pdf'
    '.mp4'  = 'video/mp4'
    '.txt'  = 'text/plain; charset=utf-8'
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

Write-Host "EncryptionDemo server running at $Prefix"
Write-Host "Press Ctrl+C to stop."

try {
    $ContextTask = $Listener.GetContextAsync()
    while ($Listener.IsListening) {
        # Wait in short slices so Ctrl+C interrupts promptly instead of blocking in GetContext()
        if (-not $ContextTask.Wait(250)) {
            continue
        }
        $Context = $ContextTask.GetAwaiter().GetResult()
        $ContextTask = $Listener.GetContextAsync()
        $Request = $Context.Request
        $Response = $Context.Response

        $RelPath = $Request.Url.AbsolutePath.TrimStart('/')
        if ([string]::IsNullOrWhiteSpace($RelPath)) {
            $RelPath = 'index.html'
        }

        $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $RelPath))
        if (-not $FullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase)) {
            $Response.StatusCode = 403
            $Response.Close()
            continue
        }

        if (Test-Path $FullPath -PathType Leaf) {
            $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
            $Response.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { 'application/octet-stream' }
            $Response.Headers.Add('Cache-Control', 'no-store')
            $Response.Headers.Add('Accept-Ranges', 'bytes')
            $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
            $TotalLength = $Bytes.Length
            $RangeHeader = $Request.Headers['Range']
            if ($RangeHeader -and $RangeHeader -match '^bytes=(\d*)-(\d*)$') {
                $Start = if ($Matches[1] -ne '') { [int64]$Matches[1] } else { 0 }
                $End = if ($Matches[2] -ne '') { [int64]$Matches[2] } else { $TotalLength - 1 }
                if ($End -ge $TotalLength) { $End = $TotalLength - 1 }
                if ($Start -gt $End -or $Start -lt 0 -or $Start -ge $TotalLength) {
                    $Response.StatusCode = 416
                    $Response.Headers.Add('Content-Range', "bytes */$TotalLength")
                } else {
                    $ChunkLength = $End - $Start + 1
                    $Response.StatusCode = 206
                    $Response.Headers.Add('Content-Range', "bytes $Start-$End/$TotalLength")
                    $Response.ContentLength64 = $ChunkLength
                    $Response.OutputStream.Write($Bytes, [int]$Start, [int]$ChunkLength)
                }
            } else {
                $Response.ContentLength64 = $TotalLength
                $Response.OutputStream.Write($Bytes, 0, $TotalLength)
            }
        } else {
            $Response.StatusCode = 404
            $Msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $RelPath")
            $Response.ContentType = 'text/plain; charset=utf-8'
            $Response.ContentLength64 = $Msg.Length
            $Response.OutputStream.Write($Msg, 0, $Msg.Length)
        }

        $Response.OutputStream.Close()
    }
} finally {
    $Listener.Stop()
    $Listener.Close()
}
