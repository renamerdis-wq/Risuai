#!/usr/bin/env python3
"""사전 4차: 부사 8개(찌삐삐 검수 docs/adverbs4/entries.json)를 낱말 사전에 옮긴다(개발 도구. 설치 파일에는 들어가지 않는다).
- possibly · hardly · actually: 풀이를 보완한다(기존 풀이 ID o1 · o2 와 뜻 ID main 은 그대로).
- just · still · even · rather · quite: 새로 넣되 fillOnly 로 표시한다(사전 검색 · 뜻 고르기에는 나오고, 기본 추천에서는 빈자리만 채운다).
두 번 돌려도 같은 결과다. 사용: python3 -I scripts/adverbs4-apply.py"""
import json
P = 'src/data/lexicon/words-1500.json'
FILL = {'w.just', 'w.still', 'w.even', 'w.rather', 'w.quite'}
d = json.load(open(P, encoding='utf-8'))
new = json.load(open('docs/adverbs4/entries.json', encoding='utf-8'))
by = {e['id']: i for i, e in enumerate(d)}
changed = 0
for e in new:
    e = dict(e)
    if e['id'] in FILL: e['fillOnly'] = True
    if e['id'] in by:
        if d[by[e['id']]] != e: d[by[e['id']]] = e; changed += 1
    else:
        d.append(e); changed += 1
if changed:
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
print('바꾼 항목', changed, '· 전체', len(d))
