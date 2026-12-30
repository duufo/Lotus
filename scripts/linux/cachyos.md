# Lotus @VERSION@ для CachyOS и Arch Linux x86_64

## Установка

Перенесите файл `lotuscloud-@VERSION@-1-x86_64.pkg.tar.zst`. Распаковывать его не нужно. В Dolphin откройте папку с файлом и нажмите F4. Сравните результат первой команды с SHA256SUMS из папки релиза. Затем установите пакет.

```sh
sha256sum lotuscloud-@VERSION@-1-x86_64.pkg.tar.zst
sudo pacman -U ./lotuscloud-@VERSION@-1-x86_64.pkg.tar.zst
pacman -Qi lotuscloud
lotuscloud
```

Пакет локальный, без подписи. Если политика вашей системы требует подпись, не отключайте проверку. Используйте сборку через makepkg из раздела ниже или портативную версию.

Pacman предложит установить зависимости из подключённых репозиториев. Нужны gtk3, nss, alsa-lib, libxss, libxtst, mesa, libdrm, libxkbcommon, libnotify, libsecret, libcups, xdg-utils, yt-dlp и deno. Для звука на обычной CachyOS оставьте PipeWire и pipewire-pulse включёнными. В настройках Lotus сначала выберите системный выход. Проверьте громкость Lotus в микшере Plasma во время воспроизведения.

Откройте меню KDE или нажмите Alt+Пробел, введите Lotus. Запускайте от своего имени. Если окно скрыто в трее, повторный запуск вернёт его. Чтобы выйти полностью, выберите «Выход из Lotus» в трее.

## Портативный запуск

Скачайте архив из Portable. Он включает Electron, Deno и yt-dlp. Для yt-dlp нужен Python 3.10 или новее. Используйте обычную домашнюю папку с разрешением на запуск. Список системных библиотек есть в Portable/INSTALL-RU.md.

```sh
tar --zstd -xf Lotus-@VERSION@-linux-x86_64.tar.zst
cd Lotus
./Lotus
```

## Библиотека и данные

В медиатеке нажмите импорт, выберите файлы или папку и сохраните плейлист. Можно перетащить файлы на окно. Оригиналы остаются на диске. При отключении внешнего диска подключите его по прежнему пути. «Скачать» предлагает системный каталог музыки и позволяет выбрать другой путь. Кэш воспроизведения и файлы, сохранённые вручную, хранятся отдельно.

| Назначение | Путь по умолчанию |
|---|---|
| Профиль, настройки, плейлисты | ~/.config/lotuscloud/vibecloud-data.json |
| Обложки и индекс локальных файлов | ~/.local/share/lotuscloud/ |
| Кэш аудио | ~/.cache/lotuscloud/audio-cache/ |
| Журнал и размеры окна | ~/.local/state/lotuscloud/ |
| Автозапуск | ~/.config/autostart/lotuscloud.desktop |

Если заданы переменные XDG, пути изменятся. Для переноса из Windows закройте обе версии и сделайте резервные копии. В новом профиле до первого запуска создайте ~/.config/lotuscloud и скопируйте туда только vibecloud-data.json из %APPDATA%\lotuscloud. Не перезаписывайте существующий профиль. Это перенос целого профиля без объединения. Повторно выберите аудиоустройство, папку кэша и локальную музыку. Не копируйте cookies и пути Windows.

## Проверка и диагностика

```sh
tail -n 100 "${XDG_STATE_HOME:-$HOME/.local/state}/lotuscloud/app-debug.log"
echo "$XDG_SESSION_TYPE"
yt-dlp --version
deno --version
```

При проблемах с Wayland полностью завершите Lotus через трей. Для проверки запустите `lotuscloud --ozone-platform=x11` через XWayland. Для возврата используйте обычный запуск. Не выключайте песочницу. При проблемах со звуком проверьте `wpctl status`.

Установите инструмент проверки командой `sudo pacman -S --needed playerctl`. Запустите трек и проверьте управление.

```sh
playerctl -l
playerctl -p lotuscloud status
playerctl -p lotuscloud metadata
playerctl -p lotuscloud play-pause
playerctl -p lotuscloud next
playerctl -p lotuscloud previous
```

## Обновление, удаление и сборка

Закройте приложение. Для обновления используйте sudo pacman -U с именем нового пакета. Для удаления сначала отключите автозапуск в настройках, затем выполните `sudo pacman -R lotuscloud`. Данные в домашней папке сохранятся.

Для пересборки в Arch установите `sudo pacman -S --needed base-devel`. Скопируйте PKGBUILD и архив Lotus-@VERSION@-linux-x86_64.tar.zst в отдельную папку. Выполните в ней `makepkg -si` от обычного пользователя. Этот рецепт проверяет SHA256 архива и использует системные yt-dlp и Deno.
