@echo off
title Pizza Peddler POS - Pehli baar setup
cd /d "%~dp0"
echo ==============================================
echo   PIZZA PEDDLER POS - PEHLI BAAR SETUP
echo ==============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js install nahi hai.
  echo     Abhi nodejs.org khul raha hai. "LTS" version download karke install karein,
  echo     phir is SETUP.bat ko dobara double-click karein.
  start "" https://nodejs.org
  echo.
  pause
  exit /b 1
)

if not exist "server\.env" (
  copy ".env.example" "server\.env" >nul
  echo [OK] Settings file bana di ^(server\.env^)
)

echo.
echo [1/2] Zaroori files download ho rahi hain... ^(internet chahiye, 2-5 minute lag sakte hain^)
call npm run install:all
if errorlevel 1 (
  echo.
  echo [X] Install fail hua. Internet check karein.
  echo     Agar "better-sqlite3" ka error hai to Visual Studio Build Tools mein
  echo     "Desktop development with C++" install karke SETUP.bat dobara chalayein.
  pause
  exit /b 1
)

echo.
echo [2/2] Menu aur stock ka starting data bhar rahe hain...
call npm run seed
if errorlevel 1 (
  echo [X] Seed fail hua. Upar likha error dekhein.
  pause
  exit /b 1
)

echo.
echo ==============================================
echo   [OK] SETUP POORA HUA!
echo   Ab roz "START-POS.bat" double-click karein.
echo ==============================================
pause
