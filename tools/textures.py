"""Рисует пиксельные текстуры сайта в img/tex/ (свои, не из игры). Запуск: python tools/textures.py
   Один блок = 16 px, на сайте показывается в 3 раза крупнее (48 px)."""
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "img" / "tex"
OUT.mkdir(parents=True, exist_ok=True)
R = np.random.default_rng(27)
B = 16


def hexs(*a): return np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h in a], float)


def blot(n=B, cells=4):
    """Пятнистый шум 0..1: крупные пятна + мелкое зерно."""
    k = R.random((cells, cells)); y, x = np.mgrid[0:n, 0:n] * cells // n
    sh = R.integers(-1, 2, (n, n))
    return np.clip(k[y, np.clip(x + (sh == 1) * (x < cells - 1), 0, cells - 1)] * .55 + R.random((n, n)) * .45, 0, .999)


def paint(noise, pal): return pal[(noise * len(pal)).astype(int)]


DIRT = hexs("2a1b12", "332115", "3d2819", "48301e", "53391f")
STONE = hexs("0d0f14", "101218", "13161d", "161a22", "1a1e27")
NETH = hexs("1a080d", "220a11", "2b0d15", "35101a", "42151e")
BED = hexs("050608", "0a0b0e", "101217", "1b1e25", "2a2e37")
GRASS = hexs("35521f", "3f6126", "4a712c", "568334")
SNOW = hexs("c3d0de", "d6e0ea", "e6edf4", "f4f8fb")


def dirt():
    t = paint(blot(), DIRT)
    for _ in range(R.integers(0, 3)):
        y, x = R.integers(1, 14, 2); t[y, x:x + 2] = (96, 84, 72)
    return t


def stone(ore=None):
    n = blot(cells=4); t = paint(n, STONE)
    # скол и тень по краям блока, чтобы читалась кладка
    t[0] = t[0] * 1.22; t[:, 0] = t[:, 0] * 1.12; t[-1] *= .72; t[:, -1] *= .8
    for _ in range(R.integers(1, 3)):
        y, x = R.integers(3, 12, 2)
        for s in range(R.integers(3, 6)): t[min(15, y + s // 2), min(15, x + s)] = (10, 12, 16)
    if ore is not None:
        for _ in range(R.integers(5, 8)):
            y, x = R.integers(2, 13, 2)
            t[y, x] = ore[2] * .62; t[y, x + 1] = ore[1] * .62; t[y + 1, x] = ore[1] * .62; t[y + 1, x + 1] = ore[0] * .6
    return t


def nether(q=False):
    t = paint(blot(cells=5), NETH); t[-1] *= .7; t[:, -1] *= .8
    if q:
        for _ in range(4):
            y, x = R.integers(2, 13, 2); t[y, x:x + 2] = (128, 60, 44); t[y + 1, x] = (90, 36, 30)
    return t


def bedrock(): return paint(blot(cells=5), BED)


def save(name, a, alpha=None, colors=48):
    a = np.clip(a, 0, 255).astype(np.uint8)
    if alpha is not None:
        Image.fromarray(np.dstack([a, alpha.astype(np.uint8)])).quantize(colors, method=2, dither=0).save(OUT / name, optimize=True)
    else:
        Image.fromarray(a).quantize(colors, dither=0).save(OUT / name, optimize=True)


def grid(w, h, fn):
    a = np.zeros((h * B, w * B, 3)); al = np.zeros((h * B, w * B))
    for j in range(h):
        for i in range(w):
            t = fn(i, j)
            if t is None: continue
            t, m = t if isinstance(t, tuple) else (t, None)
            a[j * B:j * B + B, i * B:i * B + B] = t; al[j * B:j * B + B, i * B:i * B + B] = 255 if m is None else m
    return a, al


# --- камень с редкими рудами (фон страницы) --------------------------------------------------
ORES = {"coal": hexs("050506", "08090b", "24272e"), "iron": hexs("3b2a22", "57402f", "6d5443"), "gold": hexs("5a3a0a", "8a5c10", "b07d1c"),
        "emer": hexs("0a3a2a", "0f5a40", "1a7a58"), "dia": hexs("12404a", "1b626f", "2f8794"), "red": hexs("3a0a0e", "5c1016", "84202a")}
spots = {(2, 3): "coal", (3, 3): "coal", (3, 4): "coal", (11, 1): "iron", (12, 1): "iron", (7, 9): "gold", (8, 10): "gold", (13, 7): "dia", (13, 8): "dia", (1, 12): "red", (2, 12): "red", (10, 14): "emer", (5, 14): "coal", (6, 6): "iron"}
a, _ = grid(16, 16, lambda i, j: stone(ORES[spots[i, j]] if (i, j) in spots else None))
save("stone.png", a, colors=64)
a, _ = grid(8, 8, lambda i, j: nether((i * 5 + j * 3) % 13 == 0)); save("nether.png", a)
a, _ = grid(8, 4, lambda i, j: bedrock()); save("bedrock.png", a, colors=16)
a, _ = grid(4, 4, lambda i, j: dirt()); save("dirt.png", a, colors=24)

# --- рваные переходы между слоями: блоки поверх прозрачности ----------------------------------
W = 40
p = [1, 1, .78, .5, .22]
a, al = grid(W, 5, lambda i, j: dirt() if R.random() < p[j] else None); save("dirt-edge.png", a, al)
p = [.2, .5, .8, 1]
a, al = grid(W, 4, lambda i, j: nether() if R.random() < p[j] else None); save("nether-edge.png", a, al)
p = [.18, .55, 1]
a, al = grid(W, 3, lambda i, j: bedrock() if R.random() < p[j] else None); save("bedrock-edge.png", a, al, 24)

# --- лава: 4 кадра друг под другом -------------------------------------------------------------
LAVA = hexs("9c2f08", "c2440a", "e0640f", "f28a1c", "fdb63a")
y, x = np.mgrid[0:16, 0:64]; fr = []
for f in range(4):
    ph = f / 4 * 2 * np.pi
    v = np.sin(x * 2 * np.pi / 32 + ph) + np.sin((x + y * 2) * 2 * np.pi / 64 - ph) + np.sin(y * 2 * np.pi / 16 + np.sin(x * 2 * np.pi / 64) * 2 + ph)
    fr.append(paint(np.clip(np.floor((v + 3) / 6 * 10) / 10, 0, .99), LAVA))
save("lava.png", np.vstack(fr), colors=8)

# --- поверхность: холмы, ели, факелы ------------------------------------------------------------
H = 9
hgt = np.array([1, 1, 2, 2, 2, 1, 1, 1, 1, 2, 2, 3, 3, 2, 2, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 2, 3, 3, 3, 2, 2, 1, 1, 1, 1, 2, 2, 1, 1, 1])
TREES = {3: 5, 12: 5, 27: 5, 35: 4}


def terrain(winter):
    global R
    R = np.random.default_rng(5)
    top = SNOW * .72 if winter else GRASS * .8
    a = np.zeros((H * B, W * B, 3)); al = np.zeros((H * B, W * B))

    def put(i, j, t, m=None):
        i %= W
        m = np.ones((B, B), bool) if m is None else m
        s = a[j * B:j * B + B, i * B:i * B + B]; s[m] = t[m]; al[j * B:j * B + B, i * B:i * B + B][m] = 255

    LEAF = hexs("10231b", "152d21", "1a3727", "20422d"); LOG = hexs("22160d", "2b1c11", "352315")
    for i, th in TREES.items():
        g = H - hgt[i]
        for k in range(1, th + 1): 
            t = paint(blot(), LOG)
            if k == 1: put(i, g - k, t, np.tile((np.arange(16) > 3) & (np.arange(16) < 12), (16, 1)))
        for k in range(2, th + 1):
            wd = 1 if k in (2, 4) and k < th else 0
            for d in range(-wd, wd + 1):
                t = paint(blot(), LEAF); m = R.random((16, 16)) > .1
                if winter: cap = 2 + R.integers(0, 3, 16); m |= (np.arange(16)[:, None] < 3); t[np.arange(16)[:, None] < cap[None]] = SNOW[1] * .62 if (d or k == th) else t[0, 0]
                put(i + d, g - k, t, m)
    for i in range(W):
        for j in range(H - hgt[i], H):
            t = dirt()
            if j == H - hgt[i]:
                lim = 3 + R.integers(0, 3, 16); m = np.arange(16)[:, None] < lim[None]
                t[m] = paint(blot(), top)[m]; t[0] = np.minimum(t[0] * 1.15, 255)
            put(i, j, t)
        if i not in TREES and (i - 1) not in TREES and (i + 1) not in TREES and R.random() < .45:
            m = np.zeros((16, 16), bool)
            for x0 in R.integers(1, 15, 5): m[16 - R.integers(3, 8):, x0] = True
            put(i, H - hgt[i] - 1, paint(blot(), (SNOW * .6 if winter else GRASS * .75)), m)
    save("land-winter.png" if winter else "land.png", a, al, 64)


terrain(False); terrain(True)

# --- снеговик для привилегии «Снеговичок», 16×16 --------------------------------------------------
ART = """
................
......kkkk......
......krrk......
.....kkkkkk.....
.....wwwwws.....
.....wkwwks.....
.....wwoooS.....
.....wwwwss.....
..b.rrrrrrr.b...
...bwwwwrwsb....
...wwwkwrwss....
...wwwwwwwss....
...wwwkwwwss....
...wwwwwwwsS....
....wwwwwssS....
................"""
C = dict(k="1b1d26", r="d8263f", w="f4f9ff", s="c3d6ea", S="92acc8", o="f28a1c", b="6b4526")
px = np.zeros((16, 16, 4), np.uint8)
for j, row in enumerate(ART.strip("\n").split("\n")):
    for i, ch in enumerate(row):
        if ch in C: px[j, i] = [int(C[ch][k:k + 2], 16) for k in (0, 2, 4)] + [255]
f = OUT.parent.parent / "assets" / "classes" / "snowman.png"
if not f.exists(): Image.fromarray(px).resize((128, 128), 0).save(f, optimize=True)
for q in sorted(OUT.iterdir()): print(q.name, Image.open(q).size, q.stat().st_size)
