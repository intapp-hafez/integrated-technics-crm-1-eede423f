@echo off
setlocal EnableExtensions

:: 1. Ensure Administrator privileges (needed for IIS config and Scheduled Task)
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo Requesting Administrator privileges...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

:: 2. Locate project root (works whether script is in <root>\server\ or <root>\)
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

if exist "%SCRIPT_DIR%\presales-proxy.mjs" (
    for %%I in ("%SCRIPT_DIR%\..") do set "ROOT=%%~fI"
) else if exist "%SCRIPT_DIR%\server\presales-proxy.mjs" (
    set "ROOT=%SCRIPT_DIR%"
) else (
    echo [ERROR] Could not find server\presales-proxy.mjs.
    echo         Keep this script inside ^<project^>\server\ and run it from there.
    pause
    exit /b 1
)
cd /d "%ROOT%"

echo ==================================================
echo  Int-CRM Presales Offers Proxy Setup (IIS Server)
echo ==================================================
echo Project root: %ROOT%
echo.

:: 2. Check Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js LTS and re-run this script.
    pause
    exit /b 1
)
for /f "delims=" %%v in ('node -v') do set "NODE_VER=%%v"
echo [OK] Node.js %NODE_VER% found.

:: 3. Ensure OFFERS_API_KEY is configured
set "DEFAULT_OFFERS_API_KEY=cq-_1LV_WzAatb5v5kLPYRspzW9AITpSOSPyOC8-e-s"
set "KEY_FILE=%ROOT%\presales-apis\OFFERS_API_KEY.txt"
if exist "%KEY_FILE%" (
    echo [OK] API key file found: presales-apis\OFFERS_API_KEY.txt
) else if defined OFFERS_API_KEY (
    echo [OK] OFFERS_API_KEY environment variable is set.
) else (
    if not exist "%ROOT%\presales-apis" mkdir "%ROOT%\presales-apis"
    > "%KEY_FILE%" echo %DEFAULT_OFFERS_API_KEY%
    echo [OK] Saved API key to presales-apis\OFFERS_API_KEY.txt
)

:: 4. Enable IIS ARR Proxy (required for web.config rewrite to 127.0.0.1:5003)
set "APPCMD=%windir%\System32\inetsrv\appcmd.exe"
if exist "%APPCMD%" (
    "%APPCMD%" set config -section:system.webServer/proxy /enabled:"True" /commit:apphost >nul 2>&1
    if %errorlevel% equ 0 (
        echo [OK] IIS Application Request Routing ^(ARR^) proxy enabled.
    ) else (
        echo [WARN] Could not enable IIS ARR proxy automatically.
        echo        Make sure IIS URL Rewrite and Application Request Routing ^(ARR^) 3.0 are installed,
        echo        then in IIS Manager: Server node -^> Application Request Routing Cache -^> Server Proxy Settings -^> Enable proxy.
    )
) else (
    echo [WARN] IIS appcmd.exe not found ^(%APPCMD%^). Skipping IIS ARR proxy step.
)

:: 5. Register Windows Scheduled Task to run proxy on startup and start it now
set "TASK_NAME=IntCRM-Presales-Proxy"
set "START_BAT=%ROOT%\server\start-presales-proxy.bat"

schtasks /query /tn "%TASK_NAME%" >nul 2>&1
if %errorlevel% equ 0 (
    schtasks /end /tn "%TASK_NAME%" >nul 2>&1
)

schtasks /create /tn "%TASK_NAME%" /tr "\"%START_BAT%\"" /sc ONSTART /ru SYSTEM /rl HIGHEST /f >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Registered startup task "%TASK_NAME%".
    schtasks /run /tn "%TASK_NAME%" >nul 2>&1
    if %errorlevel% equ 0 (
        echo [OK] Started "%TASK_NAME%" in the background.
    ) else (
        echo [WARN] Task created, but failed to start automatically. You can run server\start-presales-proxy.bat manually.
    )
) else (
    echo [WARN] Could not register Scheduled Task. Starting proxy in a new window instead...
    start "IntCRM Presales Proxy" cmd /c "\"%START_BAT%\""
)

:: 6. Verify port 5003 is listening
timeout /t 2 /nobreak >nul
netstat -ano | findstr ":5003 " | findstr "LISTENING" >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Presales proxy is listening on 127.0.0.1:5003.
) else (
    echo [WARN] Port 5003 is not listening yet. Check Task Scheduler ^("%TASK_NAME%"^) or run server\start-presales-proxy.bat to see logs.
)

echo.
echo Setup complete.
echo Next: Make sure the latest dist\ ^(with web.config^) is deployed to your IIS site ^(10.10.12.12:443^).
pause
