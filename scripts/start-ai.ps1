# Bat 5 AI service (forecasting/stock-risk/anomaly-detection/chatbot/reports) trong WSL, dung
# venv co san o ai-services/.venv (venv Linux - khong chay duoc tren PowerShell Windows truc tiep).
# Chi can chay file nay 1 lan sau khi da `cd backend` + `./mvnw.cmd spring-boot:run` va
# `cd frontend` + `npm run dev` nhu binh thuong - KHONG can Eureka/API Gateway/Docker MySQL o day,
# Frontend goi thang vao cac port AI nay (xem frontend/src/api/aiClient.js, reportsClient.js).
#
# Chay: powershell -ExecutionPolicy Bypass -File scripts\start-ai.ps1
# Tat: scripts\stop-ai.ps1 (hoac tat ca so Windows Terminal/WSL dang chay WSL)

$services = @(
    @{ name = 'forecasting';        port = 8001 },
    @{ name = 'stock-risk';         port = 8002 },
    @{ name = 'anomaly-detection';  port = 8003 },
    @{ name = 'chatbot';            port = 8004 },
    @{ name = 'reports';            port = 8005 }
)

function Test-Port($port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

$toStart = @()
foreach ($s in $services) {
    if (Test-Port $s.port) {
        Write-Host "   -- $($s.name) dang chay san (cong $($s.port)), bo qua" -ForegroundColor DarkGray
    } else {
        $toStart += $s.name
    }
}

if ($toStart.Count -eq 0) {
    Write-Host "Ca 5 AI service da chay san, khong can lam gi them." -ForegroundColor Green
    exit 0
}

Write-Host "Dang bat: $($toStart -join ', ')" -ForegroundColor Cyan

$portMap = @{ 'forecasting'=8001; 'stock-risk'=8002; 'anomaly-detection'=8003; 'chatbot'=8004; 'reports'=8005 }
# QUAN TRONG: "source" phai chay o foreground (khong dung & ngay sau no) de PATH (venv) duoc ap
# dung cho shell cha - neu nhet chung "source ... && nohup ... &" thi ca cum do bi chay trong 1
# subshell rieng (background), cac lenh nohup PHIA SAU (& rieng) lai fork tu shell cha von CHUA
# duoc activate venv -> loi "nohup: failed to run command uvicorn: No such file or directory".
$launchCmds = ($toStart | ForEach-Object {
    "nohup uvicorn main:app --app-dir $_ --port $($portMap[$_]) > /tmp/ai_$_.log 2>&1 &"
}) -join ' '
$cmd = "cd /mnt/c/Users/HAO/Documents/doantotnghiep/ai-services; source .venv/bin/activate; $launchCmds sleep 1; echo da-khoi-dong"

wsl -e bash -lc $cmd

# Mot so service (forecasting, chatbot) load thu vien nang nen co the mat >12s de bind cong -
# thay vi doi co dinh 1 lan, poll toi da 30s va thoat som ngay khi het "CHUA LEN".
Write-Host "`nDang cho cac service khoi dong (toi da 30s)..." -ForegroundColor Cyan
$pending = $toStart.Clone()
$portMapAll = @{ 'forecasting'=8001; 'stock-risk'=8002; 'anomaly-detection'=8003; 'chatbot'=8004; 'reports'=8005 }
$elapsed = 0
while ($pending.Count -gt 0 -and $elapsed -lt 30) {
    Start-Sleep -Seconds 2
    $elapsed += 2
    $pending = @($pending | Where-Object { -not (Test-Port $portMapAll[$_]) })
}

Write-Host "`nKiem tra lai:" -ForegroundColor Cyan
foreach ($s in $services) {
    $up = Test-Port $s.port
    $color = if ($up) { 'Green' } else { 'Red' }
    $mark = if ($up) { 'OK' } else { 'CHUA LEN' }
    Write-Host "   $mark  $($s.name) (cong $($s.port))" -ForegroundColor $color
}
Write-Host "`nNeu co service 'CHUA LEN', xem log: wsl cat /tmp/ai_<ten-service>.log" -ForegroundColor DarkGray
