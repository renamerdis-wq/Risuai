#!/usr/bin/env python3
"""L34 wound 실사례: 동사 wind(감다, 두르다)를 낱말 사전에 더한다(개발 도구. 설치 파일에는 들어가지 않는다).

- 새 낱말 w.wind 하나를 words-1500.json 끝에 더한다(기존 낱말의 순서 · ID · 문구는 그대로). wound 는 명사 wound(상처)와 함께 속하게 된다:
  뜻 고르기에서 양쪽 풀이를 한 자리에 모으고(L33), 문맥 규칙(src/core/wordContext.ts)이 감는 장면이면 동사를 먼저 세운다.
- 명사 '바람'은 wind · winds 에서만 후보다. winding(구불구불한 등)은 풀이가 없어 등록하지 않는다.
- 두 번 돌려도 같은 결과다.
"""
import json
F = 'src/data/lexicon/words-1500.json'
ENTRY = {
    'id': 'w.wind', 'revision': 1, 'lemma': 'wind', 'pos': 'verb', 'level': 'B2',
    'forms': ['wind', 'winds', 'wound'],
    'senses': [{'id': 'main', 'ko': '감다, 두르다 / 바람', 'options': [
        {'id': 'o1', 'pos': 'verb', 'ko': '감다, 두르다'},
        {'id': 'o2', 'pos': 'noun', 'ko': '바람', 'onlyForms': ['wind', 'winds']},
    ], 'note': 'wound는 wind(감다)의 과거형·과거분사예요. 명사 wound(상처)와 철자가 같아요.'}],
    'source': 'original', 'review': 'draft', 'auto': False,
}
data = json.load(open(F, encoding='utf-8'))
if any(e['id'] == 'w.wind' for e in data): print('이미 있음')
else:
    data.append(ENTRY)
    open(F, 'w', encoding='utf-8').write(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print('낱말 추가 w.wind', len(data))
