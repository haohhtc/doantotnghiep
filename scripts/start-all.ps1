# Bat TOAN BO he thong ERPQLKHO tren may nay (khong can Claude):
#   MySQL (Docker) -> Eureka -> Backend -> 5 AI service -> API Gateway -> Vite -> Cloudflare Tunnel
#   -> (tuy chon) cap nhat link Vercel https://erpqlkho.vercel.app tro toi tunnel moi.
# Moi service mo 1 cua so rieng (dong cua so = tat service do). Service nao DANG chay san thi bo qua.
#
# Chay: bam dup scripts\start-all.bat   (hoac: powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1)
# Tat het: scripts\stop-all.bat

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'scripts\logs'
New-Item -ItemType Directory -Force $logDir | Out-Null

function Test-Port($port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Port($port, $name, $timeoutSec) {
    $waited = 0
    while (-not (Test-Port $port)) {
        if ($waited -ge $timeoutSec) {
            Write-Host "   !! $name chua len sau ${timeoutSec}s - xem cua so '$name' de biet loi" -ForegroundColor Red
            return $false
        }
        Start-Sleep -Seconds 3
        $waited += 3
    }
    Write-Host "   OK $name (cong $port)" -ForegroundColor Green
    return $true
}

# Mo 1 cua so PowerShell rieng chay service (giu cua so lai de xem log / bam Ctrl+C de tat).
function Start-Svc($name, $port, $dir, $command) {
    if (Test-Port $port) {
        Write-Host "   -- $name dang chay san (cong $port), bo qua" -ForegroundColor DarkGray
        return
    }
    $full = "`$host.UI.RawUI.WindowTitle = '$name'; Set-Location '$dir'; $command"
    Start-Process powershell -ArgumentList @('-NoExit', '-Command', $full) -WindowStyle Minimized
    Write-Host "   >> Da mo $name (cong $port)"
}

function Ensure-Jar($dir, $jarName) {
    $jar = Join-Path $dir "target\$jarName"
    if (-not (Test-Path $jar)) {
        Write-Host "   Chua co $jarName - dang build..." -ForegroundColor Yellow
        Push-Location $dir
        & .\mvnw.cmd -q -DskipTests package
        Pop-Location
    }
}

Write-Host "`n== 1. MySQL (Docker) ==" -ForegroundColor Cyan
docker ps *> $null
if ($LASTEXITCODE -ne 0) {
    $dockerExe = "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
    if (-not (Test-Path $dockerExe)) { $dockerExe = "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe" }
    Write-Host "   Docker Desktop chua chay - dang mo..." -ForegroundColor Yellow
    if (Test-Path $dockerExe) { Start-Process $dockerExe }
    $w = 0
    do { Start-Sleep -Seconds 3; $w += 3; docker ps *> $null } while ($LASTEXITCODE -ne 0 -and $w -lt 120)
    if ($LASTEXITCODE -ne 0) { Write-Host "   !! Docker chua san sang - mo Docker Desktop roi chay lai" -ForegroundColor Red; exit 1 }
}
Push-Location $root
docker compose up -d
Pop-Location
Wait-Port 3316 'MySQL OLTP' 90 | Out-Null
Wait-Port 3307 'MySQL DW' 90 | Out-Null

Write-Host "`n== 2. Eureka (discovery-server) ==" -ForegroundColor Cyan
$disc = Join-Path $root 'discovery-server'
Ensure-Jar $disc 'discovery-server-0.0.1-SNAPSHOT.jar'
Start-Svc 'Eureka 8761' 8761 $disc 'java -jar target/discovery-server-0.0.1-SNAPSHOT.jar'
Wait-Port 8761 'Eureka' 120 | Out-Null

Write-Host "`n== 3. Backend + 5 AI service ==" -ForegroundColor Cyan
Start-Svc 'Backend 8080' 8080 (Join-Path $root 'backend') "`$env:OLTP_DB_PORT='3316'; .\mvnw.cmd spring-boot:run"
$ai = @(
    @{ name = 'AI Forecasting 8001'; port = 8001; dir = 'forecasting' },
    @{ name = 'AI Stock-risk 8002';  port = 8002; dir = 'stock-risk' },
    @{ name = 'AI Anomaly 8003';     port = 8003; dir = 'anomaly-detection' },
    @{ name = 'AI Chatbot 8004';     port = 8004; dir = 'chatbot' },
    @{ name = 'Report API 8005';     port = 8005; dir = 'reports' }
)
foreach ($s in $ai) {
    Start-Svc $s.name $s.port (Join-Path $root "ai-services\$($s.dir)") "uvicorn main:app --port $($s.port)"
}

Write-Host "`n== 4. API Gateway ==" -ForegroundColor Cyan
$gw = Join-Path $root 'api-gateway'
Ensure-Jar $gw 'api-gateway-0.0.1-SNAPSHOT.jar'
Start-Svc 'API Gateway 8000' 8000 $gw 'java -jar target/api-gateway-0.0.1-SNAPSHOT.jar'

Write-Host "`n== 5. Frontend (Vite) ==" -ForegroundColor Cyan
Start-Svc 'Frontend 5173' 5173 (Join-Path $root 'frontend') 'npm run dev'

Write-Host "`n== Cho cac service khoi dong (Backend ~1-2 phut) ==" -ForegroundColor Cyan
foreach ($s in $ai) { Wait-Port $s.port $s.name 90 | Out-Null }
Wait-Port 8000 'API Gateway' 150 | Out-Null
Wait-Port 5173 'Frontend' 90 | Out-Null
Wait-Port 8080 'Backend' 240 | Out-Null

function Test-TenantApi($baseUrl) {
    try {
        $result = Invoke-RestMethod -Uri "$baseUrl/api/tenants" -TimeoutSec 5 -ErrorAction Stop
        return ($result.success -eq $true -and [bool]($result.data | Where-Object { $_.code }))
    } catch {
        return $false
    }
}

function Get-TunnelUrl($path) {
    if (Test-Path $path) {
        $match = Select-String -LiteralPath $path -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' |
            Select-Object -Last 1
        if ($match) { return $match.Matches[0].Value }
    }
}

$localUrl = 'http://localhost:5173'
$localReady = $false
for ($i = 0; $i -lt 10; $i++) {
    if (Test-TenantApi $localUrl) {
        $localReady = $true
        break
    }
    Start-Sleep -Seconds 3
}
if (-not $localReady) {
    Write-Host "   !! $localUrl/api/tenants chua san sang - kiem tra Frontend, API Gateway va Backend" -ForegroundColor Red
    exit 1
}

Write-Host "`n== 6. Cloudflare Tunnel ==" -ForegroundColor Cyan
$tunnelLog = Join-Path $logDir 'cloudflared.log'
$running = Get-Process cloudflared -ErrorAction SilentlyContinue
$tunnel = Get-TunnelUrl $tunnelLog
if ($running -and $tunnel -and (Test-TenantApi $tunnel)) {
    Write-Host "   -- API qua tunnel cu dang hoat dong, dung lai link" -ForegroundColor DarkGray
} else {
    Write-Host "   -- Tao tunnel moi va cho API san sang" -ForegroundColor DarkGray
    if ($running) {
        $running | Stop-Process -Force
        $running | Wait-Process -Timeout 10 -ErrorAction SilentlyContinue
    }
    Start-Process cloudflared -ArgumentList @('tunnel', '--url', $localUrl, '--no-autoupdate') `
        -RedirectStandardError $tunnelLog -RedirectStandardOutput (Join-Path $logDir 'cloudflared.out.log') -WindowStyle Hidden

    $tunnel = $null
    $deadline = (Get-Date).AddSeconds(60)
    while ((Get-Date) -lt $deadline) {
        $candidate = Get-TunnelUrl $tunnelLog
        if ($candidate -and (Test-TenantApi $candidate)) {
            $tunnel = $candidate
            break
        }
        Start-Sleep -Seconds 2
    }
    if (-not $tunnel) {
        Write-Host "   !! API qua tunnel moi chua san sang - xem $tunnelLog" -ForegroundColor Red
        exit 1
    }
}
Write-Host "   OK Tunnel: $tunnel" -ForegroundColor Green

Write-Host "`n== 7. Cap nhat link Vercel ==" -ForegroundColor Cyan
# Tu dong (1 lan bam): luon cap nhat Vercel cho khop link tunnel - chi bo qua neu tunnel van la link
# cu da deploy lan truoc (khong can deploy lai, tiet kiem ~1 phut).
$lastFile = Join-Path $logDir 'vercel-last-tunnel.txt'
$last = if (Test-Path $lastFile) { (Get-Content $lastFile -Raw).Trim() } else { '' }
if ($last -eq $tunnel) {
    Write-Host "   -- Vercel da tro dung link nay tu lan truoc, bo qua" -ForegroundColor DarkGray
} else {
    $api = "$tunnel/api"
    $envArgs = @()
    foreach ($k in 'VITE_API_BASE_URL', 'VITE_REPORTS_API_URL', 'VITE_REPORTS_URL', 'VITE_FORECASTING_API_URL',
                   'VITE_STOCK_RISK_API_URL', 'VITE_ANOMALY_API_URL', 'VITE_CHATBOT_API_URL') {
        $envArgs += @('--build-env', "$k=$api")
    }
    Push-Location (Join-Path $root 'frontend')
    try {
        & npx --yes vercel deploy --prod --yes @envArgs
        if ($LASTEXITCODE -ne 0) {
            Write-Host "   !! Deploy Vercel loi - kiem tra mang / dang nhap: npx vercel login" -ForegroundColor Red
            exit 1
        }
        Set-Content -Path $lastFile -Value $tunnel -Encoding ascii
    } finally {
        Pop-Location
    }
}

Write-Host "`n================ XONG ================" -ForegroundColor Green
Write-Host " Web (Vercel) : https://erpqlkho.vercel.app"
Write-Host " Web (tunnel) : $tunnel"
Write-Host " Eureka       : http://localhost:8761"
Write-Host " Tat het      : scripts\stop-all.bat"
Write-Host " Laptop phai BAT trong luc co nguoi dung."
Write-Host " Ai dang mo san tab web: bam Ctrl+F5 de nhan link moi."
Write-Host "`nCua so nay tu dong sau 60 giay (cac service van chay)..."
Start-Sleep -Seconds 60
