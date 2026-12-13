@echo off
rem Chrome mile to app-window mein kholta hai (address bar ke bina), warna default browser.
reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>nul
if %errorlevel%==0 (
  start "" chrome --app=http://localhost:4000
) else (
  start "" http://localhost:4000
)
