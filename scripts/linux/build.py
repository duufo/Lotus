import hashlib, subprocess, sys
from extra import dest, scripts, version, windows

def run(name,*args):
    subprocess.run([sys.executable,'-X','utf8',scripts/name,*args],check=True)

def docs():
    for src,out in [('portable','Portable'),('cachyos','CachyOS-Arch')]:
        folder = dest/out
        folder.mkdir(parents=True,exist_ok=True)
        text = (scripts/(src+'.md')).read_text('utf8').replace('@VERSION@',version)
        (folder/'INSTALL-RU.md').write_text(text,'utf8',newline='\n')
        if src=='cachyos':
            (dest/'INSTALL-CACHYOS-RU.md').write_text(text,'utf8',newline='\n')
    (dest/'README-LINUX-RU.md').write_text((scripts/'README.md').read_text('utf8'),'utf8',newline='\n')

def report():
    hashes, rows = [],[]
    for file in sorted(dest.glob('*/*')):
        if file.suffix not in ('.zst','.AppImage','.rpm','.deb','.flatpak') or version not in file.name:
            continue
        if not file.stat().st_size:
            raise ValueError(file)
        with file.open('rb') as f:
            sha = hashlib.file_digest(f,'sha256').hexdigest()
        hashes.append(sha+'  '+file.relative_to(dest).as_posix())
        rows.append(f'| {file.resolve()} | {file.stat().st_size} | {sha} |')
    (dest/'SHA256SUMS').write_text('\n'.join(hashes)+'\n','utf8',newline='\n')
    text = f'# Lotus {version} · Linux x86_64\n\n| Файл | Байт | SHA256 |\n|---|---:|---|\n'+'\n'.join(rows)
    text += '\n\nПроверяйте файлы из корня release-linux командой `sha256sum -c SHA256SUMS`. Наличие файла не подтверждает запуск на целевой ОС.\n'
    (dest/'BUILD-REPORT.md').write_text(text,'utf8',newline='\n')

target = sys.argv[1]
if target != 'report':
    run('stage.py')
docs()
if target in ('arch','portable','all'):
    run('arch.py',target)
if target in ('deb','rpm','appimage','flatpak','all'):
    run('extra.py',target)
report()
