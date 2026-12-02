# 低压电工刷题工具 · 本地静态服务
# 电脑本机 + 同一局域网内的手机都可以访问
#
# 用法：
#   双击「启动刷题工具.bat」（推荐）
#   或执行：powershell -ExecutionPolicy Bypass -File serve.ps1
#
# 说明：
#   · 只读地对外提供 app 目录下的静态文件，不接收任何上传
#   · 手机访问需要防火墙放行，若打不开请先运行「防火墙放行(管理员).bat」

$ErrorActionPreference = 'Stop'

$root = Join-Path $PSScriptRoot 'app'
if (-not (Test-Path -LiteralPath $root)) {
    Write-Host '找不到 app 目录。' -ForegroundColor Red
    Read-Host '按回车退出'
    exit 1
}
$rootFull = [System.IO.Path]::GetFullPath($root)

# ---------- 端口 ----------
$port = 8792
$listener = $null
for ($i = 0; $i -lt 12; $i++) {
    $p = $port + $i
    try {
        $l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $p)
        $l.Start()
        $listener = $l
        $port = $p
        break
    } catch {
        if ($l) { try { $l.Stop() } catch { } }
    }
}
if (-not $listener) {
    Write-Host '启动失败：8792-8803 端口都被占用了。' -ForegroundColor Red
    Read-Host '按回车退出'
    exit 1
}

# ---------- 本机局域网地址 ----------
$lanIps = @()
try {
    $lanIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
        ForEach-Object { $_.IPAddress }
} catch { }

$localUrl = "http://127.0.0.1:$port/index.html"
$lanUrls = @()
foreach ($ip in $lanIps) { $lanUrls += "http://${ip}:$port/index.html" }

Write-Host ''
Write-Host '  低压电工刷题工具（本地版）' -ForegroundColor Cyan
Write-Host '  ================================================'
Write-Host '  电脑本机：' -ForegroundColor DarkGray
Write-Host "    $localUrl" -ForegroundColor Green
if ($lanUrls.Count -gt 0) {
    Write-Host ''
    Write-Host '  手机访问（需与电脑连同一个 Wi-Fi）：' -ForegroundColor DarkGray
    foreach ($u in $lanUrls) { Write-Host "    $u" -ForegroundColor Yellow }
} else {
    Write-Host ''
    Write-Host '  没有检测到局域网 IP，手机暂时无法访问。' -ForegroundColor DarkYellow
}
Write-Host ''
Write-Host '  首次用手机打开若一直转圈，请运行「防火墙放行(管理员).bat」。'
Write-Host '  关闭此窗口即停止服务。'
Write-Host ''

Start-Process $localUrl

# ---------- 极简 HTTP 服务 ----------
$mime = @{
    '.html' = 'text/html; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.svg'  = 'image/svg+xml'
    '.ico'  = 'image/x-icon'
    '.txt'  = 'text/plain; charset=utf-8'
}

function Send-Bytes($stream, [string]$head, [byte[]]$body) {
    $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
    $stream.Write($hb, 0, $hb.Length)
    if ($body -and $body.Length -gt 0) { $stream.Write($body, 0, $body.Length) }
    $stream.Flush()
}

try {
    while ($true) {
        $client = $listener.AcceptTcpClient()
        try {
            $client.NoDelay = $true
            $client.ReceiveTimeout = 5000
            $client.SendTimeout = 15000
            $stream = $client.GetStream()

            $reader = [System.IO.StreamReader]::new($stream, [System.Text.Encoding]::ASCII, $false, 8192, $true)
            $requestLine = $reader.ReadLine()
            if ([string]::IsNullOrWhiteSpace($requestLine)) { continue }

            # 读完请求头
            $guard = 0
            while ($guard -lt 100) {
                $line = $reader.ReadLine()
                if ($null -eq $line -or $line -eq '') { break }
                $guard++
            }

            $parts = $requestLine.Split(' ')
            $method = $parts[0]
            $target = if ($parts.Length -gt 1) { $parts[1] } else { '/' }

            $pathOnly = $target.Split('?')[0]
            try { $rel = [System.Uri]::UnescapeDataString($pathOnly).TrimStart('/') } catch { $rel = $pathOnly.TrimStart('/') }
            if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
            $rel = $rel.Replace('/', [System.IO.Path]::DirectorySeparatorChar)

            $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))

            if ($full.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase) -and
                (Test-Path -LiteralPath $full -PathType Leaf)) {
                $bytes = [System.IO.File]::ReadAllBytes($full)
                $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
                $ct = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
                if ($method -eq 'HEAD') {
                    Send-Bytes $stream "HTTP/1.1 200 OK`r`nContent-Type: $ct`r`nContent-Length: $($bytes.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n" $null
                } else {
                    Send-Bytes $stream "HTTP/1.1 200 OK`r`nContent-Type: $ct`r`nContent-Length: $($bytes.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n" $bytes
                }
            } else {
                $body = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
                Send-Bytes $stream "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n" $body
            }
        } catch {
            # 客户端断开等异常，忽略即可
        } finally {
            try { $client.Close() } catch { }
        }
    }
} finally {
    try { $listener.Stop() } catch { }
    Write-Host ''
    Write-Host '服务已停止。' -ForegroundColor DarkGray
    Read-Host '按回车退出'
}
