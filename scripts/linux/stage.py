"""Assemble the official x64 runtime with a clean, JS-only Linux dependency tree."""
from pathlib import Path
import hashlib, json, os, shutil, subprocess, zipfile

root = Path(__file__).resolve().parents[2]
os.chdir(root)
work = Path('.linux-build')
work.mkdir(exist_ok=True)
app, code = work/'Lotus', work/'code'
for directory in (app,code):
    if directory.exists():
        shutil.rmtree(directory)
    directory.mkdir()
electron = Path('node_modules/electron')
version = json.loads((electron/'package.json').read_text())['version']
filename = f'electron-v{version}-linux-x64.zip'
expected = json.loads((electron/'checksums.json').read_text())[filename]
archive = work/'electron.zip'
if not archive.exists() or hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
    subprocess.run(['curl','-fL','--retry','3','-o',archive,
                    f'https://github.com/electron/electron/releases/download/v{version}/{filename}'],check=True)
if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
    raise ValueError('Electron checksum mismatch')
with zipfile.ZipFile(archive) as z:
    z.extractall(app)
(app/'electron').rename(app/'Lotus')
(app/'resources/default_app.asar').unlink()
with (app/'Lotus').open('rb') as f:
    data = f.read(20)
    if data[:5] != b'\x7fELF\x02' or data[18:] != b'\x3e\x00':
        raise ValueError('Expected x86_64 ELF')
for name in ['Lotus','chrome-sandbox','chrome_crashpad_handler']:
    (app/name).chmod(0o755)
for name in ('package.json','package-lock.json'):
    shutil.copy(name,code)
npm = 'npm.cmd' if os.name=='nt' else 'npm'
subprocess.run([npm,'ci','--os=linux','--cpu=x64','--omit=dev','--omit=optional',
                '--ignore-scripts','--no-audit','--no-fund','--no-bin-links'],cwd=code,check=True)
(code/'package-lock.json').unlink()
(code/'node_modules/.package-lock.json').unlink(missing_ok=True)
pkg = json.loads(Path('package.json').read_text('utf8'))
manifest = {k:pkg[k] for k in ['name','version','main','type','author','dependencies']}
manifest['productName'] = pkg['build']['productName']
(code/'package.json').write_text(json.dumps(manifest),encoding='utf8')
for name in ['dist','dist-electron']:
    shutil.copytree(name,code/name)
(code/'build').mkdir()
shutil.copy('build/lotus.png',code/'build')
shutil.copy('build/lotus.png',app/'icon.png')
shutil.copy('scripts/linux/lotuscloud.desktop',app/'lotuscloud.desktop')
for file in code.rglob('*'):
    if file.suffix.lower() in {'.node','.exe','.dll','.bat','.cmd','.ico'}:
        raise ValueError(file)
subprocess.run(['node','node_modules/@electron/asar/bin/asar.js','pack',code,app/'resources/app.asar'],check=True)
print('Verified Electron',version,expected)
