#!/usr/bin/env python3
"""딸기잉수 V6(찌삐삐 승인본 docs/berry-v6)의 시트 세 장과 재생표를 앱에 넣을 모양으로 옮긴다(개발 도구. 설치 파일에는 들어가지 않는다).
- 그림: 무손실 원본을 WebP 화질 88(투명도는 무손실)로 다시 담는다. 칸 크기와 칸 수는 그대로다.
- 재생표: 1,050칸(25fps)을 [칸 번호, 이어지는 칸 수]로 묶는다. 칸 번호는 대기 i · 꼬리 j 이면 i*6+j(0–53), 모자 N 이면 53+N(54–61).
두 번 돌려도 같은 결과다. 사용: python3 -I scripts/berry-sheet.py"""
import json, os
from PIL import Image
SRC, OUT = 'docs/berry-v6', 'assets/outfits/strawberry'
CELLS = {'idle': (384, 384, 9), 'tail': (229, 275, 6), 'hat': (388, 388, 8)}
for name, (w, h, n) in CELLS.items():
    im = Image.open(f'{SRC}/{name}.webp').convert('RGBA')
    assert im.size == (w * n, h), (name, im.size)
    im.save(f'{OUT}/v6{name}.webp', 'WEBP', quality=88, alpha_quality=100, method=6)
    print(name, os.path.getsize(f'{SRC}/{name}.webp'), '→', os.path.getsize(f'{OUT}/v6{name}.webp'))
t = json.load(open(f'{SRC}/timeline.json'))
assert t['fps'] == 25 and len(t['frames']) == 1050
runs = []
for k in t['frames']:
    code = 53 + int(k[3:]) if k.startswith('hat') else int(k[1]) * 6 + int(k[2])
    assert (k.startswith('hat') and 54 <= code <= 61) or (k[0] == 'o' and len(k) == 3 and int(k[1]) < 9 and int(k[2]) < 6), k
    if runs and runs[-1][0] == code: runs[-1][1] += 1
    else: runs.append([code, 1])
json.dump({'fps': 25, 'runs': runs}, open('src/data/berry-v6.json', 'w'), separators=(',', ':'))
print('재생표', len(t['frames']), '칸 →', len(runs), '토막')
