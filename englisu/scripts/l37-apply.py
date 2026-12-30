#!/usr/bin/env python3
"""L37 내장 예문 220장: 번역 19장 교체와 한국어 대응 구간(koStart · koEnd)을 examples.json 에 적는다(개발 도구. 설치 파일에는 들어가지 않는다).

- docs/l37/changes.json: ID · 영어 문장 · 정답 · before 가 지금 자료와 모두 같을 때만 ko 를 after 로 바꾼다.
- docs/l37/spans.json: 바꾼 뒤의 ko 와 en · 정답 위치가 모두 같고, 구간이 koQuote 와 글자 그대로 맞을 때만 koStart · koEnd 를 적는다(UTF-16, 끝 제외).
- 영어 원문 · 정답 · ID · 뜻은 건드리지 않는다. 이미 담은 사용자의 문장과 카드는 이 파일과 무관하다(사본을 갖고 있다).
- 두 번 돌려도 같은 결과다.
"""
import json, sys
F = 'src/data/examples.json'
raw = open(F, encoding='utf-8').read()
data = json.loads(raw)
by = {e['id']: e for e in data}
u16 = lambda s: len(s.encode('utf-16-le')) // 2
cut = lambda s, a, b: s.encode('utf-16-le')[a * 2:b * 2].decode('utf-16-le')
stat = {'번역 교체': 0, '번역 이미 교체됨': 0, '번역 보류': 0, '구간 적용': 0, '구간 보류': 0}
held = []
for c in json.load(open('docs/l37/changes.json', encoding='utf-8')):
    e = by.get(c['id'])
    if not e or e['en'] != c['en'] or e['answer'] != c['answer']: held.append((c['id'], '번역: ID · 원문 · 정답 다름')); stat['번역 보류'] += 1
    elif e['ko'] == c['after']: stat['번역 이미 교체됨'] += 1
    elif e['ko'] != c['before']: held.append((c['id'], '번역: before 다름')); stat['번역 보류'] += 1
    else: e['ko'] = c['after']; stat['번역 교체'] += 1
for s in json.load(open('docs/l37/spans.json', encoding='utf-8')):
    e = by.get(s['id'])
    ok = e and e['en'] == s['en'] and e['ko'] == s['ko'] and e['answer'] == s['answer'] and e.get('start', s['start']) == s['start'] and cut(s['en'], s['start'], s['end']) == s['answer'] and 0 <= s['koStart'] < s['koEnd'] <= u16(s['ko']) and cut(s['ko'], s['koStart'], s['koEnd']) == s['koQuote']
    if not ok: held.append((s['id'], '구간: 대조 실패')); stat['구간 보류'] += 1; continue
    e['koStart'] = s['koStart']; e['koEnd'] = s['koEnd']; stat['구간 적용'] += 1
print(stat)
for h in held: print('보류', h)
if '--check' not in sys.argv:
    # 원래 파일의 모양(들여쓰기 · 끝 줄바꿈)을 지킨다
    indent = 2 if raw.startswith('[\n  {') else (1 if raw.startswith('[\n {') else None)
    out = json.dumps(data, ensure_ascii=False, indent=indent)
    open(F, 'w', encoding='utf-8').write(out + ('\n' if raw.endswith('\n') else ''))
