@echo off
title Pizza Peddler POS - Backup
cd /d "%~dp0"
call npm run backup
echo.
echo Backup "backups" folder mein save hua. Is folder ko pen drive ya Google Drive mein bhi copy kar lein.
start "" explorer "%~dp0backups"
pause
