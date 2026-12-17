"""Резервная копия новостей: посты из Discord-каналов «Новости» и «Игровые ивенты» → data/news.json.

Живые новости сайт берёт с игрового сервера (MLWebAPI GET /news); этот файл —
запасной вариант и текст для поисковиков. Запускается GitHub Action раз в сутки.

Нужен токен Discord-бота, который состоит на сервере MiddleLands и видит канал.
Токен берётся ТОЛЬКО из переменной окружения DISCORD_BOT_TOKEN
(в GitHub — Settings → Secrets and variables → Actions → DISCORD_BOT_TOKEN).
Никогда не записывайте токен в файлы репозитория: он публичный.

Запуск вручную:  DISCORD_BOT_TOKEN=... python scripts/sync-discord-news.py && python build.py
"""
import datetime
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

GUILD = "1524771596802330724"
CHANNELS = [  # (id канала Discord, ключ, подпись)
    ("1524771597376946190", "news", "Новости"),
    ("1524771597523750955", "events", "Ивенты"),
]
LIMIT = 20
OUT = Path(__file__).resolve().parent.parent / "data" / "news.json"

TAGS = [  # (слова в тексте, тег)
    (("трейлер", "youtube", "youtu.be"), "Анонс"),
    (("обновлен", "фикс", "патч"), "Обновление"),
    (("рестарт", "перезагруз", "технич", "проблем"), "Техработы"),
    (("набор", "ваканси", "администрац"), "Набор"),
    (("ивент", "событи", "праздн", "новогод", "энд", "край"), "Событие"),
]


def fetch(token, channel):
    req = urllib.request.Request(
        f"https://discord.com/api/v10/channels/{channel}/messages?limit=50",
        headers={"Authorization": f"Bot {token}", "User-Agent": "MiddleLandsSite-news-sync (github actions, 1.0)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def clean(text):
    text = re.sub(r"<@[!&]?\d+>|<#\d+>", "", text)          # упоминания
    text = re.sub(r"<a?:(\w+):\d+>", "", text)               # кастомные эмодзи
    text = text.replace("@everyone", "").replace("@here", "")
    text = re.sub(r"^\s*[-*]\s+", "• ", text, flags=re.M)    # маркеры списков
    text = re.sub(r"^#+\s*(.+)$", r"**\1**", text, flags=re.M)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def to_post(m, channel, key):
    text = clean(m.get("content") or "")
    for e in m.get("embeds") or []:
        text = (text + "\n\n" + clean((e.get("title") or "") + "\n" + (e.get("description") or ""))).strip()
    if len(text) < 30:
        return None
    lines = [l for l in text.split("\n") if l.strip()]
    first = re.sub(r"\*\*|__", "", lines[0]).strip(" •:")
    title = first if len(first) <= 70 else first[:67].rsplit(" ", 1)[0] + "…"
    body = "\n".join(lines[1:]) if len(lines) > 1 and len(first) <= 70 else text
    low = text.lower()
    tag = next((t for words, t in TAGS if any(w in low for w in words)), "Новости")
    link = None  # формат сборки: {href, label, youtube?}
    yt = re.search(r"(?:youtu\.be/|youtube\.com/watch\?v=)([\w-]{11})", text)
    if yt:
        link = {"href": f"https://www.youtube.com/watch?v={yt.group(1)}", "label": "Смотреть видео", "youtube": yt.group(1)}
    return {
        "id": m["id"],
        "date": m["timestamp"][:19] + "Z",
        "channel": key,
        "title": title,
        "tag": tag,
        "body": re.sub(r"https?://\S+", "", body).strip(),
        "link": link,
        "url": f"https://discord.com/channels/{GUILD}/{channel}/{m['id']}",
    }


def main():
    token = os.environ.get("DISCORD_BOT_TOKEN", "").strip()
    if not token:
        print("DISCORD_BOT_TOKEN не задан — пропускаю синхронизацию новостей.")
        return 0
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    known = {p["id"]: p for p in old.get("posts", [])}
    posts = []
    for channel, key, _ in CHANNELS:
        try:
            msgs = fetch(token, channel)
        except Exception as e:  # один канал недоступен — второй всё равно обновим
            print(f"Канал {key}: ошибка {e}")
            msgs = []
            posts += [p for p in known.values() if p.get("channel", "news") == key]
            continue
        for m in msgs:
            p = to_post(m, channel, key)
            if not p:
                continue
            # уже опубликованный пост оставляем как есть — в news.json его могли поправить руками
            posts.append(dict(known[p["id"]], channel=key) if p["id"] in known else p)
    posts = sorted(posts, key=lambda x: x["date"], reverse=True)[:LIMIT]
    if not posts:
        print("В каналах нет подходящих постов — news.json не трогаю.")
        return 0
    if [p["id"] for p in old.get("posts", [])] == [p["id"] for p in posts]:
        print("Новых постов нет.")
        return 0
    OUT.write_text(json.dumps({
        "source": "discord", "channels": [{"id": k, "label": l} for _, k, l in CHANNELS],
        "updated": datetime.date.today().isoformat(), "posts": posts,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Записано постов: {len(posts)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
