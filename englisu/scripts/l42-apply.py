#!/usr/bin/env python3
"""L42-2: possibly 에 의문 강조의 풀이('도대체')를 더한다(개발 도구. 설치 파일에는 들어가지 않는다).
기존 낱말의 ID와 순서는 그대로다. 두 번 돌려도 같은 결과다. 사용: python3 scripts/l42-apply.py"""
import json
P = 'src/data/lexicon/words-1500.json'
d = json.load(open(P, encoding='utf-8'))
e = next(x for x in d if x['id'] == 'w.possibly')
want = [{'id': 'o1', 'pos': 'adv', 'ko': '어쩌면, 아마'}, {'id': 'o2', 'pos': 'adv', 'ko': '도대체 (의문문에서 강조)'}]
s = e['senses'][0]
if s.get('options') != want:
    s['options'] = want
    s['ko'] = '어쩌면, 아마 / 도대체 (의문문에서 강조)'
    s['note'] = 'can · could 와 함께 쓰인 의문문에서는 놀람이나 답답함을 강조해요(Where could you possibly be going?). 평서문에서는 가능성을 말해요(It could possibly rain).'
    e['revision'] = 2
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
    print('고침: w.possibly')
else:
    print('이미 적용됨')
