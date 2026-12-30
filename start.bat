@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
echo ============================================
echo   Lotus - Tauri + Rust - dev mode
echo ============================================
call npm.cmd run tauri:dev
pause
