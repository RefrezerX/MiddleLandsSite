# Сайт MiddleLands

Статический сайт-визитка сервера: главная страница и гайды по механикам. Собирается скриптом на Python в папку `docs/`, которую публикует GitHub Pages. Сервер и база данных не нужны.

## Что где лежит
| Путь | Что это |
|---|---|
| `content.py` | **Тексты главной**: описание сервера, земли, шаги, ссылки |
| `guides.py` | **16 гайдов**. События на главной берутся отсюда же (гайд `events`) |
| `shop_data.py` | Товары магазина. «Пути героя» на главной строятся из них |
| `build.py` | Сборщик страниц (только стандартная библиотека Python) |
| `assets/style.css`, `assets/main.js` | Оформление и интерактив: онлайн сервера, переключатель IP, искры, 3D-наклон карточек, фильтр механик, события |
| `js/auth-service.js` | Личный кабинет: вход, профиль, смена пароля. Пока `DEMO_MODE = true` — инструкция по подключению к AuthMe внутри файла |
| `js/cabinet.js` | Окно личного кабинета (интерфейс) |
| `img/` | Ваши фото — список в `PHOTOS.md`. Если файла нет, на сайте будет оформленная заглушка, а `build.py` напечатает, каких картинок не хватает |
| `docs/` | Готовый сайт. Генерируется, руками не править |

## Как обновить сайт
1. Поправьте тексты в `content.py` или положите фото в `img/`.
2. Запустите `python build.py` (Python 3.8+).
3. Посмотреть локально: `cd docs` → `python -m http.server 8000` → http://localhost:8000 (онлайн и кабинет работают только через сервер, не через двойной клик по файлу).
4. Отправьте изменения на GitHub (`git add . && git commit -m "обновление" && git push`).

## Публикация на GitHub Pages (один раз)
1. Создайте публичный репозиторий, например `middlelands-site`, и загрузите туда содержимое этой папки.
2. Settings → Pages → Build and deployment → Source: **Deploy from a branch**, Branch: **main**, папка **/docs** → Save.
3. Через минуту сайт будет доступен по адресу `https://<ваш-ник>.github.io/middlelands-site/`.
4. Впишите этот адрес в `content.py` → `SITE["url"]` и пересоберите — тогда заработает превью ссылок.

Свой домен: Settings → Pages → Custom domain, у регистратора добавьте CNAME на `<ваш-ник>.github.io`.

## Добавить гайд
Скопируйте любой блок в списке `GUIDES` в `content.py`, поменяйте `slug` (латиницей — это имя страницы), заголовок и разделы. Плитка на главной и пункт в меню появятся сами. Размер плитки: `big`, `wide` или `normal`.

Разметка в текстах: `**жирный**`, `` `/команда` ``, `[ЛКМ]` / `[ПКМ]` / `[F]` / `[Shift]` — клавиши.

## Страницы и данные (v8)

| Страница | Откуда данные |
|---|---|
| `wiki.html` — поиск по всем гайдам | `guides.py` (индекс собирается при `build.py`) |
| `news.html` + блок на главной | `data/news.json` — синхронизация из Discord (`scripts/sync-discord-news.py`, workflow «Новости из Discord», нужен секрет `DISCORD_BOT_TOKEN`) |
| `tops.html` — топы с 3D-моделями | живые данные `GET /tops` плагина MLWebAPI; запасной снимок — `data/leaderboards.json` |
| `ideas.html` — идеи и баги | `GET/POST /ideas`, `POST /ideas/vote` плагина MLWebAPI; статус ставит админ: `/mlweb idea <id> <new|review|progress|done|rejected> [ответ]` |
| Личный кабинет | `POST /login`, `GET /profile`, `POST /change-password` (проверка через AuthMe на сервере) |

API сайта: `https://middlelands-api.dynmap.xyz` (плагин MLWebAPI, порт 25842). В репозитории нет и не должно быть паролей, токенов и ключей — только публичная статистика.

## Домен и адреса (с 16.12.2026)

- Сайт: https://middlelands.fun — Cloudflare Pages (проект `middlelands`, ветка `main`, папка `docs`), автодеплой при пуше. www → корень (301).
- Вход в игру: `play.middlelands.fun` (Anycast-прокси хостинга, CNAME → `anycast.joinserver.xyz`). Запасные: `middlelands.gomc.fun`, для РФ — `middlelandsru.gomc.fun`.
- DNS — Cloudflare (Free). TXT `_hm-verify.*` подтверждают домен в панели хостинга — не удалять.
