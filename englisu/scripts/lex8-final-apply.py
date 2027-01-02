#!/usr/bin/env python3
"""사전 8차 풀이 보완(찌삐삐 검수 docs/lex8/L8-final.json): 문구 18건을 고치고 새 뜻 4건을 더한다(개발 도구. 설치 파일에는 들어가지 않는다).
- 문구: 그 표현 · 뜻 ID 의 지금 값이 검수 자료의 before 와 같을 때만 바꾼다. 뜻 ID 는 그대로다(이미 담은 카드는 만들 때의 뜻 사본을 갖고 있어 바뀌지 않는다).
- 새 뜻: 그 표현의 다음 alt 번호로 더한다. 난도는 그 표현의 첫 뜻과 같게 둔 초안이다. 자동으로 고르지 않는다.
- tear up 의 '눈물이 고이다'는 넣지 않는다(tore · torn 과 목적어가 낀 형에는 붙으면 안 되는데, 뜻별로 형태를 제한하는 장치가 없다).
- 바뀐 표현은 개정 번호를 2로 올린다. 두 번 돌려도 같은 결과다. 사용: python3 -I scripts/lex8-final-apply.py"""
import json
P = 'src/data/lexicon/phrases-common.json'
d = json.load(open(P, encoding='utf-8'))
by = {e['id']: e for e in d}
fix = json.load(open('docs/lex8/L8-final.json', encoding='utf-8'))
HOLD = {'en.tear_up'}
worded = added = held = 0
touched = set()
for x in fix:
    e = by[x['exprId']]
    if x['senseId'] is None:
        if x['exprId'] in HOLD: held += 1; continue
        if any(s['ko'] == x['proposal'] for s in e['senses']): continue
        n = 1
        while any(s['id'] == f'alt{n}' for s in e['senses']): n += 1
        e['senses'].append({'id': f'alt{n}', 'ko': x['proposal'], 'levelHint': e['senses'][0]['levelHint']})
        added += 1; touched.add(e['id'])
    else:
        s = next(s for s in e['senses'] if s['id'] == x['senseId'])
        if s['ko'] == x['proposal']: continue
        assert s['ko'] == x['before'], (x['exprId'], x['senseId'], s['ko'])
        s['ko'] = x['proposal']; worded += 1; touched.add(e['id'])
for i in touched: by[i]['revision'] = 2
open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
print('문구', worded, '· 새 뜻', added, '· 보류', held, '· 개정한 표현', len(touched))
