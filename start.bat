@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js not found. Install Node 18+ from https://nodejs.org & pause & exit /b 1)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server.js
