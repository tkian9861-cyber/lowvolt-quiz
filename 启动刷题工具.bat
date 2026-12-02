@echo off
title Low Voltage Electrician Quiz - Local Server
cd /d "%~dp0"

echo.
echo   Low Voltage Electrician Quiz
echo   ----------------------------
echo   Starting local server...
echo   Keep this window open. Closing it stops the server.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"

if errorlevel 1 pause
