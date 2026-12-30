#!/usr/bin/env python3
"""사전 3차(docs/lex3/Lex3-draft.zip 의 patch.json): 새 낱말 17개를 words-1500.json 끝에 더하고, 기존 9개 항목을 고친다(개발 도구. 설치 파일에는 들어가지 않는다).

- add: ID가 이미 있으면 그 항목은 보류한다(이미 같은 내용이면 '이미 적용됨').
- edits: 지금 항목 전체가 before 와 똑같을 때만 after 로 바꾼다. 다르면 보류한다.
- 기존 낱말의 순서 · ID는 그대로다. 두 번 돌려도 같은 결과다.
사용: python3 scripts/lex3-apply.py [--check]
"""
import json, sys, zipfile
ROOT = 'src/data/lexicon/'
FMT = {'words-1500': dict(indent=2, nl=True), 'words-basic': dict(indent=2, nl=True), 'words-adv': dict(indent=1, nl=False), 'words-l28': dict(indent=None, nl=False)}
patch = json.loads(zipfile.ZipFile('docs/lex3/Lex3-draft.zip').read('patch.json').decode('utf-8'))
data = {k: json.load(open(ROOT + k + '.json', encoding='utf-8')) for k in FMT}
every = {e['id']: (k, e) for k, v in data.items() for e in v}
stat = {'추가': 0, '수정': 0, '이미 적용됨': 0, '보류': 0}; held = []
for a in patch['add']:
    if a['id'] in every:
        if every[a['id']][1] == a: stat['이미 적용됨'] += 1
        else: held.append((a['id'], 'ID가 이미 있음')); stat['보류'] += 1
        continue
    data[patch['file']].append(a); every[a['id']] = (patch['file'], a); stat['추가'] += 1
for e in patch['edits']:
    k, cur = every.get(e['before']['id'], (None, None))
    if cur == e['after']: stat['이미 적용됨'] += 1; continue
    if k != e['file'] or cur != e['before']: held.append((e['before']['id'], 'before 와 다름')); stat['보류'] += 1; continue
    i = data[k].index(cur); data[k][i] = e['after']; every[e['after']['id']] = (k, e['after']); stat['수정'] += 1
print(stat)
for h in held: print('보류', h)
if '--check' not in sys.argv:
    for k, o in FMT.items():
        open(ROOT + k + '.json', 'w', encoding='utf-8').write(json.dumps(data[k], ensure_ascii=False, indent=o['indent']) + ('\n' if o['nl'] else ''))
