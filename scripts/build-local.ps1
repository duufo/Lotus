# Run after electron-builder --dir. Use -Output release -SetupOnly for the installer.
param([ValidateSet('release-playback-210','release-classic-210','release-press','release-deck','release-karaoke','release','release-wave','release-clean','release-desktop','release-final','release-2.0.0')][string]$Output='release-wave',[switch]$SetupOnly)
$ErrorActionPreference='Stop'
$version=(Get-Content -LiteralPath package.json -Raw -Encoding UTF8 | ConvertFrom-Json).version
Add-Type -AssemblyName System.IO.Compression.FileSystem
$payload=Join-Path $PWD "$Output\payload.zip"
if(Test-Path -LiteralPath $payload){Remove-Item -LiteralPath $payload}
[IO.Compression.ZipFile]::CreateFromDirectory("$pwd\$Output\win-unpacked",$payload)
$zip=[IO.Compression.ZipFile]::OpenRead("$pwd\$Output\payload.zip")
$zip.Entries | Where-Object Name | ForEach-Object FullName | Set-Content $Output\files.txt -Encoding ascii
$zip.Dispose()
function Build-LotusBundle($options) {
& C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:build\icon.ico /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll @options scripts\windows-bundle.cs
if($LASTEXITCODE){throw 'csc'}
}
Build-LotusBundle @('/define:REMOVE',"/resource:$Output\files.txt,files","/out:$Output\Uninstall.exe")
Build-LotusBundle @('/define:SETUP',"/resource:$Output\Uninstall.exe,remove","/resource:$Output\payload.zip,payload","/out:$Output\Lotus Setup $version.exe")
if(!$SetupOnly){ Build-LotusBundle @("/resource:$Output\payload.zip,payload","/out:$Output\Lotus portable $version.exe") }

