@echo off
setlocal
cd /d "%~dp0.."

if not defined PORT set PORT=5003
if not defined PRESALES_BASE_URL set PRESALES_BASE_URL=https://10.10.12.12:5002

:loop
echo Starting Presales Offers Proxy on port %PORT% -^> %PRESALES_BASE_URL%
node server\presales-proxy.mjs
echo Proxy exited with code %ERRORLEVEL%. Restarting in 3 seconds...
timeout /t 3 /nobreak >nul
goto loop
