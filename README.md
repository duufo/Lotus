<p align="center"><img src="docs/lotus.svg" width="100%" alt="Lotus — музыкальный плеер для Windows"></p>

<p align="center">
  <a href="https://github.com/duufo/Lotus/releases/latest"><img alt="Последний релиз" src="https://img.shields.io/github/v/release/duufo/Lotus?style=flat-square&amp;label=Lotus&amp;color=a5b4fc"></a>
  <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-252934?style=flat-square">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-252934?style=flat-square">
  <img alt="React и Rust" src="https://img.shields.io/badge/React_%2B_Rust-252934?style=flat-square">
</p>

<h3 align="center"><a href="https://github.com/duufo/Lotus/releases/latest">Скачать для Windows</a>　·　<a href="#build">Собрать из исходников</a>　·　<a href="https://github.com/duufo/Lotus/issues">Сообщить об ошибке</a></h3>

Lotus собирает поиск музыки, плейлисты, тексты и настройки звука в одном окне. Откройте «Мою волну», выберите стиль или оставьте «Авто». Подборка учитывает лайки, дослушивания и пропуски на этом устройстве.

## Что внутри

| | |
| --- | --- |
| **Моя волна** | Стили появляются по мере накопления истории. У каждого стиля своя живая объёмная форма. Свет и силуэт пересчитываются в движении. Доля новых записей настраивается. |
| **Звук** | 10 полос от 32 Гц до 16 кГц, график частотной характеристики, 27 готовых пресетов и сохранение собственных настроек. |
| **Исполнители** | Баннер, раскрываемая биография, популярные треки, альбомы и похожие музыканты. Галочка отмечает подтверждённый профиль SoundCloud. |
| **Тексты** | Синхронизация по строкам или словам при наличии разметки, поправка времени и импорт файлов. |
| **Медиатека** | Избранное, плейлисты, история и статистика прослушиваний. |

<table>
<tr><th>Настройки волны</th><th>Эквалайзер</th></tr>
<tr><td width="50%" valign="top"><img src="docs/wave.png" alt="Волна и стили на демонстрационных данных"></td><td width="50%" valign="top"><img src="docs/equalizer.png" alt="Пресет Hi-Fi и частотная характеристика"></td></tr>
</table>

## Установка

1. Откройте [Releases](https://github.com/duufo/Lotus/releases/latest) и скачайте файл `x64-setup.exe`.
2. При желании сверьте контрольную сумму с `SHA256.txt` через `Get-FileHash` в PowerShell.
3. Запустите установщик. Сборка без цифровой подписи, поэтому Windows может показать предупреждение. Для интерфейса нужен Microsoft Edge WebView2.

Рекомендации рассчитываются локально. Для поиска, обложек, текстов, биографий и потокового воспроизведения приложение обращается к внешним сервисам. Доступность записей зависит от региона, прав и выбранного источника. Репозиторий не содержит музыкальной библиотеки пользователя.

<a id="build"></a>
## Сборка Windows x64

Понадобятся Node.js 26 с npm, Rust stable для MSVC, Visual Studio Build Tools с C++ и Windows SDK, а также WebView2. Скачайте [yt-dlp.exe из официального релиза](https://github.com/yt-dlp/yt-dlp/releases/latest) и положите в `bin/yt-dlp.exe` перед сборкой Tauri. Этот файл входит в установщик как отдельный ресурс.

```powershell
git clone https://github.com/duufo/Lotus.git
cd Lotus
npm ci
npm run typecheck
npm run tauri:build -- --bundles nsis
```

По умолчанию установщик появится в `src-tauri/target/release/bundle/nsis/`. Для запуска в режиме разработки используйте `npm run dev`.

<details>
<summary><strong>Проверки и структура проекта</strong></summary>

```powershell
npm run build:web
node scripts/test-wave.mjs
node scripts/test-wave-styles.mjs
node scripts/test-wave-session.mjs
node scripts/test-player.cjs
node scripts/test-ui.cjs
npm run test:bridge
```

- [src](src) — интерфейс React, рекомендации и управление воспроизведением.
- [src-tauri](src-tauri) — Windows-клиент на Rust, сетевые адаптеры и локальное хранилище.
- [electron](electron) — альтернативный клиент и сборка для Linux.
- [mobile](mobile) — исходники Android. См. [инструкции](ANDROID.md).
- [scripts](scripts) — проверки и сборочные утилиты.

</details>

## Сторонние материалы

Биографии и изображения исполнителей могут поступать из Википедии и Wikimedia Commons. Сведения об авторах и условиях использования доступны на исходных страницах. Названия сервисов и материалы каталогов принадлежат их правообладателям. Лицензии сторонних компонентов и шрифтов сохранены рядом с соответствующими файлами. Дополнительные локальные наборы украшений профиля в репозиторий не входят.

При сообщении об ошибке укажите версию Lotus, версию ОС и шаги воспроизведения. Перед отправкой журнала удалите личные данные и токены.

Сценарии сборки Linux, Android и проверки Windows доступны в [docs/build-examples](docs/build-examples) как примеры. Автоматический запуск в GitHub Actions отключён.
