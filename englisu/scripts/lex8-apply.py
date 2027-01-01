#!/usr/bin/env python3
"""사전 8차(찌삐삐 검수 docs/lex8/L8-800): 구동사 100개를 보충 표현 사전에 넣는다(개발 도구. 설치 파일에는 들어가지 않는다).
- phrases8.json 의 100개를 phrases-common.json 뒤에 붙인다. 고르는 순서를 정하는 late 값: 5~7차 = 1, 8차의 앞 40개 = 2, 뒤 60개 = 3
  (보충 표현을 고를 때 기존 표현 → 1 → 2 → 3 의 순서로 남은 자리만 채운다: 먼저 있던 후보를 밀어내지 않는다).
- split8.json 의 대명사 분리형 35개(pointed it out): 그 표현에 it · them 이 사이에 낀 형을 더하고, 앞 핵심(동사 형태들)과 뒤 핵심을 split8.json 으로 적어 둔다
  (목적어는 빈칸에 넣지 않는다).
두 번 돌려도 같은 결과다. 사용: python3 -I scripts/lex8-apply.py"""
import json
P = 'src/data/lexicon/phrases-common.json'
OUT = 'src/data/lexicon/split8.json'
d = json.load(open(P, encoding='utf-8'))
new = json.load(open('docs/lex8/L8-800/phrases8.json', encoding='utf-8'))
split = json.load(open('docs/lex8/L8-800/split8.json', encoding='utf-8'))
assert len(new) == 100 and len(split) == 35
for e in d:
    if e.get('late') is True: e['late'] = 1
have = {e['id'] for e in d}
added = 0
for i, e in enumerate(new):
    e = dict(e); e['late'] = 2 if i < 40 else 3
    assert all(p.get('auto') is False for p in e['patterns']), e['id']
    if e['id'] not in have: d.append(e); have.add(e['id']); added += 1
by = {e['id']: e for e in d}
linked = 0
for s in split:
    e = by[s['id']]
    pat = s['pattern']
    assert pat.get('auto') is False and len(pat['t']) == 3
    if not any(p.get('t') == pat['t'] for p in e['patterns']): e['patterns'].append(pat); linked += 1
open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
json.dump([{'id': s['id'], 'head': s['head'], 'tail': s['tail']} for s in split], open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('추가', added, '· 분리형 연결', linked, '· 전체', len(d), '· late', {k: sum(1 for e in d if e.get('late') == k) for k in (1, 2, 3)})
