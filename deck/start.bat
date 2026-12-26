@echo off
title JSDeck
cd /d "%~dp0"
set "NODE=node"
where node >nul 2>nul && goto run
set "NODE=%ProgramFiles%\nodejs\node.exe"
if exist "%NODE%" goto run
echo JSDeck needs Node.js, which is free. It will be installed now from the official Windows package source.
echo Press Ctrl+C to cancel, or
pause
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
if exist "%NODE%" goto run
echo.
echo Node.js was not installed. Get it from https://nodejs.org and run this file again.
pause
exit /b 1
:run
"%NODE%" server.js %*
echo.
echo JSDeck has stopped.
pause
