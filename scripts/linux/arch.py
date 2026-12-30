"""Produce a portable tarball and Arch package. Prefer makepkg when available."""
from extra import app, files, dest, version, desktop, app_id, media_tools
import gzip, hashlib, io, os, shutil, subprocess, sys, tarfile, time

arch = dest/'CachyOS-Arch'
portable = dest/'Portable'
archive = portable/f'Lotus-{version}-linux-x86_64.tar.zst'
package = arch/f'lotuscloud-{version}-1-x86_64.pkg.tar.zst'
deps = 'gtk3 nss alsa-lib libxss libxtst mesa libdrm libxkbcommon libnotify libsecret libcups xdg-utils yt-dlp deno'.split()
desc = 'Lotus desktop music player'
now = int(time.time())

def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def put(tar, name, data, mode=0o644):
    ent = tarfile.TarInfo(name)
    ent.mode, ent.mtime = mode, now
    if isinstance(data,bytes):
        ent.size = len(data)
        tar.addfile(ent,io.BytesIO(data))
    else:
        ent.size = data.stat().st_size
        with data.open('rb') as f:
            tar.addfile(ent,f)

def bundle():
    media_tools()
    portable.mkdir(parents=True,exist_ok=True)
    with tarfile.open(archive,'w:zst',format=tarfile.GNU_FORMAT) as tar:
        for path,name,mode in files():
            put(tar,'Lotus/'+name,path,mode)
        put(tar,'Lotus/start.sh',b'#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nexec ./Lotus "$@"\n',0o755)
        put(tar,'Lotus/README-Linux.md',portable/'INSTALL-RU.md')

def recipes():
    arch.mkdir(parents=True,exist_ok=True)
    sha = digest(archive)
    pkg = f"""pkgname=lotuscloud
pkgver={version}
pkgrel=1
pkgdesc='{desc}'
arch=(x86_64)
license=(LicenseRef-Proprietary)
depends=({' '.join(deps)})
options=(!strip !debug)
source=('{archive.name}')
sha256sums=('{sha}')

build() {{
  test -x Lotus/Lotus
  test -s Lotus/resources/app.asar
}}

package() {{
  install -d "$pkgdir/opt/lotuscloud" "$pkgdir/usr/bin"
  cp -a Lotus/. "$pkgdir/opt/lotuscloud/"
  rm -r "$pkgdir/opt/lotuscloud/resources/bin"
  rm "$pkgdir/opt/lotuscloud/"{{start.sh,README-Linux.md}}
  ln -s /opt/lotuscloud/Lotus "$pkgdir/usr/bin/lotuscloud"
  install -Dm644 Lotus/lotuscloud.desktop "$pkgdir/usr/share/applications/{app_id}.desktop"
  install -Dm644 Lotus/icon.png "$pkgdir/usr/share/icons/hicolor/192x192/apps/{app_id}.png"
  install -Dm644 Lotus/LICENSE "$pkgdir/usr/share/licenses/lotuscloud/Electron"
}}
"""
    (arch/'PKGBUILD').write_text(pkg,encoding='utf8',newline='\n')
    info = ['pkgbase = lotuscloud',f'pkgdesc = {desc}',f'pkgver = {version}','pkgrel = 1','arch = x86_64',
            'license = LicenseRef-Proprietary',*['depends = '+d for d in deps],'options = !strip','options = !debug',
            'source = '+archive.name,'sha256sums = '+sha]
    (arch/'.SRCINFO').write_text('\n\t'.join(info)+'\n\npkgname = lotuscloud\n',newline='\n')

def cross(name='lotuscloud', output=package, launcher=desktop):
    # ALPM archive metadata and mtree are generated from the same file manifest.
    entries = [(f'opt/{name}/'+item, launcher if item=='lotuscloud.desktop' else path, mode)
               for path,item,mode in files() if not item.startswith('resources/bin/')]
    entries.extend([('usr/share/applications/'+app_id+'.desktop',launcher,0o644),
        ('usr/share/icons/hicolor/192x192/apps/'+app_id+'.png',app/'icon.png',0o644),
        (f'usr/share/licenses/{name}/Electron',app/'LICENSE',0o644)])
    info = [f'pkgname = {name}',f'pkgbase = {name}',f'pkgver = {version}-1',f'pkgdesc = {desc}',
            f'builddate = {now}','packager = Lotus <lotus@localhost>',
            'size = '+str(sum(p.stat().st_size for _,p,_ in entries)), 'arch = x86_64',
            'license = LicenseRef-Proprietary',*['depend = '+d for d in deps]]
    if name == 'lotusfun':
        info.append('conflict = lotuscloud')
    metadata = ('\n'.join(info)+'\n').encode()
    tree = ['#mtree','/set type=file uid=0 gid=0 mode=644',
            f'./.PKGINFO time={now}.0 size={len(metadata)} sha256digest={hashlib.sha256(metadata).hexdigest()}']
    link = tarfile.TarInfo(f'usr/bin/{name}')
    link.type,link.linkname,link.mode,link.mtime = tarfile.SYMTYPE,f'/opt/{name}/Lotus',0o777,now
    dirs = {'usr/bin'}
    for name,p,mode in entries:
        while '/' in name:
            name = name.rsplit('/',1)[0]
            dirs.add(name)
    for name in sorted(dirs):
        tree.append(f'./{name} type=dir mode=755 time={now}.0')
    tree.append(f'./{link.name} type=link link={link.linkname} mode=777 time={now}.0')
    for name,p,mode in entries:
        tree.append(f'./{name} mode={mode:o} time={now}.0 size={p.stat().st_size} sha256digest={digest(p)}')
    with tarfile.open(output,'w:zst',format=tarfile.GNU_FORMAT) as tar:
        put(tar,'.PKGINFO',metadata)
        put(tar,'.MTREE',gzip.compress(('\n'.join(tree)+'\n').encode()))
        for name in sorted(dirs):
            ent = tarfile.TarInfo(name)
            ent.type,ent.mode,ent.mtime = tarfile.DIRTYPE,0o755,now
            tar.addfile(ent)
        tar.addfile(link)
        for name,p,mode in entries:
            put(tar,name,p,mode)

if __name__ == '__main__':
    bundle()
    if sys.argv[1] != 'portable':
        recipes()
        if shutil.which('makepkg'):
            subprocess.run(['makepkg','-f','--nodeps'],cwd=arch,check=True,
                           env={**os.environ,'SRCDEST':str(portable.resolve()),
                                'BUILDDIR':str(app.parent.resolve()/'makepkg')})
            (arch/'.SRCINFO').write_bytes(subprocess.check_output(['makepkg','--printsrcinfo'],cwd=arch))
        else:
            cross()
