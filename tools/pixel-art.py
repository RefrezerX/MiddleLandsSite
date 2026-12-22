"""Рисует цветные пиксельные иконки и обложки магазина. Запуск: python tools/pixel-art.py
   ICONS — рисунки 16×16 буквами-материалами; свет, тень и контур добавляются сами.
   Иконки      → img/icons/<имя>.png        (32×32)
   3D-предметы → img/icons/3d/<имя>.png     (для плиток на главной)
   Обложки     → assets/covers/<slug>.png   (запасные: файл img/shop/<slug>.png всегда главнее)"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
M = {  # материал: светлый, средний, тёмный
    "g": "ffe58a f7b52c b86a12", "y": "fffbd0 ffe05a f0a326", "o": "ffc06a f58220 b04a10", "r": "ff8a7a e0393e 8f1c33", "R": "a83246 7a1c30 4c1022",
    "w": "d79a5c a4683a 6b3d22", "d": "7a4a2c 57321f 361d14", "n": "fffaea f0dfb8 bf9f6c", "s": "b4bccd 7d879c 4d556a", "S": "7c86a0 4e566c 2e3345",
    "i": "ffffff d3dcea 8f9db8", "k": "4a4f63 2a2d3b 171822", "b": "8ec5ff 3f82e8 2448a0", "c": "b8fbff 3fd2e6 1a86a8", "e": "b6f27a 5fbf3c 2c7a34",
    "l": "5fae5a 2f7a44 17492f", "p": "e2a6ff a452e8 5d2799", "h": "ffffff f1f6ff b9cbe6", "f": "ffd9b0 eeb184 bd7750", "m": "ffb0d8 f0609e a52c6c"}
M = {k: [tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) for h in v.split()] for k, v in M.items()}

ART = {
"home": """
.......rr...ss..
......rrrr..ss..
.....rrrrrr.ss..
....rrrrrrrrss..
...rrrrrrrrrrs..
..rrrrrrrrrrrr..
.rrrrrrrrrrrrrr.
...nnnnnnnnnn...
...nyynndddnn...
...nyynndddnn...
...nnnnndgdnn...
...nnnnndddnn...
...ssssssssss...""",
"book": """
...pppppppppp...
..pppppppppppp..
..pkppggggpppp..
..pkpgppppgppp..
..pkpgpyypgppp..
..pkpgpyypgppp..
..pkpgppppgppp..
..pkppggggpppp..
..pkpppppppppp..
..pkpppppppppp..
..pnnnnnnnnnnn..
..pnnnnnnnnnnn..
..pppppppppppp..""",
"news": """
.nnnnnnnnnnn....
.nkkkkkkkkkn....
.nnnnnnnnnnnss..
.nbbbbnkkknnss..
.nbbbbnnnnnnss..
.nbbbbnkkknnss..
.nbbbbnnnnnnss..
.nnnnnnnnnnnss..
.nkkkkkkkknnss..
.nnnnnnnnnnnss..
.nkkkkkknnnnss..
.nnnnnnnnnnnss..
..sssssssssss...""",
"trophy": """
...gggggggggg...
.gggggggggggggg.
.g.ggggyyggggrg.
.g.gggyyyygggrg.
.gggggyyyyggggg.
..gggggyyggggg..
....gggggggg....
.....gggggg.....
......gggg......
.......gg.......
......gggg......
....dddddddd....
....dggggggd....
....dddddddd....""",
"castle": """
.......rr.......
.s.s.s.rrrs.s.s.
.sssss.rr.sssss.
.sssss.d..sssss.
.sskss.d..sskss.
.sskssssssskss..
.ssssssssssssss.
.ssssssssssssss.
.ssssskkkksssss.
.sssskddddkssss.
.sssskddddkssss.
.sssskddddkssss.
.sssskddddkssss.
.SSSSSSSSSSSSSS.""",
"bulb": """
.....yyyyyy.....
....yyyyyyyy....
...yyhhyyyyyy...
...yhhyyyyyyy...
...yhyyyyyyyy...
...yyyoyyoyyy...
...yyyyooyyyy...
....yyyooyyy....
.....yyooyy.....
.....yyooyy.....
.....ssssss.....
.....iiiiii.....
.....ssssss.....
......kkkk......""",
"shop": """
................
..wwwwwwwwwwww..
.gwwwwwwwwwwwwg.
.wwwwwwwwwwwwww.
.wwwwwwwwwwwwww.
.dddddggggddddd.
.gwwwwgkkgwwwwg.
.wwwwwggggwwwww.
.wwwwwwwwwwwwww.
.wwwwwwwwwwwwww.
.gwwwwwwwwwwwwg.
.dddddddddddddd.""",
"user": """
....eeeeeeee....
...eeeeeeeeee...
..eeeeeeeeeeee..
..eelllllllllee.
..eelffffffflee.
..eeffffffffflee
..eefkffffkffee.
..eefkffffkffee.
..eeffffffffflee
..eeeffnnnffeee.
...eeeffffeeee..
..eeegeeeeegeee.
.eeeeeggggeeeee.
.eeeeeeeeeeeeee.""",
"cube": """
.......ee.......
.....eeeeee.....
...eeeeeeeeee...
.eeeeeeeeeeeeee.
.leeeeeeeeeeeel.
.wlleeeeeeeelld.
.wwwlleeeellddd.
.wwnwwlllldddsd.
.wwwwwwwddddddd.
.wwwwwnwdsddddd.
.wnwwwwwddddddd.
..wwwwwwdddddd..
....wwwwdddd....
......wwdd......""",
"mountain": """
.......hh.......
......hhhh......
.....hhhhhh.....
.....hshhsh.....
....sssshsss....
....ssssssss.h..
...ssssssssshhh.
...sssssssssshs.
..ssssssssssssss
..ssssssssssssss
.ssslsssslsssss.
.lleellleeelleel
.eeeeeeeeeeeeee.
.eeeeeeeeeeeeee.""",
"download": """
......cccc......
......cccc......
......cccc......
......cccc......
...cccccccccc...
....cccccccc....
.....cccccc.....
.ww...cccc...ww.
.ww....cc....ww.
.ww..........ww.
.wwwwwwwwwwwwww.
.wwwwwggggwwwww.
.dddddddddddddd.""",
"mic": """
.....iiiiii.....
....iSiiSiii....
....iiSiiSii....
....iSiiSiii....
....iiSiiSii....
....rrrrrrrr....
.s..kkkkkkkk..s.
.s..kkkkkkkk..s.
.ss..kkkkkk..ss.
..ss..kkkk..ss..
...ssssssssss...
.......ss.......
.......ss.......
.....ssssss.....""",
"sign": """
.wwwwwwwwwwww...
.wwwwwwwwwwwww..
.wwddddddddwwww.
.wwwwwwwwwwwwwww
.wwdddddwwwwwww.
.wwwwwwwwwwwww..
.wwwwwwwwwwww...
......dd........
......dd........
......dd........
......dd........
....e.dd.e......
...eeeddeeee....
..eeeeeeeeeee...""",
"flask": """
......wwww......
......wwww......
......iiii......
......ihhi......
......ihhi......
.....iihhii.....
....iihhhhii....
...iimmmmmmii...
..iimmhmmmmmii..
..immmmmmhmmmi..
..immhmmmmmmmi..
..iimmmmmmmmii..
...iiiiiiiiii...""",
"anvil": """
..........dd....
.........dddSSS.
..........dSSSS.
...........dSSS.
.sssssssssssss..
.ssssssssssssss.
..sssssssssssss.
....ssssssss....
......ssss......
......ssss......
.....ssssss.....
...ssssssssss...
...ssssssssss...""",
"pot": """
....h....h......
.....h....h.....
....h....h......
......kk........
...iiiiiiiiii...
..ssssssssssss..
s.ssssssssssss.s
ssssssssssssssss
..ssssssssssss..
..ssssssssssss..
...ssssssssss...
..o.rroorroo.o..
...roorroorro...
..dddddddddddd..""",
"mug": """
...hhhhhhhh.....
..hhhhhhhhhh....
..hhhhhhhhhh....
..wgghhggggwww..
..wggghggggw.ww.
..wgyggggygw..w.
..wggggyggww..w.
..wgyggggggw..w.
..wgggygggw..ww.
..wggggggygwww..
..wgyggggggw....
..wwwwwwwwww....
..dddddddddd....""",
"sprout": """
.........e..e...
......e..ee.e...
......ee.eeee.e.
.......eeeeeee..
........eeeee...
.......oooeeee..
......oooooee...
.....oodoooo....
....oooooooo....
....ooooodo.....
...oodoooo......
...ooooo........
..oooo..........
..oo............""",
"fish": """
................
......bbbb......
.....bbbbbbb....
b...ccbcbbbbbb..
bb.cccccbcbbbbb.
bbccccccccbbkhb.
.bcccccccccbbbb.
.bhhhcchccccbbbb
bbhhhhhhhhcccbb.
bb..hhhhhhhhhh..
b.....bbbhhh....
......bbb.......
................""",
"shield": """
.gg....gg....gg.
.gggggggggggggg.
.gbbbbbiibbbbbg.
.gbbbbbiibbbbbg.
.gbbbbbiibbbbbg.
.giiiiiiiiiiiig.
.giiiiiyyiiiiig.
.gbbbbbiibbbbbg.
.gbbbbbiibbbbbg.
..gbbbbiibbbbg..
..gbbbbiibbbbg..
...ggbbiibbgg...
.....ggiigg.....
.......gg.......""",
"target": """
.....rrrrrr.....
...rrrrrrrrrr...
..rrhhhhhhhhrr..
..rhhhhhhhhhhr..
.rrhhrrrrrrhhrr.
.rhhrrrrrrrrhhr.
.rhhrrryyrrrhhr.
.rhhrrryyrrrhhr.
.rhhrrrrrrrrhhr.
.rrhhrrrrrrhhrr.
..rhhhhhhhhhhr..
..rrhhhhhhhhrr..
...rrrrrrrrrr...
.....rrrrrr.....""",
"skull": """
...nnnnnnnnnn...
..nnnnnnnnnnnn..
.nnnnnnnnnnnnnn.
.nnnnnnnnnnnnnn.
.nnkkkknnkkkknn.
.nnkkkknnkkkknn.
.nnkrkknnkrkknn.
.nnnnnnkknnnnnn.
..nnnnnkknnnnn..
...nnnnnnnnnn...
...nknnknnknn...
...nknnknnknn...
....nnnnnnnn....""",
"flag": """
..gg............
..ddrrrr........
..ddrrrrrr.rrrr.
..ddrrrrrrrrrrr.
..ddrrryyrrrrr..
..ddrryyyyrrr...
..ddrrryyrrrrr..
..ddrrrrrrrrrrr.
..ddrrrrrr.rrrr.
..ddrrrr........
..dd............
..dd............
..dd............
.ssss...........""",
"wheel": """
.....kkkkkk.....
...kkkkkkkkkk...
..kkkiiiiiikkk..
..kkiiSiiSiikk..
.kkiiiSiiSiiikk.
.kkiSSirriSSikk.
.kkiiirrrriiikk.
.kkiiirrrriiikk.
.kkiSSirriSSikk.
.kkiiiSiiSiiikk.
..kkiiSiiSiikk..
..kkkiiiiiikkk..
...kkkkkkkkkk...
.....kkkkkk.....""",
"coins": """
.......yyyyyy...
......ygggggggy.
......ygggggggy.
......oyyyyyyyo.
......ogggggggo.
.yyyyyyyyyyyyyo.
ygggggggyggggggo
ygggggggyyyyyyyo
oyyyyyyyogggggo.
ogggggggoyyyyyo.
oyyyyyyyogggggo.
ogggggggooooooo.
.ooooooo........""",
"campfire": """
.......o........
......oo...o....
...o..ooo..o....
...oo.oyoo......
....ooyyoo.oo...
...ooyyyyooo....
...oyyhhyyyo....
...oyhhhhyyo....
....oyhhyyo.....
.dd..oyyo...dd..
..dddd.ddddd....
....wwwwwwdd....
..wwwwddwwwwww..
.ss.ss..ss.ss.s.""",
"globe": """
.....bbbbbb.....
...bbeebbbbbb...
..beeeeebbbbbb..
..eeeeeebbeebb..
.beeeeebbeeeebb.
.bbeeebbbeeeeeb.
.bbbeebbbbeeeeb.
.bbbbeebbbbeebb.
.bbbbeeebbbebbb.
.bbbbeeebbbbbbb.
..bbbeebbbbeeb..
..bbbebbbbbbbb..
...bbbhhhhbbb...
.....bbbbbb.....""",
"ticket": """
................
.gggggggggggggg.
.gppppppkpppppg.
.gppppppkpyyppg.
..gpyyppkyyyyg..
..gyyyypkpyypg..
..gyyyypkyyyyg..
..gpyyppkpyypg..
.gppppppkpyyppg.
.gppppppkpppppg.
.gggggggggggggg.
................""",
"heart": """
................
..rrrr....rrrr..
.rrrrrr..rrrrrr.
.rhhrrrrrrrrrrr.
.rhhrrrrrrrrrrr.
.rrrrrrrrrrrrrr.
.rrrrrrrrrrrrrr.
..rrrrrrrrrrrr..
...rrrrrrrrrr...
....rrrrrrrr....
.....rrrrrr.....
......rrrr......
.......rr.......""",
"chair": """
...ww....ww.....
...wwwwwwww.....
...wrrrrrrw.....
...wrrrrrrw.....
...wrrrrrrw.....
...wwwwwwww.....
...ww....ww.....
...rrrrrrrrrr...
..rrrrrrrrrrrr..
..wwwwwwwwwwww..
..ww........ww..
..ww..ww..w.ww..
..dd..dd....dd..""",
"scroll": """
..nnnnnnnnnnnn..
.nssnnnnnnnnnnn.
.nnnnnnnnnnnn...
...nnkkkkkknn...
...nnnnnnnnnn...
...nnkkkkknnn...
...nnnnnnnnnn...
...nnkkkkkknn...
...nnnnnnnnnn...
...nnnnnrrnnn...
..nnnnnrrrrnnnn.
.nnnnnnnrrnnnssn
..nnnnnnnnnnnnn.""",
"armor": """
.bbb........bbb.
.bbbbb....bbbbb.
.bggbbbbbbbbggb.
.bbbbbbbbbbbbbb.
.bbbbbbggbbbbbb.
.bb.bbgccgbb.bb.
....bbgccgbb....
....bbbggbbb....
....bbbbbbbb....
....bbbbbbbb....
....gggggggg....
....bbbbbbbb....
....bbbbbbbb....""",
"sword": """
.............ii.
............iii.
...........iii..
..........iii...
.........iii....
........iii.....
..g....iii......
..gg..iii.......
...ggiii........
....ggi.........
....dggg........
...dd..gg.......
.rdd............
.rr.............""",
"wheat": """
......y..y......
...y..gy.gy.....
...gy.gg.gg.y...
...gg.gggg.gg...
....gggggggg.y..
...y.ggggggggg..
...ggggggggg....
.....ggggg.y....
......eeegg.....
......eee.......
....rrrrrr......
......eee.......
.....ee.ee......
....ee...ee.....""",
"bag": """
....dd....dd....
.....wwwwww.....
......gggg......
.....wwwwww.....
....wwwwwwww....
...wwwwwwwwww...
..wwwwyyyywwww..
..wwwyyggyywww..
..wwwygggggwww..
..wwwyyggyywww..
..wwwwyyyywwww..
..wwwwwwwwwwww..
...wwwwwwwwww...""",
}


def grid(name):
    rows = [r for r in ART[name].strip("\n").split("\n")]
    rows = [r.ljust(16, ".")[:16] for r in rows]
    pad = 16 - len(rows); rows = ["." * 16] * (pad // 2) + rows + ["." * 16] * (pad - pad // 2)
    return np.array([list(r) for r in rows])


def shade(g):
    """Свет сверху-слева, тень снизу-справа внутри каждого куска материала."""
    H, W = g.shape; px = np.zeros((H, W, 4), np.uint8)
    at = lambda y, x: g[y, x] if 0 <= y < H and 0 <= x < W else "."
    for y in range(H):
        for x in range(W):
            c = g[y, x]
            if c == ".": continue
            up, lf, dn, rt = at(y - 1, x) != c, at(y, x - 1) != c, at(y + 1, x) != c, at(y, x + 1) != c
            t = 1
            if (up or lf) and not (dn or rt): t = 0
            elif (dn or rt) and not (up or lf): t = 2
            elif up and dn and lf and rt: t = 0
            px[y, x] = (*M[c][t], 255)
    return px


def icon2d(name):
    g = np.pad(grid(name), 1, constant_values="."); px = shade(g); a = px[..., 3] > 0
    ed = np.zeros_like(a)
    ed[1:] |= a[:-1]; ed[:-1] |= a[1:]; ed[:, 1:] |= a[:, :-1]; ed[:, :-1] |= a[:, 1:]
    px[ed & ~a] = (22, 16, 24, 255)
    return Image.fromarray(px)  # 18×18


def render(vox, size, yaw=-32, pitch=22, fill=.86, outline=True):
    """Воксели {(x,y,z): цвет} → пиксельная картинка в ортографии с тремя тонами граней."""
    ya, pi = np.radians(yaw), np.radians(pitch)
    Ry = np.array([[np.cos(ya), 0, np.sin(ya)], [0, 1, 0], [-np.sin(ya), 0, np.cos(ya)]])
    Rx = np.array([[1, 0, 0], [0, np.cos(pi), -np.sin(pi)], [0, np.sin(pi), np.cos(pi)]])
    Rm = Rx @ Ry
    P = np.array(list(vox)); ctr = (P.min(0) + P.max(0) + 1) / 2
    cs = np.array([[a, b, c] for a in (P[:, 0].min(), P[:, 0].max() + 1) for b in (P[:, 1].min(), P[:, 1].max() + 1) for c in (P[:, 2].min(), P[:, 2].max() + 1)]) - ctr
    q = cs @ Rm.T; sc = size * fill / max(np.ptp(q[:, 0]), np.ptp(q[:, 1])); off = (q.max(0) + q.min(0)) / 2
    F = [((1, 0, 0), [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)]), ((-1, 0, 0), [(0, 0, 0), (0, 1, 0), (0, 1, 1), (0, 0, 1)]),
         ((0, 1, 0), [(0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)]), ((0, -1, 0), [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)]),
         ((0, 0, 1), [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)]), ((0, 0, -1), [(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)])]
    out = []; L = np.array([-.35, .8, .55]); L = L / np.linalg.norm(L)
    for n, c4 in F:
        nn = Rm @ np.array(n)
        if nn[2] <= .01: continue
        k = .5 + .62 * max(0, nn @ L)
        for v, col in vox.items():
            if (v[0] + n[0], v[1] + n[1], v[2] + n[2]) in vox: continue
            w = (np.array(v) + np.array(c4) - ctr) @ Rm.T - off
            out.append((w[:, 2].mean(), [(size / 2 + a * sc, size / 2 - b * sc) for a, b in w[:, :2]], tuple(int(min(255, z * k + (12 if k > 1 else 0))) for z in col[:3])))
    im = Image.new("RGBA", (size, size)); d = ImageDraw.Draw(im)
    for _, p, c in sorted(out, key=lambda t: t[0]): d.polygon(p, fill=(*c, 255), outline=(*c, 255))
    if outline:
        a = np.asarray(im.getchannel("A")) > 0; e = np.zeros_like(a)
        e[1:] |= a[:-1]; e[:-1] |= a[1:]; e[:, 1:] |= a[:, :-1]; e[:, :-1] |= a[:, 1:]
        x = np.asarray(im).copy(); x[e & ~a] = (18, 12, 20, 255); im = Image.fromarray(x)
    return im


def extrude(px, depth=3):
    H, W = px.shape[:2]
    return {(x, H - 1 - y, z): tuple(int(v) for v in px[y, x, :3]) for y in range(H) for x in range(W) if px[y, x, 3] > 0 for z in range(depth)}


def chest(acc, emblem):
    """Сундук с окованными краями и знаком кейса на передней стенке."""
    A = np.array(acc, float); v = {}; W, H, D = 22, 17, 15
    lite, mid, dark = np.minimum(A * 1.05 + 20, 255), A * .8, A * .5; gold = np.array((247, 181, 44)); gd = np.array((190, 116, 24))
    for x in range(W):
        for y in range(H):
            for z in range(D):
                if not (x in (0, W - 1) or y in (0, H - 1) or z in (0, D - 1)): continue
                ex = sum((x in (0, 1, W - 2, W - 1), y in (0, H - 1), z in (0, 1, D - 2, D - 1)))
                c = mid if (y // 3) % 2 else mid * .88
                if y >= H - 5: c = lite * (.95 if (y % 2) else .87)
                if y == H - 6: c = dark * .7
                if ex >= 2: c = gold if (x + y + z) % 5 else gd
                v[x, y, z] = tuple(c)
    e = shade(grid(emblem)); n = 0
    ys, xs = np.where(e[..., 3] > 0)
    for y, x in zip(ys, xs):  # знак чуть выступает
        for z in (D, ): v[x + 3, 15 - y, z] = tuple(int(t) for t in e[y, x, :3])
    return v


FONT = {  # буквы 5×7 для надписей на обложках
    "А": "01110 10001 10001 11111 10001 10001 10001", "Б": "11111 10000 10000 11110 10001 10001 11110", "В": "11110 10001 10001 11110 10001 10001 11110",
    "Г": "11111 10000 10000 10000 10000 10000 10000", "Е": "11111 10000 10000 11110 10000 10000 11111", "Ж": "10101 10101 10101 01110 10101 10101 10101",
    "И": "10001 10001 10011 10101 11001 10001 10001", "К": "10001 10010 10100 11000 10100 10010 10001", "Л": "00111 01001 01001 01001 01001 01001 11001",
    "М": "10001 11011 10101 10101 10001 10001 10001", "Н": "10001 10001 10001 11111 10001 10001 10001", "О": "01110 10001 10001 10001 10001 10001 01110",
    "П": "11111 10001 10001 10001 10001 10001 10001", "Р": "11110 10001 10001 11110 10000 10000 10000", "С": "01111 10000 10000 10000 10000 10000 01111",
    "Т": "11111 00100 00100 00100 00100 00100 00100", "У": "10001 10001 10001 01111 00001 00001 11110", "Х": "10001 10001 01010 00100 01010 10001 10001",
    "Ц": "10010 10010 10010 10010 10010 11111 00001", "Ы": "10001 10001 10001 11001 10101 10101 11001", "Ь": "10000 10000 10000 11110 10001 10001 11110",
    "Я": "01111 10001 10001 01111 00101 01001 10001", "1": "00100 01100 00100 00100 00100 00100 01110", "2": "01110 10001 00001 00110 01000 10000 11111", " ": "00000 " * 7}


def lettering(text, A, room):
    rows = [" ".join(FONT[c].split()[r].replace(" ", "") for c in text).replace(" ", "0") for r in range(7)]
    b = np.array([[int(v) for v in r] for r in rows], bool)
    sx = max(2, room // b.shape[1]); sy = 4
    b = np.kron(b, np.ones((sy, sx), bool)); H, W = b.shape
    im = np.zeros((H + 6, W + 4, 4), np.uint8); hi, lo = np.minimum(A * .45 + 150, 255), np.minimum(A * .95 + 25, 255)
    for k in range(4, 0, -1): im[k + 1:k + 1 + H, 2:2 + W][b] = (*(A * .28).astype(int), 255)
    for y in range(H):
        f = round(y / H * 5) / 5; im[1 + y, 2:2 + W][b[y]] = (*(hi * (1 - f) + lo * f).astype(int), 255)
    a = im[..., 3] > 0; e = np.zeros_like(a)
    e[1:] |= a[:-1]; e[:-1] |= a[1:]; e[:, 1:] |= a[:, :-1]; e[:, :-1] |= a[:, 1:]
    im[e & ~a] = (10, 8, 14, 255)
    return Image.fromarray(im)


def cover(slug, acc, item, motif, text="", size=144):
    """Обложка: цветной фон ступенями, узор из мотива, свечение и предмет."""
    A = np.array(acc, float); y, x = np.mgrid[0:size, 0:size]
    d = np.hypot(x - size / 2, (y - size * .52) * 1.05) / (size * .62)
    bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]])[y % 4, x % 4] / 16 - .5
    t = np.clip(1 - d, 0, 1); t = np.round((t * 7 + bayer * .9)).clip(0, 7) / 7
    bg = np.array((12, 11, 16)) * (1 - t[..., None] * .55) + A * (t[..., None] ** 1.5) * .62
    m = np.asarray(motif.convert("RGBA").resize((20, 20), 0).getchannel("A")) > 0
    pat = np.zeros((size, size), bool)
    for r in range(-1, size // 26 + 2):
        for c in range(-1, size // 28 + 2):
            oy, ox = r * 26 - 6, c * 28 + (14 if r % 2 else 0) - 8
            for j, i in zip(*np.where(m)):
                if 0 <= oy + j < size and 0 <= ox + i < size: pat[oy + j, ox + i] = True
    edge = pat & ~(np.roll(pat, 1, 0) & np.roll(pat, -1, 0) & np.roll(pat, 1, 1) & np.roll(pat, -1, 1))
    bg[pat] = bg[pat] * .84 + A * .07; bg[edge] = bg[edge] * .8 + A * .2
    im = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8)).convert("RGBA")
    sh = Image.new("RGBA", (size, size)); ImageDraw.Draw(sh).ellipse((size * .24, size * .83, size * .76, size * .93), fill=(0, 0, 0, 120)); im.alpha_composite(sh)
    al = item.getchannel("A"); glow = Image.new("RGBA", item.size, tuple(int(v) for v in np.minimum(A * 1.1 + 40, 255)) + (0,)); glow.putalpha(al.filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * .75)))
    p = ((size - item.width) // 2, (size - item.height) // 2 + (15 if text else 0))
    if text:
        L = lettering(text, A, size - 14); im.alpha_composite(L, ((size - L.width) // 2, 9))
    im.alpha_composite(glow, p); im.alpha_composite(item, p)
    q = np.asarray(im).copy(); q = Image.fromarray(q).convert("RGB")
    (ROOT / "assets/covers").mkdir(exist_ok=True)
    q.resize((size * 3, size * 3), 0).quantize(96, dither=0).save(ROOT / f"assets/covers/{slug}.png", optimize=True)


def cutout(im):
    """Убирает вшитый плавный фон: заливка от краёв идёт, пока соседние точки почти одного цвета."""
    a = np.asarray(im).astype(int); c = a[..., :3]; H, W = c.shape[:2]
    if a[0, 0, 3] == 0: return im
    from collections import deque
    bg = np.zeros((H, W), bool); q = deque()
    for i in range(W): q.append((0, i)); q.append((H - 1, i)); bg[0, i] = bg[H - 1, i] = True
    while q:
        y, x = q.popleft()
        for v, u in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= v < H and 0 <= u < W and not bg[v, u] and abs(c[v, u] - c[y, x]).max() <= 7: bg[v, u] = True; q.append((v, u))
    o = a.copy(); o[bg, 3] = 0
    return Image.fromarray(o.astype(np.uint8))


def snowflake():
    im = Image.new("RGBA", (18, 18)); d = ImageDraw.Draw(im); a, b = (255, 255, 255, 255), (143, 216, 250, 255)
    for x0, y0, x1, y1 in ((8, 1, 9, 16), (1, 8, 16, 9)): d.rectangle((x0, y0, x1, y1), fill=a)
    for i in range(3, 15):
        for k in (i, 17 - i): im.putpixel((i, k), b); im.putpixel((min(i + 1, 16), k), b)
    for x, y in ((6, 3), (11, 3), (6, 14), (11, 14), (3, 6), (3, 11), (14, 6), (14, 11), (7, 4), (10, 4), (7, 13), (10, 13), (4, 7), (4, 10), (13, 7), (13, 10)): im.putpixel((x, y), a)
    p = np.asarray(im).copy(); al = p[..., 3] > 0; e = np.zeros_like(al)
    e[1:] |= al[:-1]; e[:-1] |= al[1:]; e[:, 1:] |= al[:, :-1]; e[:, :-1] |= al[:, 1:]; p[e & ~al] = (22, 40, 70, 255)
    return Image.fromarray(p)


if __name__ == "__main__":
    I = ROOT / "img/icons"; (I / "3d").mkdir(parents=True, exist_ok=True)
    keep = {p.stem for p in I.glob("*.png")} if "--force" not in sys.argv else set()  # готовые файлы не трогаем: там могут быть свои рисунки
    for n in list(ART) + ["snow"]:
        im = snowflake() if n == "snow" else icon2d(n)
        if n not in keep and n not in ("chair", "scroll", "armor", "sword", "wheat", "bag", "ticket", "heart"): im.save(I / f"{n}.png", optimize=True)
        px = np.asarray(im)[1:-1, 1:-1] if n != "snow" else np.asarray(im)
        px = px.copy(); px[(px[..., :3].sum(2) < 90) & (n != "snow") & (grid(n) == "." if n != "snow" else False)] = 0
        if "--force" in sys.argv or not (I / "3d" / f"{n}.png").exists(): render(extrude(px), 72).save(I / "3d" / f"{n}.png", optimize=True)

    rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
    motif = lambda n: Image.fromarray(shade(grid(n)))
    for slug, acc, em, text in (("case-weapons", "#ff4d4d", "sword", "ОРУЖИЕ"), ("case-sets", "#6e8bff", "armor", "СЕТЫ"), ("case-recipes", "#ffc23d", "scroll", "РЕЦЕПТЫ"),
                                ("case-furniture", "#ff8a4d", "chair", "МЕБЕЛЬ"), ("case-kitchen", "#3fd2e6", "pot", "КУХНЯ"), ("case-market", "#8fdc4a", "bag", "РЫНОК"),
                                ("case-tavern", "#f5a623", "mug", "ТАВЕРНА"), ("case-agro1", "#f5d547", "wheat", "АГРО 1"), ("case-agro2", "#ff8f3d", "sprout", "АГРО 2")):
        cover(slug, rgb(acc), render(chest(rgb(acc), em), 100), motif(em), text)
    for slug, acc, em, text in (("battlepass", "#b56bff", "ticket", "ПРОПУСК"), ("support", "#ff4d7a", "heart", "СПАСИБО")):
        px = np.asarray(icon2d(em))[1:-1, 1:-1].copy(); px[grid(em) == "."] = 0
        cover(slug, rgb(acc), render(extrude(px, 4), 100), motif(em), text)
    import shop_data as SD
    for p in SD.PRIVILEGES:  # у привилегий — готовые рисунки классов
        f = ROOT / "assets/classes" / ({"tiki": "shaman", "blackmarket": "adventurer"}.get(p["slug"], p["slug"]) + ".png")
        im = Image.open(f).convert("RGBA")
        im = cutout(im)
        im = im.crop(im.getbbox()); k = 92 / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), 0)
        cover(p["slug"], rgb(p["accent"]), im, im)
