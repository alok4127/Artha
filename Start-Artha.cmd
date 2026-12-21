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
if /i "%~1"=="--build-only" goto build
if /i "%~1"=="--rebuild" goto build
if exist dist\index.html if exist dist\passkeys.mjs goto start
:build
if not exist node_modules\vite\bin\vite.js goto install
if exist node_modules\@simplewebauthn\server\package.json goto compile
:install
call npm.cmd install --no-audit --no-fund
if errorlevel 1 goto failed
:compile
call npm.cmd run build
if errorlevel 1 goto failed
:start
if /i "%~1"=="--build-only" exit /b 0
node server.mjs --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Artha could not start. Check the message above and retry.
pause
exit /b 1
