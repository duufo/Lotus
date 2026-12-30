@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$exe=Join-Path (Get-Location) 'src-tauri\target\debug\lotus.exe'; if(Get-Process lotus -ErrorAction SilentlyContinue | Where-Object Path -eq $exe){exit 0}; $server=Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue; if($server -and (Test-Path $exe)){ $node=Get-CimInstance Win32_Process -Filter ('ProcessId='+$server[0].OwningProcess); if($node.CommandLine.Contains((Join-Path (Get-Location) 'node_modules')) -and $node.CommandLine.Contains('vite.js')){Start-Process -FilePath $exe -WorkingDirectory (Resolve-Path src-tauri) -WindowStyle Hidden; exit 0} };exit 1"
if not errorlevel 1 exit /b 0
call npm run tauri -- dev --config src-tauri/preview.conf.json --no-watch
