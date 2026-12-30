# Lotus @VERSION@ для Linux x86_64

В папке с архивом откройте терминал и выполните

```sh
tar --zstd -xf Lotus-@VERSION@-linux-x86_64.tar.zst
cd Lotus
./Lotus
```

Можно запустить и через ./start.sh. Храните папку целиком на диске с правом запуска. Нужны GTK 3, ALSA, NSS, libgbm, Python 3.10+ и разрешённые пользовательские пространства имён. В CachyOS установите недостающие зависимости командой

```sh
sudo pacman -S --needed gtk3 nss alsa-lib libxss libxtst mesa libdrm libxkbcommon libnotify libsecret libcups xdg-utils python
```

В комплекте есть Electron, yt-dlp и Deno. Node.js и npm не нужны. Для обновления закройте Lotus, извлеките новый архив в отдельную папку, запустите новую версию. Настройки в домашней папке сохраняются. Перед удалением отключите автозапуск, затем удалите папку Lotus.
