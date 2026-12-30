@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
echo ============================================
echo   Lotus - Tauri + Rust - Windows x64
echo ============================================
call npm.cmd run build
if errorlevel 1 exit /b 1
echo.
echo Done. Look into "src-tauri\target\release\bundle\nsis".
pause
