#!/usr/bin/env python3
"""꼬질이 대기 시트(3×3, 336px) → 앱의 가로 아홉 칸(416px). 개발 도구(설치 파일에는 들어가지 않는다).

1.79.0에서 웃음 · 시무룩 시트를 옮긴 것과 같은 변환을 쓴다: 그때의 원본(docs/dust-duo/grin.webp)과 결과(assets/mascot/grin.webp)의
0번 칸을 견줘 배율과 자리를 찾아, 새 대기 시트에 똑같이 적용한다(세 시트의 발과 머리 크기가 맞도록).
사용: python3 scripts/dust-sheet.py [--find]
"""
import sys
from PIL import Image, ImageChops, ImageStat
SRC, OUT = 'docs/dust-trio/idle.webp', 'assets/mascot/dustIdle.webp'
def cells(path, n=336): 
    im = Image.open(path).convert('RGBA'); return [im.crop((c * n, r * n, c * n + n, r * n + n)) for r in range(3) for c in range(3)]
def place(cell, scale, dx, dy):
    w = round(336 * scale); out = Image.new('RGBA', (416, 416), (0, 0, 0, 0)); out.paste(cell.resize((w, w), Image.LANCZOS), (dx, dy)); return out
def find():
    ref = Image.open('assets/mascot/grin.webp').convert('RGBA').crop((0, 0, 416, 416)); src = cells('docs/dust-duo/grin.webp')[0]
    best = None
    for s in [x / 100 for x in range(128, 141)]:
        w = round(336 * s)
        for dx in range((416 - w) // 2 - 12, (416 - w) // 2 + 13, 2):
            for dy in range(416 - w - 30, 416 - w + 31, 2):
                d = sum(ImageStat.Stat(ImageChops.difference(place(src, s, dx, dy), ref)).sum)
                if best is None or d < best[0]: best = (d, s, dx, dy)
    return best
if '--find' in sys.argv: print(find()); sys.exit()
SCALE, DX, DY = 1.34, -4, -22  # --find 와 1px 다듬기로 찾은 값
if len(sys.argv) > 3: SCALE, DX, DY = float(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
strip = Image.new('RGBA', (416 * 9, 416), (0, 0, 0, 0))
for i, c in enumerate(cells(SRC)): strip.paste(place(c, SCALE, DX, DY), (i * 416, 0))
strip.save(OUT, 'WEBP', quality=65, method=6)
print(OUT, strip.size)
