"""Забирает последние посты из Discord-канала «новости» в data/news.json.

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
CHANNEL = "1524771597376946190"
LIMIT = 12
OUT = Path(__file__).resolve().parent.parent / "data" / "news.json"

TAGS = [  # (слова в тексте, тег)
    (("трейлер", "youtube", "youtu.be"), "Анонс"),
    (("обновлен", "фикс", "патч"), "Обновление"),
    (("рестарт", "перезагруз", "технич", "проблем"), "Техработы"),
    (("набор", "ваканси", "администрац"), "Набор"),
    (("ивент", "событи", "праздн", "новогод", "энд", "край"), "Событие"),
]


def fetch(token):
    req = urllib.request.Request(
        f"https://discord.com/api/v10/channels/{CHANNEL}/messages?limit=50",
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


def to_post(m):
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
    link = None
    yt = re.search(r"(?:youtu\.be/|youtube\.com/watch\?v=)([\w-]{11})", text)
    if yt:
        link = f"https://www.youtube.com/watch?v={yt.group(1)}"
    return {
        "id": m["id"],
        "date": m["timestamp"][:19] + "Z",
        "title": title,
        "tag": tag,
        "body": re.sub(r"https?://\S+", "", body).strip(),
        "link": link,
        "url": f"https://discord.com/channels/{GUILD}/{CHANNEL}/{m['id']}",
    }


def main():
    token = os.environ.get("DISCORD_BOT_TOKEN", "").strip()
    if not token:
        print("DISCORD_BOT_TOKEN не задан — пропускаю синхронизацию новостей.")
        return 0
    posts = [p for p in (to_post(m) for m in fetch(token)) if p][:LIMIT]
    if not posts:
        print("В канале нет подходящих постов — news.json не трогаю.")
        return 0
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    if [p["id"] for p in old.get("posts", [])] == [p["id"] for p in posts]:
        print("Новых постов нет.")
        return 0
    OUT.write_text(json.dumps({
        "source": "discord", "channel": "новости",
        "updated": datetime.date.today().isoformat(), "posts": posts,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Записано постов: {len(posts)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
