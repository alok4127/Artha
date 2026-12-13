@echo off
setlocal
cd /d "%~dp0"
node -e "if(Number(process.versions.node.split('.')[0])<24)process.exit(1)"
if errorlevel 1 (
  echo Install Node.js 24 or later to open Artha.
  pause
  exit /b 1
)
set "ARTHA_ORIGIN="
set "PORT=5199"
if not exist dist\index.html (
  if not exist node_modules\vite\bin\vite.js call npm.cmd install
  call npm.cmd run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node server.mjs --open
if errorlevel 1 pause
