"""Package an unpacked Linux Electron distribution on x64 Linux or Windows."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import urllib.request
import zipfile

os.chdir(Path(__file__).resolve().parents[2])
version = json.loads(Path("package.json").read_text("utf8"))["version"]
app_id = "com.lotuscloud.desktop"
scripts = Path("scripts/linux")
stage = Path(".linux-build")
app = stage / "Lotus"
tools = Path(".linux-tools")
tools.mkdir(exist_ok=True)
windows = os.name == "nt"
desktop = scripts / "lotuscloud.desktop"
dest = Path("release-linux")


def verified(name, url, sha):
    path = tools / name
    if not path.exists():
        data = urllib.request.urlopen(url, timeout=120).read()
        if hashlib.sha256(data).hexdigest() != sha:
            raise ValueError(f"Unexpected SHA256 for {url}")
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f"Unexpected SHA256 in {path}")
    return path


def media_tools():
    yt = verified("yt-dlp", "https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp",
                  "64dc23fcd1838b1c085d20b4e60c63add7d8847f93348f58f28dc91ddf9a07cf")
    deno = verified("deno.zip", "https://github.com/denoland/deno/releases/download/v2.9.9/deno-x86_64-unknown-linux-gnu.zip",
                    "96d071a7efe3104f3aab665ea4cfd7be8268a9b0e1ecdb4648b0108da91dd909")
    folder = app / "resources/bin"
    folder.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(yt, folder / "yt-dlp")
    with zipfile.ZipFile(deno) as archive:
        archive.extract("deno", folder)
    for name in ("deno", "yt-dlp"):
        (folder / name).chmod(0o755)
    for license_name in ("extra-ytdlp.LICENSE", "extra-deno.LICENSE"):
        shutil.copyfile(scripts / license_name, folder / license_name)


def nfpm():
    url = "https://github.com/goreleaser/nfpm/releases/download/v2.49.2/nfpm_2.49.2_"
    if windows:
        archive = verified("nfpm.zip", url + "Windows_x86_64.zip",
                           "bff0281ea31e9606b203809750309073b7a721bac09e6d866b9b917125c73aa0")
        with zipfile.ZipFile(archive) as z:
            binary = z.read("nfpm.exe")
    else:
        archive = verified("nfpm.tar.gz", url + "Linux_x86_64.tar.gz",
                           "494554fc9105c0bcea5c5e8e6cb9b4ac155ff5b22f27501c9e9e8d8803ca1c15")
        with tarfile.open(archive) as t:
            binary = t.extractfile("nfpm").read()
    exe = tools / ("nfpm.exe" if windows else "nfpm-linux")
    exe.write_bytes(binary)
    exe.chmod(0o755)
    return exe


def files():
    for path in sorted(app.rglob("*")):
        if path.is_file():
            name = path.relative_to(app).as_posix()
            executable = path.name in ("Lotus", "chrome_crashpad_handler", "chrome-sandbox",
                                       "yt-dlp", "deno", "ffmpeg", "ffprobe") or path.suffix == ".sh"
            yield path, name, 0o755 if executable else 0o644


def native(fmt):
    deb = fmt == "deb"
    output = dest / ("Debian-Ubuntu" if deb else "Fedora")
    output.mkdir(parents=True, exist_ok=True)
    package = output / (f"lotuscloud_{version}_amd64.deb" if deb else f"lotuscloud-{version}-1.x86_64.rpm")
    depends = (["libgtk-3-0 | libgtk-3-0t64", "libasound2 | libasound2t64",
                "libnss3", "libxss1", "libxtst6", "libgbm1", "libdrm2", "libxkbcommon0",
                "libnotify4", "libsecret-1-0", "libdbus-1-3", "xdg-utils", "yt-dlp"]
               if deb else [f"lib{name}.so.{abi}()(64bit)" for name, abi in
                            [("gtk-3", 0), ("asound", 2), ("Xss", 1), ("Xtst", 6), ("gbm", 1),
                             ("drm", 2), ("xkbcommon", 0), ("notify", 4), ("secret-1", 0),
                             ("dbus-1", 3)]] + ["libnss3.so()(64bit)", "xdg-utils", "yt-dlp"])
    contents = [{"type": "symlink", "src": "/opt/lotuscloud/Lotus", "dst": "/usr/bin/lotuscloud"}]
    for path, name, mode in files():
        if name.startswith("resources/bin/") and path.name in ("yt-dlp", "deno", "extra-ytdlp.LICENSE", "extra-deno.LICENSE"):
            continue
        if name == "chrome-sandbox":
            mode = 0o4755
        contents.append({"src": path.as_posix(), "dst": f"/opt/lotuscloud/{name}",
                         "file_info": {"mode": mode}})
    contents.extend([
        {"src": desktop.as_posix(), "dst": f"/usr/share/applications/{app_id}.desktop", "file_info": {"mode": 420}},
        {"src": (app / "icon.png").as_posix(),
         "dst": f"/usr/share/icons/hicolor/192x192/apps/{app_id}.png", "file_info": {"mode": 420}},
    ])
    config = {"name": "lotuscloud", "version": version, "arch": "amd64", "platform": "linux",
              "maintainer": "Lotus", "description": "Lotus desktop music player",
              "license": "Proprietary", "section": "sound", "priority": "optional",
              "depends": depends, "contents": contents, "disable_globbing": True,
              "deb": {"compression": "gzip"}, "rpm": {"compression": "gzip"}}
    if not deb:
        config["release"] = "1"
    spec = stage / f"{fmt}.yaml"
    spec.write_text(json.dumps(config, indent=2), encoding="utf8")
    subprocess.run([nfpm(), "package", "--config", spec, "--packager", fmt, "--target", package], check=True)
    cmd = f"sudo apt install ./{package.name}" if deb else f"sudo dnf install ./{package.name}\n# openSUSE\nsudo zypper install ./{package.name}"
    remove = "sudo apt remove lotuscloud" if deb else "sudo dnf remove lotuscloud  # openSUSE — sudo zypper remove lotuscloud"
    (output / "INSTALL-RU.md").write_text(
        f"# Lotus {version} · x86_64\n\nУстановка и обновление из каталога пакета\n\n```sh\n{cmd}\n```\n\n"
        f"Запуск из меню или командой `lotuscloud`. Для YouTube нужен свежий yt-dlp с поддержкой EJS и Deno в PATH. "
        f"Если пакет yt-dlp отсутствует в репозиториях, установка не пройдёт.\n\nУдаление\n\n```sh\n{remove}\n```\n", "utf8")


def sqfstar():
    if not windows:
        return "sqfstar"
    # Windows cross-build only, using Python 3.14 tar.zst support.
    exe = tools / "usr/bin/sqfstar.exe"
    if exe.exists():
        return exe
    packages = {
        "gcc-libs-16.2.0-1-x86_64.pkg.tar.zst": "50e1bbbb1b4186ba1ed8c08cdbb5c0a8c2343e4b5747bace24273e26fb148471",
        "liblz4-1.11.1-1-x86_64.pkg.tar.zst": "b35db1392281429746698daaee05934d3eaa437a585f723b1723bca409189742",
        "liblzma-5.8.5-1-x86_64.pkg.tar.zst": "943413b5329ec4d3e18a936f13ca0d88c06e30f1177bf5d9007cdd396d169d98",
        "liblzo2-2.10-3-x86_64.pkg.tar.zst": "5881251a3b73ebf7a6b2491e092bafbd62a44925d538d69d0776903d26119794",
        "libzstd-1.6.0-1-x86_64.pkg.tar.zst": "a07c65034dccb9a3d6ce86910b540ce90e68c1f4d66a07258ea72b9409b520c6",
        "msys2-runtime-3.6.12-1-x86_64.pkg.tar.zst": "c0dbaa624e29be6d08cf5c65609dca6c749431109e4572bf446a3ca9b4c4fd7c",
        "squashfs-tools-4.7.5-1-x86_64.pkg.tar.zst": "e80c0303eb74d95318e3fdbe084403ead2d7141aee31c744ca24bb24a0f61fc7",
        "zlib-1.4-1-x86_64.pkg.tar.zst": "bafd3abf8b773ec28b6571d465a53a4e7afed4824cc1eec52f3bfbd6fa556ab9"
    }
    for name, digest in packages.items():
        archive = verified(name, "https://repo.msys2.org/msys/x86_64/" + name, digest)
        with tarfile.open(archive) as tf:
            for entry in tf:
                if entry.isfile() and entry.name.startswith("usr/bin/") and (
                        entry.name.endswith(".dll") or entry.name.endswith("/sqfstar.exe")):
                    tf.extract(entry, path=tools, filter="data")
    return exe


def appimage():
    media_tools()
    runtime = verified("runtime", "https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-x86_64",
                       "617aa77314d57c8b8e4fae9c3f0b35af7b30d5529cb69e98f64f92510ed98a46")
    output = dest / "AppImage"
    output.mkdir(parents=True, exist_ok=True)
    package = output / f"Lotus-{version}-x86_64.AppImage"
    image = stage / "Lotus.squashfs"
    mk = sqfstar()
    image.unlink(missing_ok=True)
    archive = stage / "AppDir.tar"
    with tarfile.open(archive, mode="w", format=tarfile.GNU_FORMAT) as tar:
        def add(name, source, mode=0o644):
            entry = tarfile.TarInfo(name)
            entry.mode = mode
            if isinstance(source, Path):
                entry.size = source.stat().st_size
                with source.open("rb") as stream:
                    tar.addfile(entry, stream)
            else:
                entry.size = len(source)
                tar.addfile(entry, io.BytesIO(source))
        add("AppRun", b'#!/bin/sh\nexec "$APPDIR/Lotus" "$@"\n', 0o755)
        add(f"{app_id}.desktop", desktop.read_text("utf8").replace("Exec=lotuscloud", "Exec=AppRun").encode())
        add(f"{app_id}.png", app / "icon.png")
        add(".DirIcon", app / "icon.png")
        add("LICENSE.AppImage", scripts / "extra-runtime.LICENSE")
        for path, name, mode in files():
            if name != 'lotuscloud.desktop':
                add(name, path, mode)
    try:
        with archive.open("rb") as stream:
            subprocess.run([mk, "-all-root", "-root-mode", "0755", "-comp", "gzip",
                            "-no-progress", image.as_posix()], stdin=stream, check=True)
    finally:
        archive.unlink()
    with package.open("wb") as out, image.open("rb") as data:
        if data.read(4) != b"hsqs":
            raise ValueError("Invalid SquashFS")
        data.seek(0)
        out.write(runtime.read_bytes())
        shutil.copyfileobj(data, out)
    package.chmod(0o755)
    (output / "INSTALL-RU.md").write_text(
        f"# Lotus {version} · x86_64\n\nНужны GTK 3, NSS, ALSA, libgbm, для встроенного yt-dlp нужен Python 3.10+.\n\n"
        f"```sh\nchmod +x {package.name}\n./{package.name}\n```\n\n"
        f"Без FUSE запустите `./{package.name} --appimage-extract-and-run`. "
        "Нужны доступные пользовательские пространства имён Linux. Для обновления закройте Lotus и замените файл.\n", "utf8")


def flatpak():
    if windows:
        raise RuntimeError("Flatpak requires Linux and flatpak-builder")
    media_tools()
    output = dest / "Flatpak"
    output.mkdir(parents=True, exist_ok=True)
    package = output / f"Lotus-{version}-x86_64.flatpak"
    repo = stage / "flatpak-repo"
    subprocess.run(["flatpak-builder", "--force-clean", "--user", "--install-deps-from=flathub",
                    f"--repo={repo}", stage / "flatpak-app", scripts / "extra-flatpak.yml"], check=True)
    subprocess.run(["flatpak", "build-bundle", repo, package, app_id, "master"], check=True)
    (output / "INSTALL-RU.md").write_text(
        f"# Lotus {version} · x86_64\n\nПодключите Flathub для среды Freedesktop 26.08.\n\n"
        f"```sh\nflatpak install --user ./{package.name}\nflatpak run {app_id}\n```\n\n"
        f"Для обновления установите новый файл. Удаление — `flatpak uninstall --user {app_id}`.\n", "utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("target", choices=["tools", "all", "deb", "rpm", "appimage", "flatpak"])
    target = parser.parse_args().target
    if target == "tools":
        media_tools()
        raise SystemExit(0)
    with (app / "Lotus").open("rb") as f:
        header = f.read(20)
        if header[:6] != b"\x7fELF\x02\x01" or header[18:20] != b"\x3e\0":
            raise ValueError("Expected Linux x86_64 ELF")
    for fmt in ("deb", "rpm"):
        if target in ("all", fmt):
            native(fmt)
    if target in ("appimage", "all"):
        appimage()
    if target == "flatpak" or (target == "all" and not windows):
        flatpak()

