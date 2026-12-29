#!/usr/bin/env python3
"""L31 내장 낱말 교정안을 낱말 사전 파일에 적용한다(개발 도구. 설치 파일에는 들어가지 않는다).

- 대상: docs/l31-words/first299.json(1차) + docs/l31-words/second/proposals522.json(2차) + focus/data.json(16개 낱말의 형태별 후보)
- 파일 · ID · 개정 번호 · 원래 뜻 ID · 원래 뜻 문구가 지금 사전과 모두 같을 때만 적용한다. 다르면 보류하고 이유를 적는다.
- 낱말 ID · 원문 · forms · near · nearAfter · 기존 뜻 ID와 문구(ko)는 그대로 둔다. 그 뜻 안에 options(하위 선택지)와 note 를 더하고 개정 번호를 1 올린다.
- 선택지 ID(o1, o2 …)는 적용할 때 한 번 정해 자료에 적는다(제안 파일의 임시 optionId · 배열 순서를 저장 키로 쓰지 않는다).
- 두 번 돌려도 같은 결과다(이미 options 가 있는 뜻은 건너뛴다).
사용: python3 scripts/l31-apply.py [--check]
"""
import json, sys, collections

ROOT = 'src/data/lexicon/'
FILES = {'words-1500.json': dict(indent=2, nl=True), 'words-basic.json': dict(indent=2, nl=True), 'words-adv.json': dict(indent=1, nl=False), 'words-l28.json': dict(indent=None, nl=False)}
# 학습자에게 보여 줄 참고 설명만 남긴다(검수자에게 남긴 지시 · 형태 제약을 되풀이하는 말은 뺀다).
NOTE_OK_2 = {'w.leave', 'w.seize', 'w.feature', 'w.space', 'w.drown', 'w.dwell', 'w.arm', 'w.cuff'}
NOTE_DROP_1 = {'w.compose', 'w.begin', 'w.open', 'w.haul'}
# 집중 검수(focus/README)의 문구 다듬기 제안
REWORD = {('w.pass', '패스'): '공을 동료에게 넘기는 플레이', ('w.strike', '타격'): '타격, 내리침', ('w.strain', '긴장시키다'): '긴장시키다, 무리를 주다'}

def load(f):
    raw = open(ROOT + f, encoding='utf-8').read()
    return json.loads(raw)

def dump(f, data):
    o = FILES[f]
    s = json.dumps(data, ensure_ascii=False, indent=o['indent'])
    open(ROOT + f, 'w', encoding='utf-8').write(s + ('\n' if o['nl'] else ''))

def main():
    check = '--check' in sys.argv
    data = {f: load(f) for f in FILES}
    byid = {f: {e['id']: e for e in data[f]} for f in FILES}
    p1 = json.load(open('docs/l31-words/first299.json', encoding='utf-8'))['proposals']
    p2 = json.load(open('docs/l31-words/second/proposals522.json', encoding='utf-8'))['proposals']
    focus = json.load(open('docs/l31-words/focus/data.json', encoding='utf-8'))['words']
    pool = {w['id']: w for w in focus.values()}
    stat = collections.Counter(); held = []
    seen = set()
    for batch, props in ((1, p1), (2, p2)):
        for p in props:
            key = (p['file'], p['id'], p['original']['id'])
            why = None
            e = byid.get(p['file'], {}).get(p['id'])
            if key in seen: why = '두 자료에 중복'
            elif not e: why = '사전에 없는 ID'
            else:
                s = next((x for x in e['senses'] if x['id'] == p['original']['id']), None)
                if not s: why = '없는 뜻 ID'
                elif s.get('options'):
                    stat['이미 적용됨'] += 1; seen.add(key); continue
                elif e['revision'] != p['revision']: why = f"개정 번호 다름({e['revision']} ≠ {p['revision']})"
                elif s['ko'] != p['original']['ko']: why = '원래 뜻 문구 다름'
                elif e['lemma'] != p['lemma']: why = '표제어 다름'
            if not why:
                forms = [x.lower() for x in e['forms']]
                opts = []
                fp = pool.get(p['id']) if batch == 1 else None
                for i, o in enumerate(p['options']):
                    if not o['ko'].strip() or o['pos'] not in ('verb', 'noun', 'adj', 'adv', 'prep'): why = '선택지 형식'; break
                    item = {'id': f'o{i + 1}', 'pos': o['pos'], 'ko': REWORD.get((p['id'], o['ko']), o['ko'])}
                    only = [x.lower() for x in o['onlyForms']] if o.get('onlyForms') else None
                    if fp:
                        # 집중 검수의 형태별 후보표가 더 자세하다: 그 선택지가 가능한 형태만 남긴다(전부 가능하면 적지 않는다).
                        ok = [f for f in forms if (i + 1) in fp['pool'].get(f, [])]
                        only = None if len(ok) == len(forms) else ok
                    if only is not None:
                        if any(f not in forms for f in only): why = f"onlyForms 가 forms 밖({only})"; break
                        item['onlyForms'] = only
                    opts.append(item)
            if why:
                held.append((batch, p['id'], why)); stat['보류'] += 1; continue
            seen.add(key)
            s['options'] = opts
            note = (p.get('note') or '').strip()
            if note and ((batch == 1 and p['id'] not in NOTE_DROP_1) or (batch == 2 and p['id'] in NOTE_OK_2)): s['note'] = note
            e['revision'] += 1
            stat[f'{batch}차 적용'] += 1
            stat['선택지'] += len(opts)
            if len(opts) > 1: stat['여러 선택지로 나뉜 낱말'] += 1
    print(dict(stat))
    for h in held: print('보류', h)
    if not check:
        for f in FILES: dump(f, data[f])

main()
