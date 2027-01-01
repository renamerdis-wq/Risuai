#!/usr/bin/env python3
"""사전 5~7차(찌삐삐 검수 docs/lex7): 낱말 528개와 보충 표현 262개를 넣은 뒤의 마무리(개발 도구. 설치 파일에는 들어가지 않는다).
자료 자체는 docs/lex7/Lex7.zip 의 full.patch 를 `git apply` 로 넣는다(낱말 words-1500.json · 보충 표현 phrases-common.json 에 항목을 더하기만 한다).
이 도구는 그 뒤에 한 가지만 한다: 새 보충 표현 262개(기존 54개 뒤에 이어 붙은 것)에 late 표시를 붙인다.
late 표현은 인식 · 검색 · 뜻 확인에는 똑같이 쓰이지만, 보충 표현을 고를 때 기존 표현을 먼저 고른 뒤 남은 자리만 채운다(기존 후보를 밀어내지 않는다).
두 번 돌려도 같은 결과다. 사용: python3 -I scripts/lex7-apply.py"""
import json
P = 'src/data/lexicon/phrases-common.json'
OLD = 54
d = json.load(open(P, encoding='utf-8'))
assert len(d) == 316, len(d)
n = 0
for e in d[OLD:]:
    if not e.get('late'): e['late'] = True; n += 1
assert not any(e.get('late') for e in d[:OLD])
if n: open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
print('late 표시', n, '· 전체', len(d))
