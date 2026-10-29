@echo off
chcp 65001 >nul 2>&1
title News Summary - Push

echo ============================================
echo    News Summary - Push Existing HTML
echo ============================================
echo.

cd /d "%~dp0scripts"

echo   [1] Sending email...
node send-news.js --email
set EMAIL_RESULT=%errorlevel%

echo.
echo ----------------------------------------
echo   Send to WeChat?
echo ----------------------------------------
echo.
echo   1 = Yes (WeChat must be logged in)
echo   2 = Skip
echo.
set /p WECHAT_CHOICE="Choose (1/2, default 2): "
if "%WECHAT_CHOICE%"=="" set WECHAT_CHOICE=2

if "%WECHAT_CHOICE%"=="1" (
    echo.
    echo   [!] WeChat will auto-control the window, do NOT move mouse/keyboard!
    echo   Starting in 3 seconds...
    timeout /t 3 /nobreak >nul
    node send-news.js --wechat
) else (
    echo   [Skip] WeChat push skipped
)

echo.
echo [Done] Push complete!
echo.
pause
