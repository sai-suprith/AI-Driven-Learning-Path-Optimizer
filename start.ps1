Write-Host "Starting LearnPath AI Backend (port 5000) and Frontend (port 5173)..." -ForegroundColor Cyan
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; npm start"
Start-Sleep -Seconds 3
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend\frontend1'; npm run dev"
Write-Host "Both servers launched! Open http://localhost:5173 in your browser." -ForegroundColor Green
