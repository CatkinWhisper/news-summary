@echo off
chcp 65001 >nul 2>&1
title News Summary - Generate & Push
color 0A

echo ============================================
echo    News Summary - All-in-One
echo    Pipeline: orz.ai + DeepSeek + HTML
echo    Push: QQ Mail + WeChat
echo ============================================
echo.
echo    Config: C:\Users\Lyra\.workbuddy\scripts\news-config.json
echo ============================================
echo.

cd /d "%~dp0scripts"

echo [1/3] Fetching news + AI analysis...
node generate-news.js
if %errorlevel% neq 0 (
    echo.
    echo [FAIL] News fetch/analysis failed!
    pause
    exit /b 1
)

echo.
echo [2/3] Generating HTML...
node generate-html.js
if %errorlevel% neq 0 (
    echo.
    echo [FAIL] HTML generation failed!
    pause
    exit /b 1
)

echo.
echo [3/3] Pushing...
echo.
echo   [Email] Sending HTML to QQ Mail...

REM Send email first
node send-news.js --email
set EMAIL_RESULT=%errorlevel%

echo.
echo ----------------------------------------
echo   Push to WeChat? (auto-controls window)
echo ----------------------------------------
echo.
echo   1 = Push WeChat
echo   2 = Skip (email only)
echo.
set /p WECHAT_CHOICE="Choose (1/2, default 2): "
if "%WECHAT_CHOICE%"=="" set WECHAT_CHOICE=2

if "%WECHAT_CHOICE%"=="1" (
    echo.
    echo   [WeChat] Starting in 3s... DO NOT move mouse/keyboard!
    timeout /t 3 /nobreak >nul
    node send-news.js --wechat
) else (
    echo.
    echo   [Skip] WeChat push skipped.
)

echo.
echo ============================================
echo    [DONE] All finished!
echo ============================================
echo.
echo Opening folder...
start "" "%~dp0"

echo.
echo Press any key to close...
pause >nul
