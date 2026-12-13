@echo off
title Pizza Peddler POS - Server chal raha hai (ISE BAND MAT KAREIN)
cd /d "%~dp0"

if not exist "node_modules" (
  echo Pehle SETUP.bat chalana hoga.
  pause
  exit /b 1
)
if not exist "server\node_modules" (
  echo Pehle SETUP.bat chalana hoga.
  pause
  exit /b 1
)
if not exist "server\.env" copy ".env.example" "server\.env" >nul
if not exist "data\pos.db" call npm run seed

echo Aaj ka data backup ho raha hai...
call npm run backup

echo.
echo ==============================================
echo   POS chalu ho raha hai... browser apne aap khulega.
echo   Ye kaali window POS chalne tak khuli rakhein.
echo   Band karne ke liye: is window ko close karein.
echo ==============================================
echo.

start "" /min cmd /c "timeout /t 8 /nobreak >nul & call scripts\open-browser.bat"
call npm run dev
pause
