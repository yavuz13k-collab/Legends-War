@echo off
setlocal
cd /d "%~dp0"
title Legend Wars - Friends Server

echo ==========================================
echo       LEGEND WARS - PLAY WITH FRIENDS
echo ==========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is not installed or is not on PATH.
  echo Install Node.js LTS, then run this file again.
  pause
  exit /b 1
)

set "CLOUDFLARED=%~dp0cloudflared.exe"
if not exist "%CLOUDFLARED%" (
  where cloudflared.exe >nul 2>&1
  if errorlevel 1 (
    echo cloudflared.exe was not found.
    echo Download the Windows 64-bit executable from:
    echo https://developers.cloudflare.com/tunnel/downloads/
    echo Rename it to cloudflared.exe and put it beside this BAT file.
    pause
    exit /b 1
  )
  set "CLOUDFLARED=cloudflared.exe"
)

if not exist "%~dp0node_modules\express" (
  echo Installing game dependencies...
  call npm install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
)

echo Starting the game server on port 3000...
start "Legend Wars Game Server" cmd /k "cd /d ""%~dp0"" && npm start"

echo Waiting for the local game server...
timeout /t 5 /nobreak >nul

echo.
echo Starting the public friend link...
echo When a trycloudflare.com URL appears, copy it and send it privately.
echo Keep BOTH windows open while your friends are playing.
echo Press CTRL+C in this window to stop the public link.
echo.
"%CLOUDFLARED%" tunnel --url http://localhost:3000

echo.
echo The public link has stopped. Close the game server window too.
pause
