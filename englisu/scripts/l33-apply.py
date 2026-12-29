#!/usr/bin/env python3
"""L33 소설체 문맥 9건: 문맥에서만 먼저 권하는 새 풀이 7개를 더하고, strained 를 동사 strain 에도 등록한다(개발 도구. 설치 파일에는 들어가지 않는다).

- 기존 낱말 ID · 뜻 ID · 선택지 ID · 문구는 그대로 둔다. 새 풀이에만 새 선택지 ID(그 낱말의 다음 번호)를 준다. 바뀐 낱말의 개정 번호를 1 올린다.
- ctx: true 인 풀이는 문맥 규칙(src/core/wordContext.ts)이 맞을 때만 먼저 보인다. 품사만으로는 앞에 세우지 않는다.
- 두 번 돌려도 같은 결과다.
사용: python3 scripts/l33-apply.py [--check]
"""
import json, sys
ROOT = 'src/data/lexicon/'
FILES = {'words-1500.json': dict(indent=2, nl=True), 'words-basic.json': dict(indent=2, nl=True)}
ADD = {
    'w.charge': [dict(pos='verb', ko='~을 … 혐의로 기소하다')],
    'w.strike': [dict(pos='adj', ko='눈에 띄는, 두드러진', onlyForms=['striking']), dict(pos='verb', ko='~에게 …라는 인상을 주다', onlyForms=['strike', 'strikes', 'struck', 'striking'])],
    'w.open': [dict(pos='noun', ko='일자리, 채용 공석', onlyForms=['opening'])],
    'w.drain': [dict(pos='adj', ko='기진맥진한, 기운이 다 빠진', onlyForms=['drained'])],
    'w.wear': [dict(pos='adj', ko='닳은, 해진', onlyForms=['worn'])],
    'w.keep': [dict(pos='verb', ko='~을 고용해 두다')],
    'w.creep': [dict(pos='verb', ko='조금씩 번지다, 서서히 퍼지다')],
}
FORMS = {'w.strain': ['strained']}

def main():
    check = '--check' in sys.argv
    n = 0
    for f, o in FILES.items():
        data = json.load(open(ROOT + f, encoding='utf-8'))
        for e in data:
            changed = False
            for form in FORMS.get(e['id'], []):
                if form not in e['forms']:
                    e['forms'].append(form); changed = True; n += 1; print('형태 추가', e['id'], form)
            for add in ADD.get(e['id'], []):
                s = e['senses'][0]
                if any(x['ko'] == add['ko'] for x in s['options']): continue
                item = {'id': 'o%d' % (len(s['options']) + 1), 'pos': add['pos'], 'ko': add['ko']}
                if 'onlyForms' in add: item['onlyForms'] = add['onlyForms']
                item['ctx'] = True
                assert all(x in e['forms'] for x in add.get('onlyForms', []))
                s['options'].append(item); changed = True; n += 1; print('풀이 추가', e['id'], item['id'], add['ko'])
            if changed: e['revision'] += 1
        if not check:
            open(ROOT + f, 'w', encoding='utf-8').write(json.dumps(data, ensure_ascii=False, indent=o['indent']) + ('\n' if o['nl'] else ''))
    print('변경', n)
main()
