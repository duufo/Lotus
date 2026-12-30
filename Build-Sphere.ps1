$ErrorActionPreference='Stop'
if(Test-Path release-sphere/sphere.zip){throw 'Use a clean release-sphere output directory'}
npm.cmd run typecheck
if($LASTEXITCODE){exit 1}
node scripts/test-press-render.cjs
if($LASTEXITCODE){exit 1}
npm.cmd run compile:electron
if($LASTEXITCODE){exit 1}
node_modules\.bin\vite.cmd build --mode press
if($LASTEXITCODE){exit 1}
# dbus-next pulls in the Unix-only usocket addon. Windows uses no native addons.
node_modules\.bin\electron-builder.cmd --win --x64 --dir --config.npmRebuild=false --config.electronDist=node_modules/electron/dist --config.directories.output=release-sphere --config.win.signAndEditExecutable=false
if($LASTEXITCODE){exit 1}
node scripts/stamp.mjs release-sphere/win-unpacked/Lotus.exe
if($LASTEXITCODE){exit 1}
$out='release-sphere'
Copy-Item build/icon.ico "$out\win-unpacked\Lotus-ASCII.ico"
[IO.Compression.ZipFile]::CreateFromDirectory("$pwd\$out\win-unpacked","$pwd\$out\sphere.zip")
$zip=[IO.Compression.ZipFile]::OpenRead("$pwd\$out\sphere.zip")
$zip.Entries | Where-Object Name | ForEach-Object FullName | Set-Content "$out\files.txt" -Encoding ascii
$zip.Dispose()
function Build-LotusInstaller($options){
& C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:build\icon.ico /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll @options scripts\windows-bundle.cs
if($LASTEXITCODE){throw 'csc'}
}
Build-LotusInstaller @('/define:REMOVE',"/resource:$out\files.txt,files","/out:$out\Remove.exe")
Build-LotusInstaller @('/define:SETUP',"/resource:$out\Remove.exe,remove","/resource:$out\sphere.zip,payload","/out:$out\Lotus-Sphere-Setup.exe")
$setup=[Reflection.Assembly]::LoadFile("$pwd\$out\Lotus-Sphere-Setup.exe")
if((Get-FileHash -InputStream $setup.GetManifestResourceStream('payload')).Hash -ne (Get-FileHash "$out\sphere.zip").Hash){throw 'payload mismatch'}
Get-Item "$out\Lotus-Sphere-Setup.exe" | Select-Object Name,Length
