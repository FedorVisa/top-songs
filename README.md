# My Top 100 Songs of All Time

Личный рейтинг песен с оригинальными обложками и анимированным ASCII-фоном. Сайт состоит из статических файлов и запускается без сборки и установки зависимостей.

- `index.html` — разметка страницы.
- `css/style.css` — оформление и адаптивная композиция.
- `js/app.js` — навигация, отображение треков и ASCII-анимация.
- `data/tracks.json` — песни в порядке рейтинга. Поле `id` используется в ссылках вида `#strokes`, а `cover` содержит путь от `index.html` до обложки.
- `assets/covers/` — оригиналы обложек.

## Локальный просмотр

Запустите статический HTTP-сервер из корня проекта. Если установлен Python 3, подойдёт команда `python -m http.server 8000`. Откройте `http://localhost:8000/`. Браузер загружает JSON и читает пиксели обложек через HTTP.

## GitHub Pages

Поместите файлы проекта в корень ветки публикации на GitHub. В настройках репозитория выберите **Settings → Pages → Build and deployment → Source → Deploy from a branch**, укажите эту ветку и **`/(root)`**, затем нажмите **Save**. Файл `.nojekyll` включает публикацию статических файлов напрямую. Ссылки на ресурсы относительные, поэтому сайт работает по адресу вида `https://<owner>.github.io/<repository>/`.

[Документация GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
