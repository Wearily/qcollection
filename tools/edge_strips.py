#!/usr/bin/env python3
"""Spine colours copied from the left edge of each cover.

Usage: python3 -I edge_strips.py <covers_dir> <out_json>
For each covers/<release_id>.jpg, takes a thin strip from the cover's left edge and records its colour
row by row (64 rows, top to bottom). The shelf stretches that strip across the spine, so the spine
continues the cover. Exceptions handled: a plain scan border, white margin or shadow line at the very
edge is skipped in favour of the artwork just inside it. The same rules run in the browser (index.html,
edgeStrip) for releases added later.
"""
import json, os, sys
from PIL import Image

ROWS = 64

def col_mean(px, w, h, x0, x1):
    """Mean colour of columns x0..x1 over the whole height, and per row."""
    x0, x1 = max(0, int(x0)), max(int(x0) + 1, int(x1))
    rows = []
    for y in range(h):
        r = g = b = 0
        for x in range(x0, min(x1, w)):
            p = px[x, y]; r += p[0]; g += p[1]; b += p[2]
        n = max(1, min(x1, w) - x0)
        rows.append((r / n, g / n, b / n))
    m = tuple(sum(c[i] for c in rows) / len(rows) for i in range(3))
    return m, rows

def neutral(c):
    return max(c) - min(c) < 28

def dist(a, b):
    return sum((a[i] - b[i]) ** 2 for i in range(3)) ** .5

def strip(path):
    im = Image.open(path).convert("RGB").resize((200, ROWS), Image.BILINEAR)
    px, w, h = im.load(), im.width, im.height
    bands = [col_mean(px, w, h, i * 3, i * 3 + 3) for i in range(4)]   # 1.5% wide bands, edge inward
    k = 0
    # skip an edge band that is a plain border/shadow unlike the artwork just inside it
    while k < 2 and neutral(bands[k][0]) and dist(bands[k][0], bands[k + 1][0]) > 55:
        k += 1
    rows = bands[k][1]
    return ["%02x%02x%02x" % tuple(int(round(v)) for v in c) for c in rows]

if __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]
    res = {}
    for f in sorted(os.listdir(src)):
        if f.endswith(".jpg"):
            try:
                res[f[:-4]] = "".join(strip(os.path.join(src, f)))
            except Exception as e:
                print("skipped", f, e)
    json.dump(res, open(out, "w"), separators=(",", ":"))
    print(len(res), "strips")
