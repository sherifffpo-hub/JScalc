@echo off
rem Lets devices on the same network reach JSDeck through Windows Firewall (port 8787 only).
net session >nul 2>nul
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\firewall.ps1"
pause
