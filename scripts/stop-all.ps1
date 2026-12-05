# Tat toan bo he thong da bat bang start-all (khong tat MySQL Docker - du lieu van giu).
#   Chay: bam dup scripts\stop-all.bat
$ports = [ordered]@{
    'Frontend' = 5173; 'API Gateway' = 8000; 'Backend' = 8080; 'Eureka' = 8761
    'AI Forecasting' = 8001; 'AI Stock-risk' = 8002; 'AI Anomaly' = 8003; 'AI Chatbot' = 8004; 'Report API' = 8005
}
foreach ($name in $ports.Keys) {
    $conns = Get-NetTCPConnection -LocalPort $ports[$name] -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) { Write-Host "-- $name khong chay" -ForegroundColor DarkGray; continue }
    foreach ($procId in ($conns.OwningProcess | Select-Object -Unique)) {
        # Tat ca tien trinh cha (vd Maven chay Backend, java.exe launcher) de khong bi tu bat lai.
        $parent = (Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -ErrorAction SilentlyContinue).ParentProcessId
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        $p = Get-CimInstance Win32_Process -Filter "ProcessId=$parent" -ErrorAction SilentlyContinue
        if ($p -and ($p.Name -match 'java|node')) { Stop-Process -Id $parent -Force -ErrorAction SilentlyContinue }
    }
    Write-Host "OK Da tat $name" -ForegroundColor Green
}
Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Write-Host "OK Da tat Cloudflare Tunnel" -ForegroundColor Green
Write-Host "`nMySQL (Docker) van chay. Muon tat han: docker compose stop"
Read-Host "Bam Enter de dong"
