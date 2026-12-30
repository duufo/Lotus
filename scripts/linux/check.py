"""Check shipped archives, including executable permissions that Windows cannot preserve."""
import gzip, hashlib, tarfile
from arch import dest, archive, package, digest, arch
from extra import app

def check(tar, name):
    member = tar.getmember(name)
    assert member.isfile() and member.mode & 0o111, name
    header = tar.extractfile(member).read(20)
    assert header[:6] == b'\x7fELF\x02\x01' and header[18:] == b'\x3e\0', name

for line in (dest/'SHA256SUMS').read_text('utf8').splitlines():
    sha,name = line.split('  ',1)
    assert digest(dest/name) == sha,name
    print(name,'OK')
assert digest(archive) in (arch/'PKGBUILD').read_text('utf8')
for file,prefix in [(archive,'Lotus/'),(package,'opt/lotuscloud/')]:
    with tarfile.open(file) as tar:
        assert not any(name.lower().endswith(('.exe','.dll','.bat','.cmd','.ico')) for name in tar.getnames())
        check(tar,prefix+'Lotus')
        check(tar,prefix+'chrome_crashpad_handler')
        with tar.extractfile(prefix+'resources/app.asar') as f:
            assert hashlib.file_digest(f,'sha256').hexdigest()==digest(app/'resources/app.asar')
        if file==archive:
            check(tar,prefix+'resources/bin/deno')
            for name in ('resources/bin/yt-dlp','start.sh'):
                assert tar.getmember(prefix+name).mode & 0o111
                assert tar.extractfile(prefix+name).read(2) == b'#!'
        else:
            assert 'arch = x86_64' in tar.extractfile('.PKGINFO').read().decode()
            assert gzip.decompress(tar.extractfile('.MTREE').read()).startswith(b'#mtree')
            assert tar.getmember('usr/bin/lotuscloud').linkname=='/opt/lotuscloud/Lotus'
            assert 'usr/share/applications/com.lotuscloud.desktop.desktop' in tar.getnames()
            assert not any(name.startswith(prefix+'resources/bin/') for name in tar.getnames())
    print('ELF, ASAR, modes and layout OK',file)
