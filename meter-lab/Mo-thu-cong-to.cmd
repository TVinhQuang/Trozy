@echo off
setlocal
pushd "%~dp0" || exit /b 1
node server.mjs --open
if errorlevel 1 (
  echo.
  echo Kiem tra Node.js 24 va thu muc node_modules cua Trozy.
  pause
)
popd
endlocal
