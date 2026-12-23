# -*- coding: utf-8 -*-
"""Сборка сайта MiddleLands в папку docs/ (её и публикует GitHub Pages).

    python build.py

Никаких зависимостей — только стандартная библиотека Python 3.8+.
Тексты — в content.py / guides.py / shop_data.py, стили — assets/style.css,
скрипты — assets/main.js и js/ (личный кабинет), ваши фото — в папке img/.

Все пути на страницах относительные (./, ../), поэтому сайт работает
и в корне домена, и по подпути вроде /MiddleLandsSite/.
"""
import html
import datetime
import json
import re
import shutil
from pathlib import Path

import content as C
import shop_data as SD

ROOT = Path(__file__).parent
OUT = ROOT / "docs"
MISSING = set()  # картинки, которых пока нет в img/ — печатаются в конце сборки
ASSET_V = "25"  # меняйте, чтобы браузеры сразу подхватили новые css/js


# ------------------------------------------------------------------ helpers
def esc(s):
    return html.escape(str(s), quote=True)


def inline(s):
    p = esc(s)
    p = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", p)
    p = re.sub(r"`(.+?)`", r'<code class="cmd">\1</code>', p)
    p = re.sub(r"\[(ЛКМ|ПКМ|F|Shift|Q|E|ПКМ\+Shift|Esc|Пробел|Tab)\]", r"<kbd>\1</kbd>", p)
    return p


def rich(text):
    """Мини-разметка: абзацы, `- ` список, `1. ` нумерованный список, `| a | b |` таблица,
    `### ` подзаголовок, `> ` врезка, **жирный**, `/команда`, [ЛКМ]."""
    lines = str(text).split("\n")
    out, i = [], 0
    while i < len(lines):
        ln = lines[i].rstrip()
        if not ln.strip():
            i += 1; continue
        if ln.startswith("### "):
            out.append(f"<h3>{inline(ln[4:])}</h3>"); i += 1; continue
        if ln.startswith("> "):
            out.append(f'<p class="note">{inline(ln[2:])}</p>'); i += 1; continue
        if ln.startswith("- "):
            items = []
            while i < len(lines) and lines[i].startswith("- "):
                items.append(f"<li>{inline(lines[i][2:])}</li>"); i += 1
            out.append("<ul>" + "".join(items) + "</ul>"); continue
        if re.match(r"^\d+\. ", ln):
            items = []
            while i < len(lines) and re.match(r"^\d+\. ", lines[i]):
                items.append(f"<li>{inline(re.sub(r'^\d+\. ', '', lines[i]))}</li>"); i += 1
            out.append('<ol class="steps-list">' + "".join(items) + "</ol>"); continue
        if ln.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")]); i += 1
            head_, body = rows[0], rows[1:]
            th = "".join(f"<th>{inline(c)}</th>" for c in head_)
            tb = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in body)
            out.append(f'<div class="table-wrap"><table><thead><tr>{th}</tr></thead><tbody>{tb}</tbody></table></div>'); continue
        out.append(f"<p>{inline(ln)}</p>"); i += 1
    return "\n".join(out)


# ------------------------------------------------------------------ иконки
ICONS = {
    # простые собственные пиктограммы (не логотипы сервисов)
    "shop": '<path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/>',
    "telegram": '<path d="M21 4 3 11l6.5 2.2L18 7l-6.8 7.4.4 5.6 3.3-4.3 4.6 3.4z"/>',
    "discord": '<path d="M5 6.5C7 5.4 9 5 12 5s5 .4 7 1.5l1.5 9.5c-1.7 1.4-3.6 2.3-5.5 2.6l-1-2c-1.4.3-2.6.3-4 0l-1 2c-1.9-.3-3.8-1.2-5.5-2.6z"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/>',
    "youtube": '<rect x="2.5" y="5.5" width="19" height="13" rx="3.5"/><path d="m10 9.2 5 2.8-5 2.8z"/>',
    "twitch": '<path d="M5 3h15v10l-4 4h-4l-3 3v-3H5z"/><path d="M11 8v4M15 8v4"/>',
    "vk": '<path d="M3 7c.3 5.5 3.3 10 8.8 10h.7v-3.2c2 .2 3.4 1.7 4 3.2H20c-.7-2.4-2.4-4.3-4.5-5 1.6-1 3.4-3 3.9-5h-3c-.6 2-2.3 4-3.9 4.2V7h-3v7.2C7.7 13.6 6.5 10.6 6.4 7z"/>',
    "palette": '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
    "chat": '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    "send": '<path d="m4 12 16-8-6 17-3-7z"/><path d="m11 14 9-10"/>',
    "lock": '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "link": '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    "tiktok": '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.6 2.6 2.4 4.2 5 4.5"/>',
    "copy": '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    "check": '<path d="m4 12 5 5L20 6"/>',
    "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
    "close": '<path d="M6 6l12 12M18 6 6 18"/>',
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    "logout": '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
    "key": '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
    "eye": '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    "arrow": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "back": '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    "book": '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
    "cube": '<path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/>',
    "mountain": '<path d="m2 20 7-12 4 6 3-4 6 10z"/><path d="m7.5 10.5 1.5 1 1.3-1"/>',
    "download": '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
    "mic": '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    "tower": '<path d="M6 21V9L5 4h3v2h2V4h4v2h2V4h3l-1 5v12z"/><path d="M10 21v-4a2 2 0 0 1 4 0v4"/>',
    "flame": '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 1.5 1 2 2.5 2 4 1-2 2-5 2-8z"/>',
    "star": '<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',
    "sign": '<path d="M12 3v18M5 6h11l3 3-3 3H5z"/>',
    "snow": '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 4 3 2 3-2M9 20l3-2 3 2"/>',
    "flask": '<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7 15h10"/>',
    "anvil": '<path d="M3 7h13c0 3 2 4 5 4v1h-6l-1 3h2v3H7v-3h2l-1-3H6C4 12 3 10 3 7z"/>',
    "pot": '<path d="M4 10h16v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M2 10h20M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2"/>',
    "mug": '<path d="M5 6h11v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M16 9h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2M5 10h11"/>',
    "sprout": '<path d="M12 21v-9"/><path d="M12 12C12 8 9 5 4 5c0 4 3 7 8 7zM12 14c0-3 2.5-6 8-6 0 3.5-3 6-8 6z"/>',
    "fish": '<path d="M3 12c3-5 9-7 14-3l4-3v12l-4-3c-5 4-11 2-14-3z"/><circle cx="8" cy="11" r="1"/>',
    "shield": '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="M12 8v8M9 11h6"/>',
    "target": '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    "skull": '<path d="M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10 20v-2M14 20v-2"/>',
    "castle": '<path d="M3 21V8h3v2h2V8h3v3h2V8h3v2h2V8h3v13z"/><path d="M10 21v-5h4v5"/>',
    "flag": '<path d="M6 21V3M6 4h12l-3 4 3 4H6"/>',
    "wheel": '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4v6M12 14v6M4 12h6M14 12h6"/>',
    "coins": '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 14v3c0 1.7 2.7 3 6 3s6-1.3 6-3v-4c0-1.6-2.4-2.9-5.5-3"/>',
    "campfire": '<path d="M4 20l16-4M4 16l16 4"/><path d="M12 15c-2.5 0-4-1.5-4-4 0-3 4-4 4-8 1 2 4 4 4 8 0 2.5-1.5 4-4 4z"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "pin": '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    "bolt": '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    "crown": '<path d="m3 8 4 4 5-7 5 7 4-4-2 11H5z"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    "server": '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    "home": '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    "news": '<path d="M4 6h13v12a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2M8 10h5M8 14h5"/>',
    "trophy": '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6"/>',
    "bulb": '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    "search": '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    "bug": '<rect x="7" y="7" width="10" height="13" rx="5"/><path d="M9 7a3 3 0 0 1 6 0M3 13h4M17 13h4M4 8l3 2M20 8l-3 2M4 19l3-2M20 19l-3-2M12 11v9"/>',
    "up": '<path d="m6 15 6-6 6 6"/>',
    "chevron": '<path d="m6 9 6 6 6-6"/>',
    "play": '<path d="M7 4v16l13-8z"/>',
    "portal": '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8v10H8z"/><path d="M10 10l2 2-2 2M14 10l-2 2 2 2"/>',
    "scale": '<path d="M12 3v18M5 21h14M4 8h16M7 8l-3 7a3 3 0 0 0 6 0zM17 8l-3 7a3 3 0 0 0 6 0z"/>',
    "grid": '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
}

GUIDE_ICON = {
    "start": "sign", "survival": "snow", "medicine": "flask", "smithing": "anvil", "cooking": "pot",
    "brewing": "mug", "farming": "sprout", "fishing": "fish", "classes": "shield", "firearms": "target",
    "mobs": "skull", "kingdoms": "castle", "events": "flag", "karts": "wheel", "economy": "coins", "life": "campfire",
}
GROUP_ICON = {"Начало": "sign", "Выживание": "snow", "Ремёсла": "anvil", "Бой": "shield", "Мир": "globe"}


PX_USED = set()  # какие иконки из img/icons/ попали на страницы


def icon3d(name):
    """Крупная объёмная иконка для плиток; если её нет — обычная."""
    f = f"img/icons/3d/{name}.png"
    return f'<img class="ico3" src="{f}?v={ASSET_V}" alt="" width="72" height="72" decoding="async">' if (ROOT / f).is_file() else icon(name)


def icon(name, cls="ico"):
    if ("ph-ico" not in cls) and (ROOT / "img" / "icons" / f"{name}.png").is_file():  # цветная пиксельная вместо контурной
        PX_USED.add(name)
        return f'<i class="{cls} px px-{name}" aria-hidden="true"></i>'
    return (f'<svg class="{cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>')


def photo(src, alt, cls="", prefix="", ico="castle", fallback="", eager=False):
    """Картинка с запасным вариантом. Если файла ещё нет (404), вместо битой иконки
    показывается анимированная «кованая» заглушка с тематической пиктограммой.
    Как только .jpg появится в img/ и сайт пересоберут, он подхватится сам.
    fallback — второй файл, который пробуем перед заглушкой.

    Файлы проверяются при сборке: если картинки нет, страница сразу показывает
    заглушку и не делает лишний запрос (никаких 404 в консоли). onerror остаётся
    подстраховкой на случай, если файл пропадёт уже после сборки."""
    if not (ROOT / src).is_file():
        if fallback and (ROOT / fallback).is_file():
            src, fallback = fallback, ""
        else:
            MISSING.add(src)
            return (f'<figure class="photo {cls} is-empty" data-missing="{esc(src)}">'
                    f'<span class="ph" aria-hidden="true">{icon(ico, "ph-ico")}</span></figure>')
    elif fallback and not (ROOT / fallback).is_file():
        fallback = ""
    fb = f' data-fb="{prefix}{esc(fallback)}"' if fallback else ""
    lazy = "" if eager else ' loading="lazy"'
    return (f'<figure class="photo {cls}">'
            f'<img src="{prefix}{esc(src)}" alt="{esc(alt)}"{lazy} decoding="async"{fb} '
            f'onerror="mlImgFail(this)">'
            f'<span class="ph" aria-hidden="true">{icon(ico, "ph-ico")}</span></figure>')


def socials(prefix="", cls="socials"):
    items = "".join(
        f'<li><a class="sigil sigil-{key} glow" href="{ext_href(url, prefix)}">{icon(key)}'
        f'<span class="sigil-text"><span class="sigil-name">{esc(label)}</span>'
        f'<span class="sigil-note">{esc(note)}</span></span></a></li>'
        for key, label, url, note in C.LINKS)
    return f'<ul class="{cls}">{items}</ul>'


def ip_switch(compact=False):
    """Переключатель адреса: основной / для РФ, копирование в один клик."""
    S = C.SITE
    return f"""<div class="ipx{' ipx-compact' if compact else ''}" data-ipx>
  <div class="ipx-tabs" role="radiogroup" aria-label="Адрес сервера">
    <button type="button" role="radio" aria-checked="true" data-ip="{esc(S['ip'])}">{icon('globe')}Основной</button>
    <button type="button" role="radio" aria-checked="false" data-ip="{esc(S['ip_ru'])}">{icon('pin')}Для РФ</button>
    <span class="ipx-thumb" aria-hidden="true"></span>
  </div>
  <button class="ipx-copy" type="button" data-copy="{esc(S['ip'])}" aria-label="Скопировать адрес">
    <span class="ipx-ip" data-ipx-text>{esc(S['ip'])}</span>
    <span class="ipx-act">{icon('copy', 'ico ico-copy')}{icon('check', 'ico ico-ok')}<span class="ipx-label">Копировать</span></span>
  </button>
</div>"""


def status_widget():
    """Живой онлайн: заполняется скриптом из api.mcsrvstat.us. Без JS — спокойный текст."""
    S = C.SITE
    return f"""<div class="status" data-status data-state="loading" aria-live="polite">
  <span class="status-dot" aria-hidden="true"></span>
  <div class="status-main">
    <span class="status-title" data-status-title>Проверяем сервер…</span>
    <span class="status-sub"><span data-status-sub>Java {esc(S['version'])}</span></span>
  </div>
  <div class="status-num"><b data-status-online>—</b><small>/ <span data-status-max>—</span></small></div>
  <div class="status-bar" aria-hidden="true"><i data-status-bar></i></div>
</div>"""


SITEMAP = []  # адреса для sitemap.xml — заполняет head()


def head(title, desc, prefix, body_cls, path=None, robots=None):
    url = C.SITE.get("url") or ""
    root = url.rstrip("/")
    og = (f'<meta property="og:image" content="{esc(root)}/img/hero.jpg">' if url else "")
    if url and path is not None:
        # Канонический адрес — всегда домен (а не middlelands.pages.dev) и без .html, как отдаёт Cloudflare Pages
        og += f'\n<link rel="canonical" href="{esc(root)}/{esc(path)}">\n<meta property="og:url" content="{esc(root)}/{esc(path)}">'
        SITEMAP.append(path)
    og += f'\n<meta property="og:site_name" content="{esc(C.SITE["name"])}">\n<meta property="og:locale" content="ru_RU">\n<meta name="twitter:card" content="summary_large_image">'
    if robots:
        og += f'\n<meta name="robots" content="{robots}">'
    if body_cls == "page-home" and url:
        same = [u for _, _, u, _ in C.LINKS if u.startswith("http")]
        ld = [{"@context": "https://schema.org", "@type": "WebSite", "name": C.SITE["name"],
               "alternateName": ["Middle Lands", "MiddleLands сервер", "МидлЛендс"], "url": url, "inLanguage": "ru"},
              {"@context": "https://schema.org", "@type": "Organization", "name": C.SITE["name"], "url": url,
               "logo": f"{root}/img/logo.png", "sameAs": same, "description": desc}]
        og += "\n" + "".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in ld)
    return f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:type" content="website">
{og}
<meta name="theme-color" content="#0b0d12">
<meta name="color-scheme" content="dark">
<link rel="icon" href="{prefix}img/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,500;0,600;0,700;1,500&family=Alegreya+Sans:ital,wght@0,400;0,500;0,700;0,800;1,400&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{prefix}assets/style.css?v={ASSET_V}">
<script>
document.documentElement.classList.add('js');if([11,0,1].indexOf(new Date().getMonth())>=0)document.documentElement.classList.add('is-winter');
function mlImgFail(i){{if(i.dataset.fb){{i.src=i.dataset.fb;i.removeAttribute('data-fb');return}}var f=i.closest('.photo');if(f)f.classList.add('is-empty');i.remove()}}
</script>
</head>
<body class="{body_cls}">
<a class="skip" href="#main">К содержимому</a>"""


NAV_ITEMS = [("home", "Главная", "index.html", "home"), ("wiki", "Вики", "wiki.html", "book"),
             ("news", "Новости", "news.html", "news"), ("tops", "Топы игроков", "tops.html", "trophy"),
             ("kingdoms", "Королевства", "kingdoms.html", "castle"),
             ("ideas", "Идеи и баги", "ideas.html", "bulb"), ("shop", "Магазин", "shop.html", "shop")]


def nav(prefix, active=""):
    home = prefix + "index.html"
    items = "".join(f'<a href="{prefix}{href}"{" aria-current=page" if key == active else ""}>{icon(ico)}<span>{label}</span></a>'
                    for key, label, href, ico in NAV_ITEMS)
    return f"""<header class="topbar">
  <a class="brand" href="{home}"><img src="{prefix}img/logo-small.png" alt="" width="30" height="30" onerror="this.remove()"><span>{esc(C.SITE["name"])}</span></a>
  <nav class="topnav" id="topnav" aria-label="Основное меню">{items}
    <div class="topnav-extra">{status_widget()}{ip_switch(compact=True)}</div>
  </nav>
  <div class="topbar-act">
    <span class="mini-status" data-status-mini data-state="loading" title="Онлайн сервера"><i aria-hidden="true"></i><b data-status-online>—</b></span>
    <div class="cab-wrap">
      <button class="cab-btn" type="button" data-cab-open aria-haspopup="true">
        <span class="cab-btn-ava" data-cab-ava>{icon("user")}</span><span class="cab-btn-text" data-cab-label>Личный кабинет</span>{icon("chevron", "ico cab-chev")}
      </button>
      <div class="cab-menu" data-cab-menu hidden role="menu">
        <div class="cab-menu-head"><img data-cab-menu-ava alt="" width="40" height="40"><span><b data-cab-menu-nick></b><small data-cab-menu-rank></small></span></div>
        <button type="button" role="menuitem" data-cab-go="profile">{icon("user")}Мой профиль</button>
        <a role="menuitem" href="{prefix}player.html" data-cab-mypage>{icon("palette")}Моя страница</a>
        <a role="menuitem" href="{prefix}support.html" data-cab-support>{icon("chat")}Поддержка<span class="cab-badge" data-sup-unread hidden></span></a>
        <a role="menuitem" href="{prefix}staff.html" data-cab-staff hidden>{icon("shield")}Панель поддержки</a>
        <button type="button" role="menuitem" data-cab-go="password">{icon("key")}Сменить пароль</button>
        <a role="menuitem" href="{prefix}tops.html">{icon("trophy")}Топы игроков</a>
        <a role="menuitem" href="{prefix}ideas.html">{icon("bulb")}Предложить идею</a>
        <button type="button" role="menuitem" class="cab-menu-out" data-cab-logout-menu>{icon("logout")}Выйти</button>
      </div>
    </div>
    <button class="burger" type="button" aria-controls="topnav" aria-expanded="false" aria-label="Меню">{icon("menu", "ico ico-menu")}{icon("close", "ico ico-close")}</button>
  </div>
</header>"""


def cabinet_dialog():
    """Личный кабинет: вход по нику и паролю с сервера (как /login). Логика — js/cabinet.js,
    обращение к серверу — js/auth-service.js."""
    return f"""<dialog class="cab" id="cabinet" aria-labelledby="cab-title">
  <div class="cab-in">
    <button class="cab-x" type="button" data-cab-close aria-label="Закрыть">{icon("close")}</button>

    <section class="cab-view" data-view="login">
      <div class="cab-head">
        <span class="cab-sigil">{icon("key")}</span>
        <h2 id="cab-title">Личный кабинет</h2>
        <p>Войди тем же ником и паролем, что и на сервере через <code class="cmd">/login</code>.</p>
      </div>
      <form class="cab-form" data-cab-login novalidate>
        <label class="field"><span>Игровой ник</span>
          <span class="field-row"><img class="field-ava" data-nick-preview alt="" width="28" height="28" hidden>
          <input name="nick" type="text" autocomplete="username" spellcheck="false" maxlength="16" placeholder="Например, Steve" required></span></label>
        <label class="field"><span>Пароль с сервера</span>
          <span class="field-row"><input name="password" type="password" autocomplete="current-password" required placeholder="Пароль из /login">
          <button class="field-eye" type="button" data-eye aria-label="Показать пароль">{icon("eye")}</button></span></label>
        <p class="cab-err" data-cab-err role="alert"></p>
        <button class="btn btn-gold btn-block" type="submit"><span>Войти</span>{icon("arrow")}</button>
        <p class="cab-note" data-demo-note hidden>Демо-режим: сайт ещё не подключён к серверу, поэтому пустит с любым паролем. Скин подгрузится настоящий.</p>
      </form>
    </section>

    <section class="cab-view" data-view="profile" hidden>
      <div class="prof">
        <div class="prof-skin" data-prof-skin><img data-prof-body data-skin-fallback alt="" width="180" height="432"><span class="prof-plinth" aria-hidden="true"></span><span class="prof-hint">Покрути модель мышкой</span></div>
        <div class="prof-info">
          <p class="prof-hello">Добро пожаловать,</p>
          <h2 class="prof-nick"><img data-prof-head alt="" width="40" height="40"><span data-prof-nick></span></h2>
          <div class="prof-tabs" role="tablist" aria-label="Разделы кабинета">
            <button type="button" role="tab" aria-selected="true" aria-controls="pt-1" id="pt-1-t">Профиль</button>
            <button type="button" role="tab" aria-selected="false" aria-controls="pt-2" id="pt-2-t" tabindex="-1">Смена пароля</button>
          </div>
          <div class="prof-panel" role="tabpanel" id="pt-1" aria-labelledby="pt-1-t">
            <dl class="prof-stats">
              <div><dt>{icon("crown")}Путь героя</dt><dd data-prof-rank>—</dd></div>
              <div><dt>{icon("coins")}Баланс</dt><dd data-prof-balance>—</dd></div>
              <div><dt>{icon("clock")}Время в игре</dt><dd data-prof-time>—</dd></div>
              <div><dt>{icon("server")}Сейчас</dt><dd data-prof-online>—</dd></div>
            </dl>
            <p class="cab-note" data-prof-since hidden></p>
            <p class="cab-note" data-demo-note hidden>Демо-режим: ранг и время в игре появятся, когда кабинет подключат к серверу.</p>
            <div class="prof-act">
              <a class="btn btn-gold" href="#" data-shop-link>{icon("shop")}Улучшить путь</a>
              <a class="btn btn-ghost" href="player.html" data-cab-mypage>{icon("palette")}Моя страница</a>
              <a class="btn btn-ghost" href="support.html">{icon("chat")}Поддержка</a>
              <button class="btn btn-ghost" type="button" data-cab-logout>{icon("logout")}Выйти</button>
            </div>
          </div>
          <div class="prof-panel" role="tabpanel" id="pt-2" aria-labelledby="pt-2-t" hidden>
            <form class="cab-form" data-cab-pass novalidate>
              <label class="field"><span>Текущий пароль</span><input name="old" type="password" autocomplete="current-password" required></label>
              <label class="field"><span>Новый пароль</span><input name="new" type="password" autocomplete="new-password" minlength="5" maxlength="30" required></label>
              <label class="field"><span>Повтори новый пароль</span><input name="again" type="password" autocomplete="new-password" minlength="5" maxlength="30" required></label>
              <p class="cab-err" data-cab-err role="alert"></p>
              <button class="btn btn-gold btn-block" type="submit">{icon("key")}<span>Сменить пароль</span></button>
              <p class="cab-note">В игре то же самое делает команда <code class="cmd">/changepassword старый новый</code>.</p>
            </form>
          </div>
        </div>
      </div>
    </section>
  </div>
</dialog>"""


def ext_href(url, prefix=""):
    """href для ссылки: внешние открываются в новой вкладке, внутренние — с относительным префиксом."""
    if url.startswith("http"):
        return esc(url) + '" target="_blank" rel="noopener'
    return prefix + esc(url)


def footer(prefix, scripts=()):
    links = "".join(f'<li><a href="{ext_href(url, prefix)}">{icon(key)}{esc(label)}</a></li>'
                    for key, label, url, _ in C.LINKS)
    return f"""<footer class="footer">
  <div class="footer-in wrap">
    <div class="footer-brand">
      <a class="brand" href="{prefix}index.html"><img src="{prefix}img/logo-small.png" alt="" width="30" height="30" onerror="this.remove()"><span>{esc(C.SITE["name"])}</span></a>
      <p class="footer-text">{esc(C.SITE["season"])} · Minecraft Java {esc(C.SITE["version"])}. Тёмное средневековое RPG-выживание.</p>
      {ip_switch(compact=True)}
    </div>
    <nav class="footer-col" aria-label="Ссылки"><p class="footer-h">Мы на связи</p><ul class="footer-links">{links}</ul></nav>
    <nav class="footer-col" aria-label="Разделы"><p class="footer-h">Сайт</p><ul class="footer-links">
      <li><a href="{prefix}wiki.html">{icon("book")}Вики и гайды</a></li>
      <li><a href="{prefix}news.html">{icon("news")}Новости</a></li>
      <li><a href="{prefix}tops.html">{icon("trophy")}Топы игроков</a></li>
      <li><a href="{prefix}kingdoms.html">{icon("castle")}Королевства</a></li>
      <li><a href="{prefix}ideas.html">{icon("bulb")}Идеи и баги</a></li>
      <li><a href="{prefix}support.html">{icon("chat")}Поддержка</a></li>
      <li><a href="{prefix}index.html#events">{icon("flag")}События</a></li>
    </ul></nav>
  </div>
  <p class="footer-legal wrap">MiddleLands не связан с Mojang Studios и Microsoft. Minecraft — товарный знак Mojang Synergies AB.</p>
</footer>
{cabinet_dialog()}
<div class="toasts" aria-live="polite" role="status"></div>
<button class="to-top" type="button" aria-label="Наверх">{icon("arrow")}</button>
<script src="{prefix}assets/main.js?v={ASSET_V}" defer></script>
<script src="{prefix}js/auth-service.js?v={ASSET_V}" defer></script>
<script src="{prefix}js/skin3d.js?v={ASSET_V}" defer></script>
<script src="{prefix}js/cabinet.js?v={ASSET_V}" defer></script>
{"".join(f'<script src="{prefix}{x}?v={ASSET_V}" defer></script>' for x in scripts)}
</body>
</html>"""


# ------------------------------------------------------------------ данные для главной
def events_data():
    """События берём прямо из гайда events: первая строка раздела —
    «**Локация: …. Сложность: …. Время: … .**», вторая — описание."""
    g = next(x for x in C.GUIDES if x["slug"] == "events")
    out = []
    for n, (title, body) in enumerate(g["sections"], 1):
        lines = [l.strip() for l in body.split("\n") if l.strip()]
        m = re.match(r"^\*\*(.+)\*\*$", lines[0]) if lines else None
        if not m:
            continue
        facts = [f.strip() for f in m.group(1).rstrip(".").split(". ") if ":" in f]
        facts = [tuple(x.strip() for x in f.split(":", 1)) for f in facts]
        desc = lines[1] if len(lines) > 1 and not re.match(r"^\d+\. ", lines[1]) else ""
        steps = [re.sub(r"^\d+\. ", "", l) for l in lines if re.match(r"^\d+\. ", l)]
        out.append({"n": n, "title": title, "facts": facts, "desc": desc, "steps": steps})
    return out


def _level(text):
    t = text.lower()
    if re.search(r"лёгк|легк|прост|низк", t):
        return 1
    if re.search(r"сложн|высок|тяжел|тяжёл|хардкор|смерт", t):
        return 3
    return 2


TIER_ORDER = ["C", "B", "B+", "A", "S", "S+"]


# ------------------------------------------------------------------ главная
def page_index():
    p = ""
    S = C.SITE

    fact_icons = ["cube", "mountain", "download", "mic"]
    facts = "".join(
        f'<li class="bento-card fact glow" data-tilt style="--i:{n}"><span class="fact-ico">{icon3d(fact_icons[n % 4])}</span>'
        f'<span class="fact-k">{esc(k)}</span><span class="fact-v">{esc(v)}</span></li>'
        for n, (k, v) in enumerate(C.FACTS))
    intro = "".join(f"<p>{esc(x)}</p>" for x in C.INTRO)

    realms = "".join(
        f'<article class="realm glow" data-tilt style="--i:{n}">{photo(r["img"], r["name"], "realm-photo", p, r.get("icon", "castle"))}'
        f'<div class="realm-body"><span class="chip">{icon(r.get("icon", "castle"))}{esc(r.get("tag", ""))}</span>'
        f'<h3>{esc(r["name"])}</h3><p>{esc(r["text"])}</p></div></article>'
        for n, r in enumerate(C.REALMS))

    chips = '<button type="button" class="chip-btn" aria-pressed="true" data-filter="*">' + icon("grid") + f'Все<small>{len(C.GUIDES)}</small></button>' + "".join(
        f'<button type="button" class="chip-btn" aria-pressed="false" data-filter="{esc(gr)}">{icon(GROUP_ICON.get(gr, "book"))}{esc(gr)}'
        f'<small>{sum(1 for g in C.GUIDES if g["group"] == gr)}</small></button>' for gr in C.GROUPS_ORDER)
    tiles = "".join(
        f'<a class="tile tile-{g["size"]} glow" href="guides/{g["slug"]}.html" data-group="{esc(g["group"])}" data-tilt '
        f'style="view-transition-name:t-{g["slug"]}">'
        f'{photo(g["img"], g["title"], "tile-photo", p, GUIDE_ICON.get(g["slug"], "book"))}'
        f'<span class="tile-body"><span class="tile-group">{icon(GUIDE_ICON.get(g["slug"], "book"))}{esc(g["group"])}</span>'
        f'<span class="tile-title">{esc(g["title"])}</span>'
        f'<span class="tile-lead">{esc(g["lead"])}</span><span class="tile-cta">Читать гайд {icon("arrow")}</span></span></a>'
        for g in C.GUIDES)

    evs = events_data()
    ev_tabs, ev_panels = [], []
    for k, e in enumerate(evs):
        sel = k == 0
        ev_tabs.append(
            f'<button type="button" role="tab" class="ev-tab" id="ev-t{k}" aria-controls="ev-p{k}" aria-selected="{"true" if sel else "false"}"'
            f'{"" if sel else " tabindex=-1"}><span class="ev-num">{k + 1:02d}</span><span class="ev-name">{esc(e["title"])}</span>{icon("arrow", "ico ev-arr")}</button>')
        facts_html = ""
        for label, val in e["facts"]:
            low = label.lower()
            ico = ("bolt" if "слож" in low else "clock" if re.search(r"врем|длит", low)
                   else "user" if re.search(r"веду|npc|хозя", low) else "pin" if re.search(r"лока|где|мест", low) else "star")
            extra = ""
            if ico == "bolt":
                lv = _level(val)
                extra = f'<span class="ev-meter" data-lv="{lv}" aria-hidden="true"><i></i><i></i><i></i></span>'
            facts_html += f'<li>{icon(ico)}<span><small>{esc(label)}</small>{esc(val)}</span>{extra}</li>'
        steps = "".join(f"<li>{inline(s)}</li>" for s in e["steps"])
        ev_panels.append(
            f'<div class="ev-panel" role="tabpanel" id="ev-p{k}" aria-labelledby="ev-t{k}"{"" if sel else " hidden"}>'
            f'<p class="ev-kicker">Событие {k + 1} из {len(evs)}</p><h3>{esc(e["title"])}</h3>'
            f'<ul class="ev-facts">{facts_html}</ul>'
            + (f'<p class="ev-desc">{inline(e["desc"])}</p>' if e["desc"] else "")
            + (f'<ol class="ev-steps">{steps}</ol>' if steps else "")
            + f'<a class="link-more" href="guides/events.html#s{e["n"]}">Подробнее о событии {icon("arrow")}</a></div>')

    privs = sorted(SD.PRIVILEGES, key=lambda x: (TIER_ORDER.index(x["tier"]) if x["tier"] in TIER_ORDER else 9, x["variants"][-1][1]))
    classes = []
    for n, x in enumerate(privs):
        vf = x["variants"][-1]
        v30 = x["variants"][0] if len(x["variants"]) > 1 else None
        bonus = "".join(f"<li>{inline(b)}</li>" for b in x["bonus"][:3])
        badge = f'<span class="cls-badge">{esc(x["badge"])}</span>' if x.get("badge") else ""
        role = x["short"].split("·", 1)[1].strip() if "·" in x["short"] else x["short"]
        classes.append(f"""<article class="cls glow" data-tilt style="--acc:{x['accent']};--i:{n}" data-tier="{esc(x['tier'])}">
  <header class="cls-top"><span class="cls-tier">{esc(x['tier'])}</span>{badge}</header>
  <img class="cls-img" src="assets/covers/{x["slug"]}.png" alt="" width="112" height="112" loading="lazy" onerror="this.style.visibility='hidden'">
  <h3 class="cls-name">{esc(x['name'])}</h3>
  <p class="cls-role">{esc(role)}</p>
  <ul class="cls-bonus">{bonus}</ul>
  <p class="cls-price"><b>{vf[1]} ₽</b> навсегда<small>{f"или {v30[1]} ₽ / 30 дней" if v30 else "только навсегда"}</small></p>
  <a class="cls-buy" href="shop.html#{x['slug']}">В магазин {icon("arrow")}</a>
</article>""")

    steps = "".join(f'<li class="step glow" style="--i:{n}"><span class="step-n">{n + 1}</span><h3>{esc(t)}</h3>{rich(d)}</li>'
                    for n, (t, d) in enumerate(C.STEPS))

    return head(S["title"], S["description"], p, "page-home", path="") + f"""
{nav(p)}
<main id="main">
  <section class="hero" id="top">
    <div class="hero-bg" data-parallax>{photo("img/hero.jpg", "Мир MiddleLands", "hero-photo", p, "castle", eager=True)}</div>
    <canvas class="embers" aria-hidden="true"></canvas>
    <div class="hero-in wrap">
      <p class="hero-kicker"><span class="pulse" aria-hidden="true"></span>{esc(S["season"])} уже идёт · Java {esc(S["version"])}</p>
      <h1 class="hero-title"><span class="logo3d" data-logo3d><img class="hero-logo" src="img/logo.png" alt="{esc(S["name"])}" width="560" height="273" onerror="this.replaceWith(document.createTextNode('{esc(S["name"])}'))"></span><span class="sr">{esc(S["name"])} — {esc(S["season"])}</span></h1>
      <p class="hero-sub">Тёмное средневековое RPG-выживание: живой мир, ремёсла, классы и королевства.</p>
      <div class="hero-panel">
        {ip_switch()}
        {status_widget()}
      </div>
      <div class="hero-links">
        <a class="btn btn-gold" href="shop.html">{icon("shop")}Открыть магазин</a>
        <a class="btn btn-ghost" href="{esc(C.LINKS[2][2])}" target="_blank" rel="noopener">{icon("discord")}Войти в Discord</a>
      </div>
    </div>
    <a class="hero-scroll" href="#about" aria-label="Листать вниз"><span></span></a>
  </section>

  {home_hub()}

  <section class="sec wrap" id="about">
    <header class="sec-head reveal"><p class="eyebrow">О сервере</p><h2 class="h2">Что такое MiddleLands</h2></header>
    <div class="bento">
      <div class="bento-card bento-intro reveal glow">{intro}</div>
      <ul class="bento-facts reveal">{facts}</ul>
    </div>
  </section>

  {home_news()}

  <section class="sec wrap" id="realms">
    <header class="sec-head reveal"><p class="eyebrow">Четыре мира</p><h2 class="h2">Земли</h2></header>
    <div class="realms-grid reveal">{realms}</div>
  </section>

  <section class="sec wrap" id="guides">
    <header class="sec-head sec-head-split reveal">
      <div><p class="eyebrow">{len(C.GUIDES)} гайдов</p><h2 class="h2">Механики сервера</h2></div>
      <p>Всё, чего нет в обычном Minecraft. Выбери раздел и открой подробный гайд.</p>
    </header>
    <div class="chips reveal" role="group" aria-label="Фильтр по категориям">{chips}</div>
    <div class="tiles reveal" data-tiles>{tiles}</div>
  </section>

  <section class="sec events" id="events">
    <div class="wrap">
      <header class="sec-head sec-head-split reveal">
        <div><p class="eyebrow eyebrow-red">По расписанию</p><h2 class="h2">События</h2></div>
        <p>Публичные ивенты с волнами врагов, заданиями и наградами для всех участников. Анонсы — в Telegram и Discord.</p>
      </header>
      <div class="ev reveal">
        <div class="ev-list" role="tablist" aria-label="События" aria-orientation="vertical">{"".join(ev_tabs)}</div>
        <div class="ev-stage glow">{"".join(ev_panels)}</div>
      </div>
    </div>
  </section>

  <section class="sec wrap" id="classes">
    <header class="sec-head sec-head-split reveal">
      <div><p class="eyebrow">{len(privs)} привилегий</p><h2 class="h2">Пути героя</h2></div>
      <p>Собственные сеты брони, умения и команды. Каждую неделю — кейс со своим сетом.</p>
    </header>
    <div class="cls-grid reveal">{"".join(classes)}</div>
    <a class="btn btn-gold btn-center reveal" href="shop.html">{icon("shop")}Все привилегии в магазине</a>
  </section>

  <section class="sec wrap" id="join">
    <header class="sec-head reveal"><p class="eyebrow">Три шага</p><h2 class="h2">Как начать играть</h2></header>
    <ol class="steps reveal">{steps}</ol>
    <div class="join-cta reveal glow">
      <div><h3>Готов к походу?</h3><p>Скопируй адрес и заходи — ресурспак поставится сам.</p></div>
      {ip_switch(compact=True)}
    </div>
  </section>

  <section class="sec wrap" id="community">
    <header class="sec-head reveal"><p class="eyebrow">Сообщество</p><h2 class="h2">Мы на связи</h2></header>
    <div class="reveal">{socials(p)}</div>
  </section>
</main>
{news_cfg(p)}
""" + footer(p, ["js/logo3d.js", "js/news-live.js"])


# ------------------------------------------------------------------ гайды
def guide_nav(prefix, current=""):
    blocks = []
    for grp in C.GROUPS_ORDER:
        items = "".join(
            f'<li><a href="{prefix}guides/{g["slug"]}.html"{" aria-current=page" if g["slug"] == current else ""}>'
            f'{icon(GUIDE_ICON.get(g["slug"], "book"))}<span>{esc(g["title"])}</span></a></li>'
            for g in C.GUIDES if g["group"] == grp)
        blocks.append(f'<p class="side-group">{esc(grp)}</p><ul>{items}</ul>')
    return "".join(blocks)


def sidebar(prefix, current=""):
    return (f'<aside class="side"><a class="side-home" href="{prefix}index.html">{icon("back")}На главную</a>'
            f'<nav aria-label="Гайды">{guide_nav(prefix, current)}</nav></aside>')


def mobile_guides(prefix, current=""):
    """Компактный выбор гайда на телефоне."""
    cur = next((g for g in C.GUIDES if g["slug"] == current), None)
    return (f'<details class="g-mob"><summary>{icon("book")}<span>{esc(cur["title"]) if cur else "Все гайды"}</span>'
            f'<small>{len(C.GUIDES)} гайдов</small></summary><nav aria-label="Гайды">{guide_nav(prefix, current)}</nav></details>')


def search_box(g):
    """Поиск по таблицам гайда (бестиарий, карта руд). Работает без перезагрузки."""
    if not g.get("search"):
        return ""
    return (f'<div class="g-search" role="search"><label for="g-search-input">Поиск по странице</label>'
            f'<input id="g-search-input" type="search" autocomplete="off" placeholder="{esc(g["search"])}">'
            f'<p class="g-search-count" aria-live="polite"></p></div>')


def page_guide(g, i):
    p = "../"
    secs = "".join(f'<section class="g-sec" id="s{n}"><h2>{esc(t)}</h2>{rich(body)}</section>'
                   for n, (t, body) in enumerate(g["sections"], 1))
    toc = "".join(f'<li><a href="#s{n}">{esc(t)}</a></li>' for n, (t, _) in enumerate(g["sections"], 1))
    tips = ("<aside class='g-tips'><h2>Советы</h2><ul>" + "".join(f"<li>{inline(t)}</li>" for t in g["tips"]) + "</ul></aside>") if g["tips"] else ""
    cmds = ("<section class='g-cmds'><h2>Команды</h2><div class='table-wrap'><table><tbody>" + "".join(
        f"<tr><td><code class='cmd'>{esc(c)}</code></td><td>{esc(d)}</td></tr>" for c, d in g["cmds"]) + "</tbody></table></div></section>") if g["cmds"] else ""
    prev_g = C.GUIDES[i - 1] if i > 0 else None
    next_g = C.GUIDES[i + 1] if i + 1 < len(C.GUIDES) else None
    pager = '<nav class="pager" aria-label="Соседние гайды">' + (
        f'<a class="pager-prev glow" href="{prev_g["slug"]}.html"><span>{icon("back")}Назад</span>{esc(prev_g["title"])}</a>' if prev_g else "<span></span>") + (
        f'<a class="pager-next glow" href="{next_g["slug"]}.html"><span>Дальше{icon("arrow")}</span>{esc(next_g["title"])}</a>' if next_g else "") + "</nav>"
    gi = GUIDE_ICON.get(g["slug"], "book")
    return head(f'{g["title"]} — гайд MiddleLands', g["lead"], p, "page-guide", path=f'guides/{g["slug"]}') + f"""
<div class="progress" aria-hidden="true"></div>
{nav(p, "wiki")}
<header class="g-hero">
  <div class="g-hero-bg" data-parallax>{photo(g["img"], "", "g-hero-photo", p, gi)}</div>
  <div class="g-hero-in wrap">
    <p class="crumbs"><a href="{p}index.html">{icon("back")}На главную</a><span>/</span><a href="index.html">Гайды</a><span>/</span>{esc(g["group"])}</p>
    <p class="g-chip">{icon(gi)}{esc(g["group"])} · гайд {i + 1} из {len(C.GUIDES)}</p>
    <h1 class="g-title">{esc(g["title"])}</h1>
    <p class="g-lead">{esc(g["lead"])}</p>
  </div>
</header>
<main id="main" class="guide-layout wrap">
  {sidebar(p, g["slug"])}
  <article class="g-article">
    {mobile_guides(p, g["slug"])}
    {photo(g["img"], g["title"], "g-cover", p, gi)}
    {"<nav class='g-toc' aria-label='На этой странице'><ul>" + toc + "</ul></nav>" if len(g["sections"]) > 2 else ""}
    {search_box(g)}
    {secs}
    {tips}
    {cmds}
    {pager}
  </article>
</main>
""" + footer(p)


def page_guides_index():
    p = "../"
    groups = []
    for grp in C.GROUPS_ORDER:
        items = "".join(
            f'<li><a class="gi-card glow" href="{g["slug"]}.html" data-tilt>'
            f'{photo(g["img"], "", "gi-photo", p, GUIDE_ICON.get(g["slug"], "book"))}'
            f'<span class="gi-body"><span class="gi-title">{esc(g["title"])}</span>'
            f'<span class="gi-lead">{esc(g["lead"])}</span></span></a></li>'
            for g in C.GUIDES if g["group"] == grp)
        groups.append(f'<section class="gi-group reveal"><h2>{icon(GROUP_ICON.get(grp, "book"))}{esc(grp)}</h2><ul>{items}</ul></section>')
    return head("Гайды по механикам — MiddleLands", "Все уникальные механики сервера MiddleLands: от первых шагов до королевств.", p, "page-guide page-guides", path="guides/") + f"""
<div class="progress" aria-hidden="true"></div>
{nav(p, "wiki")}
<header class="g-hero g-hero-index">
  <div class="g-hero-bg" data-parallax>{photo("img/hero.jpg", "", "g-hero-photo", p, "book")}</div>
  <div class="g-hero-in wrap">
    <p class="crumbs"><a href="{p}index.html">{icon("back")}На главную</a><span>/</span>Гайды</p>
    <h1 class="g-title">Гайды</h1>
    <p class="g-lead">Всё, что отличает MiddleLands от обычного Minecraft. Начни с первых шагов — дальше в любом порядке.</p>
  </div>
</header>
<main id="main" class="wrap gi-main">
  {"".join(groups)}
</main>
""" + footer(p)


# ------------------------------------------------------------------ магазин
def _byn(rub):
    v = rub / SD.RUB_PER_BYN
    return (f"{v:.1f}" if v < 100 else f"{v:.0f}").replace(".", ",")


def _price(rub, uah, old_rub=None, old_uah=None):
    old = f'<s class="sp-old">{old_rub} ₽</s>' if old_rub else ""
    oldu = f'<s class="sp-old">{old_uah} ₴</s>' if old_uah else ""
    return (f'<div class="sp-price">'
            f'<span class="sp-rub">{old}<b data-rub>{rub}</b> ₽ <small>≈ <span data-byn>{_byn(rub)}</span> Br</small></span>'
            f'<span class="sp-uah">{oldu}<b data-uah>{uah}</b> ₴</span></div>')


def _buttons(pid, name, code, uah, variant=""):
    mil = f'{SD.MILLIDA}/product/{pid}?server={SD.MILLIDA_SERVER}'
    return (f'<div class="sp-buy">'
            f'<a class="btn btn-gold sp-btn" href="{esc(mil)}" target="_blank" rel="noopener">'
            f'<span class="sp-btn-cur">₽ / Br</span><span class="sp-btn-sub">Оплатить через Millida</span></a>'
            f'<a class="btn btn-ghost sp-btn sp-btn-uah" href="{esc(SD.DONATELLO)}" target="_blank" rel="noopener" '
            f'data-dn data-name="{esc(name)}" data-code="{esc(code)}" data-uah="{uah}" data-variant="{esc(variant)}">'
            f'<span class="sp-btn-cur">₴ Гривны</span><span class="sp-btn-sub">Оплатить через Donatello</span></a></div>')


def _md(text):
    """Описание в стиле Millida: **заголовки** и строки «• »."""
    out, ul = [], []
    def flush():
        if ul: out.append("<ul>" + "".join(f"<li>{inline(x)}</li>" for x in ul) + "</ul>"); ul.clear()
    for ln in text.split("\n"):
        ln = ln.strip()
        if not ln: flush(); continue
        if ln.startswith("• "): ul.append(ln[2:]); continue
        flush()
        m = re.fullmatch(r"\*\*(.+)\*\*", ln)
        out.append(f"<h4>{esc(m.group(1))}</h4>" if m else f"<p>{inline(ln)}</p>")
    flush()
    return "".join(out)


def sp_art(slug, alt, prefix, ico):
    """Картинка товара: свой файл из img/shop/ главнее, иначе — нарисованная обложка."""
    own = f"img/shop/{slug}.png"
    if (ROOT / own).is_file():
        return photo(own, alt, "sp-photo", prefix, ico)
    return photo(f"assets/covers/{slug}.png", alt, "sp-photo is-cover", prefix, ico)


def _priv(p, prefix):
    v30 = p["variants"][0]
    toggle = "".join(
        f'<button type="button" class="sp-var" aria-pressed="{"true" if i == 0 else "false"}" '
        f'data-rub="{rub}" data-uah="{uah}" data-code="{code}" data-label="{esc(lbl)}">{esc(lbl)}<small>{rub} ₽ · {uah} ₴</small></button>'
        for i, (lbl, rub, uah, code) in enumerate(p["variants"]))
    details = (f"**Что входит**\n• Кейс со своим сетом — открывается раз в 7 дней: {p['set']}\n{SD.INCLUDES}\n\n"
               f"**Бонус полного сета**\n" + "\n".join("• " + x for x in p["bonus"]) + "\n\n"
               + ("**Оружие сета**\n" + "\n".join("• " + x for x in p["weapon"]) + "\n\n" if p["weapon"] else "")
               + p["perks"])
    badge = f'<span class="sp-badge">{esc(p["badge"])}</span>' if p.get("badge") else ""
    return f"""<article class="sp-card sp-priv glow" id="{p['slug']}" style="--acc:{p['accent']}" data-product>
  {sp_art(p['slug'], p["name"], prefix, "crown")}
  <div class="sp-body">
    <p class="sp-meta"><span class="sp-tier">Класс {esc(p['tier'])}</span>{badge}</p>
    <h3 class="sp-name">{esc(p['name'])}</h3>
    <p class="sp-short">{esc(p['short'])}</p>
    <p class="sp-lead">{esc(p['lead'])}</p>
    <div class="sp-vars" role="group" aria-label="Срок">{toggle}</div>
    {_price(v30[1], v30[2])}
    {_buttons(p['id'], p['name'], v30[3], v30[2], v30[0])}
    <details class="sp-more"><summary>Что даёт привилегия</summary><div class="sp-desc">{_md(details)}</div></details>
  </div>
</article>"""


def _small(it, prefix, kind="sp-case"):
    return f"""<article class="sp-card {kind} glow" id="{it['slug']}" style="--acc:{it.get('accent', '#f59e0b')}" data-product>
  {sp_art(it['slug'], it["name"], prefix, "star")}
  <div class="sp-body">
    {f'<p class="sp-meta"><span class="sp-badge">{esc(it["badge"])}</span></p>' if it.get("badge") else ""}
    <h3 class="sp-name">{esc(it['name'])}</h3>
    <p class="sp-short">{esc(it.get('short') or it['desc'])}</p>
    {f'<p class="sp-lead">{esc(it["desc"])}</p>' if it.get("short") else ""}
    {_price(it['rub'], it['uah'], it.get('old_rub'), it.get('old_uah'))}
    {_buttons(it['id'], it['name'], it['code'], it['uah'])}
  </div>
</article>"""


def page_shop():
    p = ""
    privs = "".join(_priv(x, p) for x in SD.PRIVILEGES)
    extras = "".join(_small(x, p, "sp-extra") for x in SD.EXTRAS)
    cases = "".join(_small(x, p) for x in SD.CASES)
    s = SD.SUPPORT
    support = f"""<article class="sp-card sp-extra sp-support glow" id="support" style="--acc:#e11d48">
  {sp_art("support", s["name"], p, "star")}
  <div class="sp-body">
    <h3 class="sp-name">{esc(s['name'])}</h3>
    <p class="sp-short">{esc(s['desc'])}</p>
    <div class="sp-buy">
      <a class="btn btn-gold sp-btn" href="{esc(SD.MILLIDA)}/product/{s['id']}?server={SD.MILLIDA_SERVER}" target="_blank" rel="noopener"><span class="sp-btn-cur">₽ / Br</span><span class="sp-btn-sub">Любая сумма от 10 ₽</span></a>
      <a class="btn btn-ghost sp-btn sp-btn-uah" href="{esc(SD.DONATELLO)}" target="_blank" rel="noopener" data-dn data-free data-name="Поддержка сервера" data-code="SUPPORT" data-uah=""><span class="sp-btn-cur">₴ Гривны</span><span class="sp-btn-sub">Любая сумма от 10 ₴</span></a>
    </div>
  </div>
</article>"""
    toc = [("privileges", "Привилегии"), ("compare", "Сравнение"), ("pass", "Боевой пропуск"), ("cases", "Кейсы"), ("how", "Как оплатить в гривнах"), ("faq", "Вопросы")]
    return head("Официальный магазин — MiddleLands", "Привилегии, боевой пропуск и кейсы сервера MiddleLands. Оплата в рублях, белорусских рублях и гривнах.", p, "page-shop", path="shop") + f"""
{nav(p, "shop")}
<main id="main" class="shop wrap">
  <header class="shop-head">
    <p class="crumbs"><a href="index.html">{icon("back")}На главную</a><span>/</span>Магазин</p>
    <h1 class="shop-title">Официальный магазин</h1>
    <p class="shop-lead">Привилегии с собственными сетами, боевой пропуск и кейсы. Каждая покупка продлевает серверу жизнь — спасибо, что поддерживаешь MiddleLands.</p>
    <div class="shop-pay glow">
      <div class="shop-nick">
        <label for="shop-nick-input">Твой ник в Minecraft</label>
        <input id="shop-nick-input" type="text" inputmode="latin" autocomplete="nickname" maxlength="16" placeholder="Например, Steve" spellcheck="false">
        <p class="shop-nick-note">Нужен для оплаты в гривнах: подставим его в форму Donatello. Для Millida ник вводится на её странице.</p>
      </div>
      <ul class="shop-ways">
        <li><b>₽ / Br</b> — оплата через Millida. Цена в белорусских рублях примерная: банк спишет по своему курсу.</li>
        <li><b>₴</b> — оплата через Donatello для игроков из Украины.</li>
      </ul>
    </div>
    <nav class="shop-toc" aria-label="Разделы магазина">{"".join(f'<a href="#{a}">{t}</a>' for a, t in toc)}</nav>
  </header>

  <section class="shop-sec" id="privileges">
    <h2>Привилегии</h2>
    <p class="shop-sec-lead">Классы выстроены лестницей: от C до S+. Каждая следующая включает всё, что дают привилегии ниже.</p>
    <div class="sp-list">{privs}</div>
  </section>

  {priv_compare()}

  <section class="shop-sec" id="pass">
    <h2>Боевой пропуск и поддержка</h2>
    <div class="sp-grid sp-grid-2">{extras}{support}</div>
  </section>

  <section class="shop-sec" id="cases">
    <h2>Кейсы</h2>
    <div class="sp-grid">{cases}</div>
  </section>

  <section class="shop-sec shop-how" id="how">
    <h2>Как оплатить в гривнах</h2>
    <ol class="shop-steps">
      <li><b>Впиши ник</b> в поле вверху страницы. Он сохранится в этом браузере.</li>
      <li><b>Нажми «₴ Гривны»</b> у нужного товара. Откроется Donatello с уже подставленными суммой, ником и названием товара.</li>
      <li><b>Не меняй сумму и сообщение.</b> По ним мы понимаем, что ты купил. Если сумма будет меньше цены, товар не выдадут.</li>
      <li><b>Оплати картой.</b> Товар придёт на сервер после проверки платежа.</li>
    </ol>
  </section>

  <section class="shop-sec" id="faq">
    <h2>Вопросы</h2>
    <details class="shop-q"><summary>Когда придёт покупка?</summary><p>Через Millida — сразу после оплаты. Через Donatello — после проверки платежа, обычно в течение нескольких часов, максимум за сутки.</p></details>
    <details class="shop-q"><summary>Ошибся в нике или покупка не пришла</summary><p>Напиши в Discord в канал поддержки: ник, товар, время и способ оплаты. Разберёмся и выдадим вручную.</p></details>
    <details class="shop-q"><summary>Что значит «30 дней» и «Навсегда»?</summary><p>«30 дней» — привилегия на месяц, потом её можно продлить. «Навсегда» — без срока, пока существует сервер.</p></details>
  </section>
</main>
""" + footer(p, ["js/compare.js"])


# ------------------------------------------------------------------ данные: новости, топы
def news_data():
    f = ROOT / "data" / "news.json"
    if not f.is_file():
        return []
    posts = json.loads(f.read_text(encoding="utf-8")).get("posts", [])
    return sorted(posts, key=lambda x: x["date"], reverse=True)


def tops_data():
    f = ROOT / "data" / "leaderboards.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else {"playtime": [], "balance": [], "donate": []}


MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"]


def ru_date(iso):
    y, m, d = iso[:10].split("-")
    return f"{int(d)} {MONTHS[int(m) - 1]} {y}"


def news_body(text):
    """Текст поста из Discord: **заголовок** строкой, • пункты, абзацы."""
    out, items = [], []
    def flush():
        if items:
            out.append("<ul>" + "".join(f"<li>{inline(x)}</li>" for x in items) + "</ul>")
            items.clear()
    for ln in text.split("\n"):
        ln = ln.strip()
        if not ln:
            flush(); continue
        if ln.startswith("• "):
            items.append(ln[2:]); continue
        flush()
        m = re.match(r"^\*\*(.+)\*\*$", ln)
        out.append(f"<h3>{esc(m.group(1))}</h3>" if m else f"<p>{inline(ln)}</p>")
    flush()
    return "".join(out)


NEWS_CHANNELS = [("news", "Новости", "news"), ("events", "Ивенты", "star")]  # каналы Discord: ключ, подпись, иконка
def news_cfg(prefix=""):
    """Настройки для js/news-live.js: иконки, подписи каналов (живые новости с сервера)."""
    names = {"news", "play", "link", "discord", *NEWS_TAG_ICON.values()}
    cfg = {"prefix": prefix, "channels": [[k, l] for k, l, _ in NEWS_CHANNELS], "tags": NEWS_TAG_ICON,
           "icons": {n: icon(n) for n in sorted(names) if n in ICONS}}
    return "<script>window.MLNewsCfg=" + json.dumps(cfg, ensure_ascii=False).replace("</", "<\\/") + "</script>"


NEWS_TAG_ICON = {"Обновление": "anvil", "Событие": "star", "Анонс": "play", "Сервер": "server", "Команда": "user", "Мир": "globe"}


def news_card(n, prefix="", full=True):
    tag = n.get("tag", "Новости")
    yt = (n.get("link") or {}).get("youtube")
    media = ""
    if yt and full:
        media = (f'<a class="nw-media" href="https://www.youtube.com/watch?v={esc(yt)}" target="_blank" rel="noopener">'
                 f'<img src="https://i.ytimg.com/vi/{esc(yt)}/hqdefault.jpg" alt="Превью видео: {esc(n["title"])}" loading="lazy" width="480" height="360">'
                 f'<span class="nw-play">{icon("play")}</span></a>')
    if full:
        body = news_body(n["body"])
    else:
        plain = " ".join(l.strip("• ").strip() for l in n["body"].split("\n") if l.strip() and not l.strip().startswith("**"))
        body = f'<p>{esc(plain[:160].rsplit(" ", 1)[0])}…</p>'
    link = n.get("link") or {}
    actions = ""
    if full:
        actions = ('<div class="nw-act">' + (f'<a class="btn btn-gold" href="{esc(link["href"])}" target="_blank" rel="noopener">{icon("play")}{esc(link["label"])}</a>' if link.get("href") else "")
                   + f'<a class="btn btn-ghost" href="{esc(n["url"])}" target="_blank" rel="noopener">{icon("discord")}Открыть в Discord</a></div>')
    cls = "nw-card glow" + ("" if full else " nw-short")
    href_open = f'<a class="nw-cover-link" href="{prefix}news.html#n{n["id"]}" aria-label="{esc(n["title"])}"></a>' if not full else ""
    ch = n.get("channel", "news")
    ch_label = dict((k, l) for k, l, _ in NEWS_CHANNELS).get(ch, "Новости")
    return f"""<article class="{cls}" id="n{n['id']}" data-tag="{esc(tag)}" data-channel="{esc(ch)}">{href_open}
  <header class="nw-head">
    <img class="nw-ava" src="{prefix}img/logo-small.png" alt="" width="40" height="40" onerror="this.style.visibility='hidden'">
    <div><p class="nw-author">MiddleLands <span class="nw-bot">{esc(ch_label)}</span></p><time datetime="{esc(n['date'])}">{ru_date(n['date'])}</time></div>
    <span class="nw-tag">{icon(NEWS_TAG_ICON.get(tag, 'news'))}{esc(tag)}</span>
  </header>
  <h2 class="nw-title">{esc(n['title'])}</h2>
  <div class="nw-body">{body}</div>
  {media}{actions}
</article>"""


def fmt_num(v, digits=0):
    s = f"{v:,.{digits}f}".replace(",", " ").replace(".", ",")
    return s


def top_rows(kind, rows):
    out = []
    for r in rows:
        if kind == "playtime":
            val = f'{fmt_num(r["hours"], 1 if r["hours"] < 100 else 0)} ч'
        elif kind == "balance":
            val = f'{fmt_num(r["balance"])} ⛃'
        elif "rub" in r:
            val = f'{fmt_num(r["rub"])} ₽'
        else:
            val = f'<span class="tp-tier">{esc(r["tier"])}</span>{esc(r["rank"])}'
        out.append(f'<li><button type="button" class="tp-row{" is-first" if r["place"] == 1 else ""}" data-nick="{esc(r["nick"])}" aria-pressed="{"true" if r["place"] == 1 else "false"}">'
                   f'<span class="tp-place">{r["place"]}</span>'
                   f'<img class="tp-ava" src="https://mc-heads.net/avatar/{esc(r["nick"])}/32" alt="" width="28" height="28" loading="lazy">'
                   f'<span class="tp-nick">{esc(r["nick"])}</span><span class="tp-val">{val}</span></button></li>')
    return "".join(out)


# ------------------------------------------------------------------ вики
def _plain(t):
    t = re.sub(r"\*\*|`|\[|\]", "", t)
    t = re.sub(r"^\|.*$", " ", t, flags=re.M)
    t = re.sub(r"^(#+ |> |- |\d+\. )", "", t, flags=re.M)
    return re.sub(r"\s+", " ", t).strip()


def page_wiki():
    p = ""
    index = [{"slug": g["slug"], "title": g["title"], "group": g["group"], "lead": g["lead"],
              "icon": GUIDE_ICON.get(g["slug"], "book"),
              "secs": [[t, _plain(b)[:700]] for t, b in g["sections"]] + ([["Советы", _plain(" ".join(g["tips"]))[:500]]] if g["tips"] else [])
              + ([["Команды", " ".join(c + " " + d for c, d in g["cmds"])[:500]]] if g["cmds"] else [])}
             for g in C.GUIDES]
    icons_json = {k: ICONS[k] for k in sorted(set(GUIDE_ICON.values()) | {"book", "arrow"})}
    chips = '<button type="button" class="chip-btn" aria-pressed="true" data-wiki-group="*">' + icon("grid") + f'Все<small>{len(C.GUIDES)}</small></button>' + "".join(
        f'<button type="button" class="chip-btn" aria-pressed="false" data-wiki-group="{esc(gr)}">{icon(GROUP_ICON.get(gr, "book"))}{esc(gr)}'
        f'<small>{sum(1 for g in C.GUIDES if g["group"] == gr)}</small></button>' for gr in C.GROUPS_ORDER)
    cards = "".join(
        f'<li data-group="{esc(g["group"])}"><a class="wk-card glow" href="guides/{g["slug"]}.html" data-tilt>'
        f'<span class="wk-ico">{icon(GUIDE_ICON.get(g["slug"], "book"))}</span>'
        f'<span class="wk-text"><span class="wk-group">{esc(g["group"])} · {len(g["sections"])} разделов</span>'
        f'<span class="wk-title">{esc(g["title"])}</span><span class="wk-lead">{esc(g["lead"])}</span></span>'
        f'{icon("arrow", "ico wk-arr")}</a></li>' for g in C.GUIDES)
    return head("Вики MiddleLands — все механики сервера", "Поиск по всем гайдам MiddleLands: ремёсла, классы, мобы, королевства, команды.", p, "page-wiki", path="wiki") + f"""
{nav(p, "wiki")}
<header class="pg-hero">
  <div class="pg-hero-bg" data-parallax>{photo("img/hero.jpg", "", "g-hero-photo", p, "book")}</div>
  <div class="pg-hero-in wrap">
    <p class="crumbs"><a href="index.html">{icon("back")}На главную</a><span>/</span>Вики</p>
    <h1 class="pg-title">{icon("book", "ico pg-title-ico")}Вики MiddleLands</h1>
    <p class="pg-lead">{len(C.GUIDES)} гайдов и {sum(len(g["sections"]) for g in C.GUIDES)} разделов о механиках сервера. Начни печатать — найдём нужное место в любом гайде.</p>
    <div class="wk-search" role="search">
      {icon("search")}
      <input type="search" id="wiki-q" placeholder="Например: закалка, лихорадка, /k create, шалкер" autocomplete="off" aria-label="Поиск по вики">
      <kbd>/</kbd>
    </div>
  </div>
</header>
<main id="main" class="wk-layout wrap">
  <aside class="side wk-side"><a class="side-home" href="index.html">{icon("back")}На главную</a><nav aria-label="Гайды">{guide_nav(p)}</nav></aside>
  <div class="wk-main">
    <div class="chips" role="group" aria-label="Категории">{chips}</div>
    <p class="wk-count" aria-live="polite" data-wiki-count></p>
    <ol class="wk-results" data-wiki-results hidden></ol>
    <ul class="wk-grid" data-wiki-grid>{cards}</ul>
    <p class="wk-empty" data-wiki-empty hidden>Ничего не нашли. Попробуй другое слово или <a href="ideas.html">предложи статью</a>.</p>
  </div>
</main>
<script type="application/json" id="wiki-index">{json.dumps({"guides": index, "icons": icons_json}, ensure_ascii=False).replace("</", "<\\/")}</script>
""" + footer(p, ["js/wiki.js"])


# ------------------------------------------------------------------ новости
def page_news():
    p = ""
    posts = news_data()
    tags = sorted({x.get("tag", "Новости") for x in posts})
    chips = '<button type="button" class="chip-btn" aria-pressed="true" data-news-tag="*">' + f'Все темы<small>{len(posts)}</small></button>' + "".join(
        f'<button type="button" class="chip-btn" aria-pressed="false" data-news-tag="{esc(t)}">{icon(NEWS_TAG_ICON.get(t, "news"))}{esc(t)}'
        f'<small>{sum(1 for x in posts if x.get("tag") == t)}</small></button>' for t in tags)
    cards = "".join(news_card(x, p) for x in posts)
    tabs = '<button type="button" class="chip-btn" role="tab" aria-selected="true" data-news-ch="*">' + icon("grid") + f'Все<small>{len(posts)}</small></button>' + "".join(
        f'<button type="button" class="chip-btn" role="tab" aria-selected="false" data-news-ch="{k}">{icon(ic)}{l}'
        f'<small>{sum(1 for x in posts if x.get("channel", "news") == k)}</small></button>' for k, l, ic in NEWS_CHANNELS)
    return head("Новости и ивенты MiddleLands", "Обновления, игровые ивенты и анонсы сервера MiddleLands из нашего Discord.", p, "page-news", path="news") + f"""
{nav(p, "news")}
<header class="pg-hero pg-hero-sm">
  <div class="pg-hero-in wrap">
    <p class="crumbs"><a href="index.html">{icon("back")}На главную</a><span>/</span>Новости</p>
    <h1 class="pg-title">{icon("news", "ico pg-title-ico")}Новости</h1>
    <p class="pg-lead">Всё, что выходит в каналах «Новости» и «Игровые ивенты» нашего Discord: обновления, ивенты и анонсы.</p>
    <div class="pg-hero-act"><a class="btn btn-ghost" href="{esc(C.LINKS[2][2])}" target="_blank" rel="noopener">{icon("discord")}Наш Discord</a></div>
  </div>
</header>
<main id="main" class="nw-layout wrap">
  <div class="nw-tabs" role="tablist" aria-label="Каналы">{tabs}</div>
  <div class="chips" role="group" aria-label="Темы">{chips}</div>
  <div class="nw-feed" data-news-feed>{cards}</div>
  <p class="sp-empty" data-news-empty hidden>Здесь пока пусто — загляни во вкладку «Все».</p>
</main>
<script>
(function(){{var st={{ch:'*',tag:'*'}};
function apply(){{var n=0;document.querySelectorAll('.nw-card').forEach(function(c){{
var ok=(st.ch==='*'||(c.getAttribute('data-channel')||'news')===st.ch)&&(st.tag==='*'||c.getAttribute('data-tag')===st.tag);c.hidden=!ok;if(ok)n++}});
document.querySelector('[data-news-empty]').hidden=n>0}}
function pick(sel,attr,v){{document.querySelectorAll(sel).forEach(function(x){{x.setAttribute(attr,String(x.getAttribute(sel.slice(1,-1))===v))}})}}
document.addEventListener('click',function(e){{var b=e.target.closest('[data-news-tag],[data-news-ch]');if(!b)return;
if(b.hasAttribute('data-news-ch')){{st.ch=b.getAttribute('data-news-ch');pick('[data-news-ch]','aria-selected',st.ch);
history.replaceState(null,'',st.ch==='events'?'#events':location.pathname+location.search)}}
else{{st.tag=b.getAttribute('data-news-tag');pick('[data-news-tag]','aria-pressed',st.tag)}}apply()}});
if(location.hash==='#events'){{st.ch='events';pick('[data-news-ch]','aria-selected','events');apply()}}
window.MLNewsFilter=function(t){{if(t)st.tag=t;apply()}};}})();
</script>
{news_cfg(p)}
""" + footer(p, ["js/news-live.js"])


# ------------------------------------------------------------------ топы
TOP_BOARDS = [
    ("donate", "Топ привилегий", "crown", "sit", "Самые высокие пути героя на сервере", "Сидит на троне привилегий"),
    ("playtime", "Топ онлайна", "clock", "lean", "Больше всех часов в Срединных землях", "Не вылезает с сервера"),
    ("balance", "Топ богачей", "coins", "hero", "Самый толстый кошелёк в монетах ⛃", "Хозяин рынка"),
]


TOP_DONORS = ("Топ донатеров", "Больше всех поддержали сервер, в рублях", "Главный меценат сервера")  # то же в js/tops.js


def page_tops():
    p = ""
    d = tops_data()
    boards = []
    for key, title, ico, pose, lead, motto in TOP_BOARDS:
        rows = d.get(key, [])
        if key == "donate" and d.get("donors"):  # суммы в рублях есть с MLWebAPI 1.6.0
            rows, (title, lead, motto) = d["donors"], TOP_DONORS
        first = rows[0]["nick"] if rows else "Steve"
        boards.append(f"""<section class="tp-board glow" data-board="{key}" data-pose="{pose}" style="--i:{len(boards)}">
  <div class="tp-stage" data-tp-stage>
    <img class="tp-fallback" data-skin-fallback src="https://mc-heads.net/body/{esc(first)}/right" alt="" width="120" height="270">
    <span class="tp-crown">{icon("crown")}</span>
  </div>
  <header class="tp-head">
    <span class="tp-ico">{icon(ico)}</span>
    <div><h2>{esc(title)}</h2><p data-tp-lead>{esc(lead)}</p></div>
  </header>
  <p class="tp-leader"><b data-tp-leader>{esc(first)}</b><small data-tp-motto>{esc(motto)}</small><a class="tp-profile" data-tp-profile href="player.html?nick={esc(first)}">{icon("user")}Профиль</a></p>
  <ol class="tp-list" data-tp-list="{key}">{top_rows(key, rows)}</ol>
</section>""")
    return head("Топы игроков — MiddleLands", "Лучшие игроки MiddleLands: топ донатеров, онлайна и богачей с 3D-моделями лидеров.", p, "page-tops", path="tops") + f"""
{nav(p, "tops")}
<header class="pg-hero pg-hero-sm">
  <div class="pg-hero-in wrap">
    <p class="crumbs"><a href="index.html">{icon("back")}На главную</a><span>/</span>Топы игроков</p>
    <h1 class="pg-title">{icon("trophy", "ico pg-title-ico")}Топы игроков</h1>
    <p class="pg-lead">Лидеры сервера в 3D. Нажми на любого игрока в списке — модель над таблицей сменится на его скин.</p>
    <p class="tp-updated" data-tp-updated>Данные на {ru_date(datetime.datetime.fromtimestamp(d.get("updated", 0) / 1000).strftime("%Y-%m-%d")) if d.get("updated") else "—"}</p>
  </div>
</header>
<main id="main" class="tp-layout wrap">
  <div class="tp-grid">{"".join(boards)}</div>
  <p class="tp-note">Топы обновляются с сервера каждые 5 минут. Администрация в топах не участвует.</p>
</main>
""" + footer(p, ["js/tops.js"])


ROOT_BASE = ("<script>(function(){var p=location.pathname.split('/');var root=p[1]==='MiddleLandsSite'?'/MiddleLandsSite/':'/';"
             "document.write('<base href=\"'+root+'\">')})();</script>")


# ------------------------------------------------------------------ страница игрока
PL_BANNERS = [  # (ключ, подпись, картинка или None для узора)
    ("spawn", "Спавн", "img/realm-spawn.jpg"), ("wild", "Дикие земли", "img/realm-wild.jpg"),
    ("nether", "Незер", "img/realm-nether.jpg"), ("end", "Энд", "img/realm-end.jpg"), ("hero", "Замок", "img/hero.jpg"),
    ("kingdoms", "Королевства", "img/guides/kingdoms.jpg"), ("classes", "Классы", "img/guides/classes.jpg"),
    ("smithing", "Кузня", "img/guides/smithing.jpg"), ("mobs", "Чудовища", "img/guides/mobs.jpg"),
    ("fishing", "Рыбалка", "img/guides/fishing.jpg"), ("farming", "Ферма", "img/guides/farming.jpg"),
    ("brewing", "Алхимия", "img/guides/brewing.jpg"), ("survival", "Выживание", "img/guides/survival.jpg"),
    ("events", "Ивенты", "img/guides/events.jpg"),
    ("amber", "Янтарь", None), ("crimson", "Багрянец", None), ("emerald", "Изумруд", None),
    ("night", "Ночь", None), ("frost", "Иней", None), ("violet", "Аметист", None),
]
PL_ACCENTS = [("amber", "Янтарь"), ("crimson", "Багрянец"), ("emerald", "Изумруд"), ("sky", "Небо"),
              ("violet", "Аметист"), ("rose", "Роза"), ("frost", "Иней")]
PL_POSES = [("hero", "Герой"), ("wave", "Привет"), ("cross", "Скрестил руки"), ("think", "Задумался"),
            ("point", "Вперёд!"), ("sit", "Сидит"), ("dance", "Танец"), ("idle", "Стойка")]
PL_SOCIALS = [("tg", "Telegram", "telegram", "ник без @"), ("discord", "Discord", "discord", "ник в Discord"),
              ("youtube", "YouTube", "youtube", "канал без @"), ("twitch", "Twitch", "twitch", "канал"),
              ("tiktok", "TikTok", "tiktok", "ник без @"), ("vk", "ВКонтакте", "vk", "короткий адрес")]


def page_player():
    p = ""
    banners = "".join(
        f'<button type="button" class="pe-banner pl-bn-{k}" data-pe-banner="{k}" aria-pressed="false" title="{esc(t)}"'
        + (f' style="background-image:url({img})"' if img else "") + f'><span>{esc(t)}</span></button>'
        for k, t, img in PL_BANNERS)
    accents = "".join(f'<button type="button" class="pe-acc pl-acc-{k}" data-pe-accent="{k}" aria-pressed="false" title="{esc(t)}"><span class="sr">{esc(t)}</span></button>'
                      for k, t in PL_ACCENTS)
    poses = "".join(f'<button type="button" class="chip-btn" data-pe-pose="{k}" aria-pressed="false">{esc(t)}</button>' for k, t in PL_POSES)
    socials = "".join(f'<label class="field pe-soc">{icon(ico)}<span class="sr">{esc(t)}</span>'
                      f'<input name="{k}" type="text" maxlength="32" spellcheck="false" autocomplete="off" placeholder="{esc(t)} — {esc(ph)}"></label>'
                      for k, t, ico, ph in PL_SOCIALS)
    cfg = {"banners": {k: img for k, _, img in PL_BANNERS},
           "icons": {k: icon(ico) for k, _, ico, _ in PL_SOCIALS} | {n: icon(n) for n in ("crown", "clock", "trophy", "coins", "star", "flame", "shield", "server", "copy", "check", "flag")}}
    page = head("Профиль игрока — MiddleLands", "Страница игрока MiddleLands: скин в 3D, привилегия, время в игре и место в топах.", p, "page-player") + f"""
{nav(p)}
<main id="main" class="pl wrap" data-pl>
  <article class="pl-card" data-pl-card>
    <div class="pl-banner pl-bn-spawn" data-pl-banner>
      <div class="pl-skin" data-pl-skin><img data-skin-fallback alt="" width="150" height="340"></div>
      <div class="pl-chips">
        <span class="pl-chip pl-chip-nick"><img data-pl-head alt="" width="22" height="22"><b data-pl-nick>Загрузка…</b></span>
        <span class="pl-chip" data-pl-online hidden></span>
      </div>
      <div class="pl-tools">
        <button class="pl-tool" type="button" data-pl-share aria-label="Скопировать ссылку на профиль">{icon("link")}</button>
        <button class="pl-tool pl-tool-edit" type="button" data-pl-edit hidden>{icon("palette")}<span>Оформить</span></button>
      </div>
    </div>
    <div class="pl-body">
      <div class="pl-badges" data-pl-badges></div>
      <ul class="pl-socials" data-pl-socials></ul>
      <p class="pl-bio" data-pl-bio hidden></p>
      <dl class="pl-stats" data-pl-stats></dl>
      <p class="pl-msg" data-pl-msg hidden></p>
    </div>
  </article>

  <section class="pe" data-pe hidden aria-labelledby="pe-h">
    <header class="pe-head">
      <h2 id="pe-h">{icon("palette")}Оформление профиля</h2>
      <p>Всё меняется сразу на карточке выше — посмотри и сохрани.</p>
    </header>
    <div class="pe-grid">
      <fieldset class="pe-block pe-wide"><legend>Баннер</legend><div class="pe-banners">{banners}</div></fieldset>
      <fieldset class="pe-block"><legend>Поза модели</legend><div class="pe-poses">{poses}</div></fieldset>
      <fieldset class="pe-block"><legend>Цвет акцента</legend><div class="pe-accents">{accents}</div></fieldset>
      <fieldset class="pe-block">
        <legend>О себе</legend>
        <label class="field"><span class="sr">О себе</span><textarea name="bio" rows="3" maxlength="160" placeholder="Пара слов о себе: чем занят на сервере, в каком королевстве, что ищешь"></textarea></label>
        <p class="pe-count"><span data-pe-count>0</span>/160 · ссылки вырезаются</p>
        <label class="pe-switch"><input type="checkbox" name="showBalance"><span></span>Показывать баланс всем</label>
      </fieldset>
      <fieldset class="pe-block"><legend>Соцсети</legend><div class="pe-socials">{socials}</div></fieldset>
    </div>
    <p class="cab-err" data-pe-err role="alert"></p>
    <div class="pe-act">
      <button class="btn btn-gold" type="button" data-pe-save>{icon("check")}<span>Сохранить</span></button>
      <button class="btn btn-ghost" type="button" data-pe-cancel>Отменить</button>
    </div>
  </section>
</main>
<script type="application/json" id="pl-cfg">{json.dumps(cfg, ensure_ascii=False).replace("</", "<\\/")}</script>
""" + footer(p, ["js/player.js"])
    # /u/Ник отдаёт этот же файл — относительные пути считаем от корня сайта
    return page.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + ROOT_BASE, 1)


# ------------------------------------------------------------------ королевства
def page_kingdoms():
    p = ""
    icons = {n: icon(n) for n in ("users", "flame", "gem", "star", "mountain", "clock", "crown", "user", "coins", "trophy", "shield", "flag", "close", "arrow")
             if n in ICONS}
    return head("Королевства — MiddleLands", "Топ-5 королевств MiddleLands по мощи и по числу участников. Лидеры королевств, их вклад и статистика.",
                p, "page-kingdoms", path="kingdoms") + f"""
{nav(p, "kingdoms")}
<header class="pg-hero pg-hero-sm">
  <div class="pg-hero-in wrap">
    <p class="crumbs"><a href="index.html">{icon("back")}На главную</a><span>/</span>Королевства</p>
    <h1 class="pg-title">{icon("castle", "ico pg-title-ico")}Королевства</h1>
    <p class="pg-lead">Самые сильные и самые многолюдные королевства сервера. Нажми на лидера, чтобы открыть его профиль.</p>
    <p class="tp-updated" data-kg-updated>Загружаем данные с сервера…</p>
  </div>
</header>
<main id="main" class="kg wrap">
  <div class="kg-tabs" role="tablist" aria-label="Рейтинг королевств">
    <button type="button" role="tab" class="chip-btn" id="kg-t-might" aria-controls="kg-list" aria-selected="true" data-kg-tab="might">{icon("flame")}По мощи</button>
    <button type="button" role="tab" class="chip-btn" id="kg-t-members" aria-controls="kg-list" aria-selected="false" tabindex="-1" data-kg-tab="members">{icon("user")}По участникам</button>
  </div>
  <p class="kg-hint" data-kg-hint>Мощь считается как в <code class="cmd">/k top</code>: очки ресурсов + число участников. Королевства-пацифисты в рейтинг мощи не входят.</p>
  <ol class="kg-list" id="kg-list" role="tabpanel" aria-live="polite" data-kg-list>
    {"".join(f'<li class="kg-card is-skeleton" style="--i:{i}"><span class="kg-place">{i + 1}</span><div class="kg-main"><span class="kg-sk"></span><span class="kg-sk kg-sk-s"></span></div></li>' for i in range(5))}
  </ol>
  <p class="tp-note">Данные обновляются с сервера каждые 5 минут. Координаты и территории королевств на сайт не передаются.</p>
</main>

<dialog class="kl" data-kl aria-labelledby="kl-nick">
  <div class="kl-in">
    <button class="kl-x" type="button" data-kl-close aria-label="Закрыть">{icon("close")}</button>
    <div class="kl-skin" data-kl-skin><img data-skin-fallback alt="" width="150" height="340"></div>
    <div class="kl-info">
      <p class="kl-crown" data-kl-role>{icon("crown")}<span></span></p>
      <h2 class="kl-nick" id="kl-nick"><img data-kl-head alt="" width="34" height="34"><span data-kl-name></span></h2>
      <div class="pl-badges" data-kl-badges></div>
      <dl class="pl-stats kl-stats" data-kl-stats></dl>
      <p class="pl-msg" data-kl-msg hidden></p>
      <a class="btn btn-gold" href="player.html" data-kl-full>{icon("user")}Полный профиль</a>
    </div>
  </div>
</dialog>
<script type="application/json" id="kg-icons">{json.dumps(icons, ensure_ascii=False).replace("</", "<\\/")}</script>
""" + footer(p, ["js/kingdoms.js"])


# ------------------------------------------------------------------ поддержка
SUPPORT_SCRIPTS = ["js/support-service.js", "js/support-ui.js"]


def page_support():
    p = ""
    return head("Поддержка — MiddleLands", "Обращения в поддержку сервера MiddleLands.", p, "page-support", robots="noindex") + f"""
{nav(p)}
<header class="pg-hero pg-hero-sm">
  <div class="pg-hero-in wrap">
    <p class="crumbs"><a href="index.html">{icon("back")}На главную</a><span>/</span>Поддержка</p>
    <h1 class="pg-title">{icon("chat", "ico pg-title-ico")}Поддержка</h1>
    <p class="pg-lead">Задай вопрос, сообщи о баге или пожалуйся на нарушителя — хелперы ответят здесь же. В игре то же самое делает <code class="cmd">/help</code>.</p>
  </div>
</header>
<main id="main" class="sp wrap" data-sp>
  <p class="sp-demo" data-sp-demo hidden>Демо-режим: сервер поддержки ещё не подключён, обращения хранятся только в этом браузере.</p>
  <section class="sp-gate" data-sp-gate hidden>
    {icon("lock")}<h2>Войди в личный кабинет</h2>
    <p>Обращения привязаны к твоему игровому нику — так хелпер сразу видит, кто пишет, и может помочь в игре.</p>
    <button class="btn btn-gold" type="button" data-cab-open>{icon("user")}Войти</button>
  </section>
  <div class="sp-layout" data-sp-app hidden>
    <aside class="sp-side">
      <button class="btn btn-gold btn-block" type="button" data-sp-new>{icon("plus")}Новое обращение</button>
      <p class="sp-side-h">Мои обращения</p>
      <ul class="sp-list" data-sp-list><li class="sp-empty">Загружаем…</li></ul>
    </aside>
    <section class="sp-pane" data-sp-pane aria-live="polite">
      <form class="sp-form" data-sp-form hidden novalidate>
        <h2>Новое обращение</h2>
        <fieldset class="sp-cats" data-sp-cats><legend>Тема</legend></fieldset>
        <label class="field"><span>Коротко о проблеме</span><input name="title" type="text" maxlength="80" required placeholder="Например: не могу заправить огненный молот"></label>
        <label class="field"><span>Подробности</span><textarea name="text" rows="6" maxlength="1000" required placeholder="Что делал, что ожидал, что получилось. Для жалобы — ник нарушителя, время и место словами."></textarea></label>
        <div class="sp-tips" data-sp-tips hidden></div>
        <p class="cab-err" data-sp-err role="alert"></p>
        <div class="sp-form-act"><button class="btn btn-gold" type="submit">{icon("send")}<span>Отправить</span></button>
        <button class="btn btn-ghost" type="button" data-sp-cancel>Отмена</button></div>
        <p class="cab-note">Не пиши пароли и коды — стафф их никогда не спрашивает.</p>
      </form>
      <div class="sp-thread" data-sp-thread hidden></div>
      <div class="sp-hello" data-sp-hello>
        {icon("chat")}<p>Выбери обращение слева или создай новое.</p>
      </div>
    </section>
  </div>
</main>
""" + footer(p, SUPPORT_SCRIPTS + ["js/support.js"])


def page_staff():
    p = ""
    return head("Панель поддержки — MiddleLands", "Панель хелперов MiddleLands.", p, "page-staff", robots="noindex") + f"""
{nav(p)}
<main id="main" class="st wrap" data-st>
  <header class="st-head">
    <div><p class="eyebrow">Только для стаффа</p><h1>{icon("shield")}Панель поддержки</h1></div>
    <div class="st-me" data-st-me></div>
  </header>
  <p class="sp-demo" data-sp-demo hidden>Демо-режим: сервер поддержки ещё не подключён — данные ненастоящие и хранятся только в этом браузере.</p>
  <section class="sp-gate" data-st-gate hidden>
    {icon("lock")}<h2 data-st-gate-h>Нет доступа</h2><p data-st-gate-p>Панель доступна хелперам, модераторам и администраторам. Роль проверяет сервер.</p>
    <button class="btn btn-gold" type="button" data-cab-open data-st-login hidden>{icon("user")}Войти</button>
  </section>
  <div data-st-app hidden>
    <div class="st-tabs" role="tablist" aria-label="Разделы панели">
      <button type="button" role="tab" class="chip-btn" aria-selected="true" data-st-tab="queue" id="st-t-queue" aria-controls="st-queue">{icon("chat")}Обращения<span class="cab-badge" data-st-count hidden></span></button>
      <button type="button" role="tab" class="chip-btn" aria-selected="false" tabindex="-1" data-st-tab="shifts" id="st-t-shifts" aria-controls="st-shifts">{icon("clock")}Смены</button>
      <button type="button" role="tab" class="chip-btn" aria-selected="false" tabindex="-1" data-st-tab="stats" id="st-t-stats" aria-controls="st-stats">{icon("trophy")}Статистика</button>
    </div>

    <section id="st-queue" role="tabpanel" aria-labelledby="st-t-queue" class="st-queue">
      <aside class="st-side">
        <div class="st-filters" data-st-filters>
          <div class="st-seg" data-st-status>
            <button type="button" aria-pressed="false" data-v="">Все</button><button type="button" aria-pressed="true" data-v="open">Открыто <i data-c="open"></i></button>
            <button type="button" aria-pressed="false" data-v="work">В работе <i data-c="work"></i></button><button type="button" aria-pressed="false" data-v="closed">Закрыто</button>
          </div>
          <div class="st-row">
            <select data-st-f="line" aria-label="Линия"><option value="2">2-я линия</option><option value="1">1-я линия</option><option value="all">Все линии</option></select>
            <select data-st-f="source" aria-label="Источник"><option value="">Сайт и игра</option><option value="site">С сайта</option><option value="game">Из игры (/help)</option></select>
          </div>
          <div class="st-row">
            <label class="st-check"><input type="checkbox" data-st-f="mine">Мои</label>
            <label class="st-check"><input type="checkbox" data-st-f="unassigned">Никем не взятые <i data-c="unassigned"></i></label>
          </div>
          <input class="st-search" type="search" data-st-f="q" placeholder="Поиск по нику" aria-label="Поиск по нику" spellcheck="false">
        </div>
        <ul class="sp-list st-list" data-st-list><li class="sp-empty">Загружаем…</li></ul>
      </aside>
      <div class="st-work">
        <div class="sp-hello" data-st-hello>{icon("chat")}<p>Выбери обращение из очереди.</p></div>
        <div class="st-ticket" data-st-ticket hidden>
          <div class="sp-thread" data-st-thread></div>
          <aside class="st-card" data-st-card></aside>
        </div>
      </div>
    </section>

    <section id="st-shifts" role="tabpanel" aria-labelledby="st-t-shifts" class="st-shifts" hidden data-st-shifts></section>
    <section id="st-stats" role="tabpanel" aria-labelledby="st-t-stats" class="st-stats" hidden data-st-stats></section>
  </div>
</main>
<dialog class="st-confirm" data-st-confirm>
  <form method="dialog" class="st-confirm-in">
    <h2 data-stc-title>Подтверждение</h2><p data-stc-text></p>
    <label class="field" data-stc-field hidden><span data-stc-label>Сообщение игроку</span><textarea rows="3" maxlength="1000" data-stc-input></textarea></label>
    <label class="field" data-stc-to hidden><span>Кому</span><select class="st-select"></select></label>
    <div class="sp-form-act"><button class="btn btn-gold" value="ok" data-stc-ok>Выполнить</button><button class="btn btn-ghost" value="cancel" formnovalidate>Отмена</button></div>
  </form>
</dialog>
""" + footer(p, SUPPORT_SCRIPTS + ["js/staff.js"])


# ------------------------------------------------------------------ идеи и баги
def page_ideas():
    p = ""
    filters = [("top", "В топе", "up"), ("new", "Новые", "clock"), ("idea", "Идеи", "bulb"), ("bug", "Баги", "bug"), ("done", "Реализовано", "check")]
    tabs = "".join(f'<button type="button" class="chip-btn" aria-pressed="{"true" if k == "top" else "false"}" data-idea-filter="{k}">{icon(i)}{t}</button>'
                   for k, t, i in filters)
    return head("Идеи и баги — MiddleLands", "Предложи идею для сервера MiddleLands или сообщи о баге. Голосуй за лучшие предложения.", p, "page-ideas", path="ideas") + f"""
{nav(p, "ideas")}
<header class="pg-hero pg-hero-sm">
  <div class="pg-hero-in wrap">
    <p class="crumbs"><a href="index.html">{icon("back")}На главную</a><span>/</span>Идеи и баги</p>
    <h1 class="pg-title">{icon("bulb", "ico pg-title-ico")}Идеи и баги</h1>
    <p class="pg-lead">Предлагай, что добавить на сервер, и сообщай о багах. Голосуй за то, что нравится: самые популярные идеи берём в работу первыми.</p>
  </div>
</header>
<main id="main" class="id-layout wrap">
  <section class="id-form-wrap glow" aria-labelledby="id-form-h">
    <h2 id="id-form-h">{icon("sign")}Новое предложение</h2>
    <form class="id-form" data-idea-form novalidate>
      <div class="id-type" role="radiogroup" aria-label="Тип">
        <label><input type="radio" name="type" value="idea" checked><span>{icon("bulb")}Идея</span></label>
        <label><input type="radio" name="type" value="bug"><span>{icon("bug")}Баг</span></label>
      </div>
      <label class="field"><span>Заголовок</span><input name="title" maxlength="80" required placeholder="Коротко: что добавить или что сломалось"></label>
      <label class="field"><span>Описание</span><textarea name="text" rows="5" maxlength="1000" required placeholder="Для бага: где, что делал, что ожидал и что произошло. Для идеи: как это должно работать."></textarea></label>
      <p class="id-author" data-idea-author></p>
      <p class="cab-err" data-cab-err role="alert"></p>
      <button class="btn btn-gold btn-block" type="submit">{icon("arrow")}<span>Отправить</span></button>
      <p class="cab-note" data-idea-mode></p>
    </form>
  </section>
  <section class="id-feed-wrap" aria-labelledby="id-feed-h">
    <h2 id="id-feed-h" class="sr">Предложения игроков</h2>
    <div class="chips" role="group" aria-label="Фильтр">{tabs}</div>
    <ol class="id-feed" data-idea-feed aria-live="polite"><li class="id-loading">Загружаем предложения…</li></ol>
  </section>
</main>
""" + footer(p, ["js/ideas-service.js", "js/ideas.js"])


# ------------------------------------------------------------------ 404
def page_404():
    page = head("Портал никуда не ведёт — MiddleLands", "Такой страницы нет.", "", "page-404", robots="noindex") + f"""
{nav("")}
<main id="main" class="nf">
  <div class="nf-stars" aria-hidden="true"></div>
  <div class="nf-portal" aria-hidden="true">
    <div class="nf-frame">{"".join(f'<i class="nf-eye" style="--k:{k}"></i>' for k in range(12))}</div>
    <div class="nf-void"></div>
  </div>
  <div class="nf-text">
    <p class="eyebrow">Ошибка 404</p>
    <h1>Портал никуда не ведёт</h1>
    <p>Похоже, в рамке не хватает Ока Эндера. Такой страницы нет — вернись на спавн.</p>
    <div class="nf-act"><a class="btn btn-gold" href="index.html">{icon("home")}На главную</a><a class="btn btn-ghost" href="wiki.html">{icon("book")}В вики</a></div>
  </div>
</main>
""" + footer("")
    # GitHub Pages отдаёт 404.html на любой глубине — относительные пути считаем от корня сайта
    return page.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + ROOT_BASE, 1)


# ------------------------------------------------------------------ сравнение привилегий
PRIV_TAGS = {
    "polar": ["pvp", "farm"], "kitsune": ["pvp"], "samurai": ["pvp"], "blackmarket": ["pvp", "farm"],
    "snowman": ["pvp"], "tiki": ["farm"], "shark": ["pvp"], "farmer": ["farm", "craft"], "gatherer": ["farm", "craft"], "fisher": ["craft", "farm"],
}
TAG_NAMES = [("pvp", "PvP", "shield"), ("farm", "Фарм", "skull"), ("craft", "Ремёсла", "anvil")]


def priv_compare():
    privs = sorted(SD.PRIVILEGES, key=lambda x: (TIER_ORDER.index(x["tier"]) if x["tier"] in TIER_ORDER else 9, x["variants"][-1][1]))
    rows = []
    for x in privs:
        vf = x["variants"][-1]
        v30 = x["variants"][0] if len(x["variants"]) > 1 else None
        tags = PRIV_TAGS.get(x["slug"], [])
        tg = "".join(f'<span class="cmp-tag cmp-{t}">{n}</span>' for t, n, _ in TAG_NAMES if t in tags)
        role = x["short"].split("·", 1)[1].strip() if "·" in x["short"] else x["short"]
        rows.append(f'<tr data-tags="{" ".join(tags)}" style="--acc:{x["accent"]}"><th scope="row"><a href="#{x["slug"]}"><span class="cmp-tier">{esc(x["tier"])}</span>{esc(x["name"])}</a></th>'
                    f'<td class="cmp-role">{esc(role)}</td><td>{tg}</td><td class="num">{f'{v30[1]} ₽<small>{v30[2]} ₴</small>' if v30 else '—'}</td>'
                    f'<td class="num"><b>{vf[1]} ₽</b><small>{vf[2]} ₴</small></td></tr>')
    flt = '<button type="button" class="chip-btn" aria-pressed="true" data-cmp="*">' + icon("grid") + 'Все</button>' + "".join(
        f'<button type="button" class="chip-btn" aria-pressed="false" data-cmp="{t}">{icon(i)}{n}</button>' for t, n, i in TAG_NAMES)
    return f"""<section class="shop-sec" id="compare">
    <h2>Сравнить привилегии</h2>
    <p class="shop-sec-lead">Отфильтруй привилегии по стилю игры и сравни цены.</p>
    <div class="cmp glow">
      <div class="chips" role="group" aria-label="Стиль игры">{flt}</div>
      <div class="table-wrap"><table class="cmp-table"><thead><tr><th>Привилегия</th><th>Роль</th><th>Стиль</th><th class="num">30 дней</th><th class="num">Навсегда</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>
    </div>
  </section>"""


# ------------------------------------------------------------------ главная: хаб и новости
def home_hub():
    d = tops_data()
    posts = news_data()
    lead_pt = d.get("playtime", [{}])[0].get("nick", "") if d.get("playtime") else ""
    last = posts[0]["title"] if posts else "Обновления сервера"
    hub = [
        ("wiki.html", "book", "Вики", f"{len(C.GUIDES)} гайдов с поиском", ""),
        ("news.html", "news", "Новости", last, ""),
        ("tops.html", "trophy", "Топы игроков", f"Лидер онлайна — {lead_pt}" if lead_pt else "Лидеры сервера в 3D", ""),
        ("kingdoms.html", "castle", "Королевства", "Топ-5 по мощи и по людям", ""),
        ("ideas.html", "bulb", "Идеи и баги", "Предложи и проголосуй", ""),
        ("shop.html", "shop", "Магазин", "Привилегии, пропуск, кейсы", ""),
        ("#cabinet", "user", "Личный кабинет", "Профиль, скин и пароль", "data-cab-open"),
    ]
    tiles = "".join(
        f'<li style="--i:{n}"><a class="hub-card glow" href="{href}" {attr} data-tilt><span class="hub-ico">{icon3d(ico)}</span>'
        f'<span class="hub-t">{esc(t)}</span><span class="hub-s">{esc(sub)}</span>{icon("arrow", "ico hub-arr")}</a></li>'
        for n, (href, ico, t, sub, attr) in enumerate(hub))
    return f'<nav class="hub wrap" aria-label="Разделы сайта"><ul class="hub-grid reveal">{tiles}</ul></nav>'


def home_news():
    posts = news_data()[:3]
    if not posts:
        return ""
    return f"""<section class="sec wrap" id="news">
    <header class="sec-head sec-head-split reveal">
      <div><p class="eyebrow">Из Discord</p><h2 class="h2">Новости</h2></div>
      <p>Обновления, события и анонсы сервера. <a class="link-more" href="news.html">Все новости {icon("arrow")}</a></p>
    </header>
    <div class="nw-row reveal" data-news-home>{"".join(news_card(x, "", full=False) for x in posts)}</div>
  </section>"""


# ------------------------------------------------------------------ сборка
def build():
    (OUT / "guides").mkdir(parents=True, exist_ok=True)
    shutil.copytree(ROOT / "assets", OUT / "assets", dirs_exist_ok=True)
    shutil.copytree(ROOT / "js", OUT / "js", dirs_exist_ok=True)
    if (ROOT / "img").exists():
        shutil.copytree(ROOT / "img", OUT / "img", dirs_exist_ok=True)
    (OUT / "index.html").write_text(page_index(), encoding="utf-8")
    (OUT / "guides" / "index.html").write_text(page_guides_index(), encoding="utf-8")
    for i, g in enumerate(C.GUIDES):
        (OUT / "guides" / f'{g["slug"]}.html').write_text(page_guide(g, i), encoding="utf-8")
    (OUT / "shop.html").write_text(page_shop(), encoding="utf-8")
    if (ROOT / "data").exists():
        shutil.copytree(ROOT / "data", OUT / "data", dirs_exist_ok=True)
    for name, fn in (("wiki", page_wiki), ("news", page_news), ("tops", page_tops), ("ideas", page_ideas), ("player", page_player), ("kingdoms", page_kingdoms), ("support", page_support), ("staff", page_staff), ("404", page_404)):
        (OUT / f"{name}.html").write_text(fn(), encoding="utf-8")
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    # Cloudflare Pages: красивый адрес профиля /u/Ник → player.html (ник читает js/player.js)
    root = (C.SITE.get("url") or "").rstrip("/")
    if root:
        # без lastmod: сборка должна быть детерминированной (бот новостей коммитит только реальные изменения)
        urls = "".join(f"<url><loc>{root}/{u}</loc>{'<priority>1.0</priority>' if u == '' else ''}</url>\n" for u in dict.fromkeys(SITEMAP))
        (OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "</urlset>\n", encoding="utf-8")
        (OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nDisallow: /player\nDisallow: /u/\nDisallow: /support\nDisallow: /staff\n\nSitemap: {root}/sitemap.xml\n", encoding="utf-8")
    (OUT / "_redirects").write_text("/u/:nick /player 200\n", encoding="utf-8")
    print(f"Готово: {OUT} — {len(C.GUIDES) + 8} страниц")
    if PX_USED:  # цветные иконки подключаются через CSS, чтобы работать с любой глубины
        with (OUT / "assets" / "style.css").open("a", encoding="utf-8") as f:
            f.write("".join(f".px-{n}{{background-image:url(../img/icons/{n}.png?v={ASSET_V})!important}}\n" for n in sorted(PX_USED)))
    if MISSING:
        print(f"Пока без картинок ({len(MISSING)}), вместо них заглушки. Положите файлы в эти пути и пересоберите:")
        for m in sorted(MISSING):
            print("  ", m)


if __name__ == "__main__":
    build()
