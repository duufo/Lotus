"""Generate the public AUR recipe from a verified Lotus Portable release."""
import argparse
import re
import tarfile
from arch import archive, deps, digest, version, app_id, dest

parser = argparse.ArgumentParser()
parser.add_argument("repository", help="GitHub owner/repository, or --local for an offline test", nargs="?")
parser.add_argument("--local", action="store_true")
args = parser.parse_args()
if args.local:
    if args.repository:
        parser.error("Choose either --local or owner/repository")
    homepage = None
elif args.repository and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[a-zA-Z0-9][a-zA-Z0-9_.-]*", args.repository):
    homepage = "https://github.com/" + args.repository
else:
    parser.error("Provide GitHub owner/repository or --local")

sha = digest(archive)
with tarfile.open(archive, "r|zst") as tar:
    entries = {item.name: item.mode for item in tar}
for name in ("Lotus", "chrome_crashpad_handler", "chrome-sandbox"):
    assert entries["Lotus/" + name] & 0o111, name
for name in ("resources/app.asar", "icon.png", "lotuscloud.desktop", "LICENSE"):
    assert "Lotus/" + name in entries, name

out = dest / ("lotusfun-local" if args.local else "lotusfun")
out.mkdir(parents=True, exist_ok=True)
source = f"{homepage}/releases/download/v{version}/{archive.name}" if homepage else archive.name
fields = {
    "pkgname": "lotusfun",
    "pkgver": version,
    "pkgrel": "1",
    "pkgdesc": "Lotus music player with streaming, playlists and synchronized lyrics",
    "arch": ["x86_64"],
    **({"url": homepage} if homepage else {}),
    "license": ["LicenseRef-Proprietary"],
    "depends": deps,
    "conflicts": ["lotuscloud"],
    "options": ["!strip", "!debug"],
    "source": [source],
    "sha256sums": [sha],
}
lines = []
for key, value in fields.items():
    if isinstance(value, list):
        value = "(" + " ".join(repr(v) for v in value) + ")"
    elif key in ("url", "pkgdesc"):
        value = repr(value)
    lines.append(f"{key}={value}")
body = r"""
package() {
  cd "$srcdir/Lotus"
  install -d "$pkgdir/opt/lotusfun" "$pkgdir/usr/bin"
  cp -a . "$pkgdir/opt/lotusfun/"
  rm -r "$pkgdir/opt/lotusfun/resources/bin"
  rm "$pkgdir/opt/lotusfun/"{start.sh,README-Linux.md}
  ln -s /opt/lotusfun/Lotus "$pkgdir/usr/bin/lotusfun"
  sed -i 's/^Exec=lotuscloud$/Exec=lotusfun/' "$pkgdir/opt/lotusfun/lotuscloud.desktop"
  install -Dm644 "$pkgdir/opt/lotusfun/lotuscloud.desktop" "$pkgdir/usr/share/applications/@ID@.desktop"
  install -Dm644 icon.png "$pkgdir/usr/share/icons/hicolor/192x192/apps/@ID@.png"
  install -Dm644 LICENSE "$pkgdir/usr/share/licenses/lotusfun/Electron"
}
"""
(out / "PKGBUILD").write_text("\n".join(lines)+"\n"+body.replace("@ID@", app_id), "utf8", newline="\n")
info = ["pkgbase = lotusfun"]
for key in ("pkgdesc", "pkgver", "pkgrel", "url", "arch", "license", "depends", "conflicts", "options", "source", "sha256sums"):
    if key in fields:
        value = fields[key]
        for item in value if isinstance(value, list) else [value]:
            info.append(f"\t{key} = {item}")
(out / ".SRCINFO").write_text("\n".join(info)+"\n\npkgname = lotusfun\n", "utf8", newline="\n")
print(out, source, sha)

if args.local:
    from arch import cross, desktop, app
    import hashlib
    import json
    from tempfile import TemporaryDirectory
    from pathlib import Path
    assert json.loads((app.parent/'code/package.json').read_text('utf8'))['version'] == version
    package = out / f'lotusfun-{version}-1-x86_64.pkg.tar.zst'
    with TemporaryDirectory() as work:
        launcher = Path(work)/'lotusfun.desktop'
        launcher.write_text(desktop.read_text('utf8').replace('Exec=lotuscloud','Exec=lotusfun'), 'utf8', newline='\n')
        cross('lotusfun', package, launcher)
    with tarfile.open(package) as t:
        assert t.getmember('usr/bin/lotusfun').linkname == '/opt/lotusfun/Lotus'
        assert t.getmember('opt/lotusfun/Lotus').mode & 0o111
        assert b'Exec=lotusfun' in t.extractfile(f'usr/share/applications/{app_id}.desktop').read()
        metadata = t.extractfile('.PKGINFO').read().decode().splitlines()
        assert 'pkgname = lotusfun' in metadata and 'conflict = lotuscloud' in metadata
        with t.extractfile('opt/lotusfun/resources/app.asar') as f:
            assert hashlib.file_digest(f,'sha256').hexdigest() == digest(app/'resources/app.asar')
    (out/'SHA256SUMS').write_text(digest(package)+'  '+package.name+'\n','utf8',newline='\n')
    print('Verified', package)
