# Lotus для Linux x86_64

В первую очередь смотрите INSTALL-CACHYOS-RU.md. В каждой папке пакета есть INSTALL-RU.md. Выберите один формат. Для обновления используйте новый пакет того же формата, замену AppImage или портативной папки, либо flatpak update при наличии источника. Встроенного сервера обновлений нет.

## Сборка из корня проекта

Нужны Node.js 24 или 26, npm, Python 3.14+ с compression.zstd, curl и интернет. Используйте отдельный checkout с обычными LF. Для AppImage в Linux требуется sqfstar из squashfs-tools. Для Flatpak нужны flatpak, flatpak-builder, Flathub в пользовательской конфигурации и поддержка Freedesktop 26.08 с Electron BaseApp. Запускайте сборку обычным пользователем.

```sh
npm ci
npm run typecheck
npm run build:linux:all
```

Команда build:linux выпускает Portable и Arch. Для одного формата используйте build:linux:arch, build:linux:portable, build:linux:appimage, build:linux:deb, build:linux:rpm или build:linux:flatpak. Windows пропускает Flatpak в режиме all. На Arch используется makepkg, без него arch.py формирует пакет ALPM с .PKGINFO и .MTREE. Рецепт для makepkg получает исходный архив из Portable. Сборка не публикуется. Версия берётся из package.json.

В .linux-build создаётся отдельное дерево npm ci для Linux x64 без необязательных нативных модулей. Скрипт проверяет SHA256 официального Electron и архитектуру ELF. В AppImage и Portable включены yt-dlp 2026.12.12 и Deno 2.9.9 с проверкой SHA256. DEB и RPM используют системный yt-dlp. Для полной поддержки YouTube установите актуальные yt-dlp с EJS и Deno. Отдельные FFmpeg и FFprobe для действующего способа получения прямого URL не вызываются. Проигрыватель использует libffmpeg.so из Electron.

Для проверки MPRIS после компиляции в Linux выполните `dbus-run-session -- node scripts/test-mpris.mjs --playerctl`. Для проверки самого приложения используйте команды из инструкции CachyOS. В KDE проверьте одну запись Lotus, позицию, обложку и управление. На системах без трея повторный запуск возвращает окно.

Для Flatpak выбор файлов вне каталога музыки зависит от порталов. Автозапуск через домашний XDG-каталог внутри контейнера может быть недоступен. Совместимость с конкретной ОС подтверждается только после установки и запуска.
