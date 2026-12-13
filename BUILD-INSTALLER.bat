@echo off
title Pizza Peddler POS - Installer (.exe) bana rahe hain
cd /d "%~dp0desktop"
echo ==============================================
echo   INSTALLER (.exe) BANA RAHE HAIN
echo   (internet chahiye, pehli baar 5-10 minute lagte hain)
echo ==============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js install nahi hai. nodejs.org se LTS install karein, phir dobara chalayein.
  start "" https://nodejs.org
  pause
  exit /b 1
)

call npm install
if errorlevel 1 (
  echo [X] npm install fail hua. Internet check karein.
  pause
  exit /b 1
)

call npm run dist
if errorlevel 1 (
  echo.
  echo [X] Installer nahi ban paya. Upar ka aakhri error screenshot karke bhej dein.
  pause
  exit /b 1
)

echo.
echo ==============================================
echo   [OK] Installer taiyar hai! "release" folder khul raha hai.
echo   File ka naam: Pizza Peddler POS Setup 1.0.0.exe
echo ==============================================
start "" explorer "%~dp0desktop\release"
pause
