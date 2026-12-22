"""Разбирает картинку логотипа на сетку блоков для js/logo3d.js.
   python tools/logo-voxels.py logo.png [preview.png]  — печатает w, h и строку клеток.
   Картинка нарисована «почти по сетке», а два слова сдвинуты друг относительно друга, поэтому
   границы клеток ищем по краям рисунка отдельно для каждого слова, цвет — голосованием пикселей."""
import sys
import numpy as np
from PIL import Image

STEP = 15.1
PAL = ["060403", "5a1a07", "782106", "a73b07", "ca540a", "ed7110", "fa8816", "fbae31", "fbc446"]  # a..i
P = np.array([[int(c[k:k + 2], 16) for k in (0, 2, 4)] for c in PAL], float)

im = Image.open(sys.argv[1]).convert("RGBA")
im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox())
a = np.asarray(im).astype(float)


def cuts(a, axis):
    v = np.where(a[..., 3:] > 128, a[..., :3], 380.0)
    d = np.minimum(np.abs(np.diff(v, axis=axis)).sum(2), 300).sum(1 - axis)
    d = np.convolve(np.r_[0, d, 0], [.5, 1, .5], "same")
    n, norm = len(d) - 1, d / d.max()
    best = np.full(n + 1, -1e18); prev = np.zeros(n + 1, int); best[0] = 0
    for i in range(12, n + 1):
        for s in range(12, 19):
            if i >= s and best[i - s] + norm[i] - .012 * (s - STEP) ** 2 > best[i]:
                best[i], prev[i] = best[i - s] + norm[i] - .012 * (s - STEP) ** 2, i - s
    out = [n]
    while out[-1] > 0: out.append(prev[out[-1]])
    return out[::-1]


ys = cuts(a, 0); H = len(ys) - 1; mid = 20 if H == 40 else H // 2
W = round(a.shape[1] / STEP) + 2
grid = np.full((H, W), -1)
for r0, r1 in ((0, mid), (mid, H)):
    part = a[ys[r0]:ys[r1]]
    inner = part[30:-30] if r0 else part[:-45]
    col = np.where((inner[..., 3] > 128).any(0))[0]; x0, x1 = col[0], col[-1] + 1
    xs = [x0 + c for c in cuts(part[:, x0:x1], 1)]; off = round(x0 / STEP)
    for j in range(r0, r1):
        for i in range(len(xs) - 1):
            c = a[ys[j] + 3:ys[j + 1] - 2, xs[i] + 3:xs[i + 1] - 2].reshape(-1, 4)
            if (c[:, 3] > 128).mean() < .5: continue
            lab = ((c[:, None, :3] - P) ** 2).sum(2).argmin(1)
            grid[j, off + i] = np.bincount(lab, minlength=len(P)).argmax()
use = np.where((grid >= 0).any(0))[0]; grid = grid[:, use[0]:use[-1] + 1]; W = grid.shape[1]
print(W, H, "".join("." if g < 0 else chr(97 + g) for g in grid.ravel()))
if len(sys.argv) > 2:
    o = np.zeros((H, W, 4), np.uint8); o[grid >= 0] = np.c_[P[grid[grid >= 0]], np.full((grid >= 0).sum(), 255)]
    b = Image.new("RGBA", (W * 12, H * 12), (90, 110, 140, 255)); p = Image.fromarray(o).resize(b.size, 0); b.paste(p, (0, 0), p); b.save(sys.argv[2])
