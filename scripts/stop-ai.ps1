# Tat 5 AI service bat boi start-ai.ps1 (giet tien trinh uvicorn trong WSL theo tung cong).
foreach ($port in 8001, 8002, 8003, 8004, 8005) {
    wsl -e bash -lc "fuser -k ${port}/tcp 2>/dev/null"
}
Write-Host "Da tat 5 AI service." -ForegroundColor Green
