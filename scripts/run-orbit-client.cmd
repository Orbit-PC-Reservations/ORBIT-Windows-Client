@echo off
setlocal
cd /d "%~dp0.."
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or newer is required.
  pause
  exit /b 1
)
node --use-system-ca --version >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.15 or newer is required.
  pause
  exit /b 1
)
node --use-system-ca src\index.js
if errorlevel 1 pause
