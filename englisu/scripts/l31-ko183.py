#!/usr/bin/env python3
"""L31 한국어 풀이 · 참고 설명 교정(1.83.0 자체 검수, docs/l31-words/ko183)을 낱말 사전에 적용한다(개발 도구. 설치 파일에는 들어가지 않는다).

- Review91.csv: '표현 개선' · '수정 제안'만 적용한다('보류'는 기존 값 유지). Notes183.csv: '표현 개선'만 적용한다('유지'는 그대로).
- 낱말 ID · 개정 번호 · 뜻 ID · 선택지 ID · 기존 문구가 지금 사전과 모두 같을 때만 적용한다. 같은 낱말의 변경은 함께 대조해, 하나라도 다르면 그 낱말 전체를 보류한다.
- 선택지의 문구(ko)와 참고 설명(note)만 바꾼다. ID · 품사 · 형태 제약 · 기존 뜻 문구는 그대로 두고, 바뀐 낱말의 개정 번호를 1 올린다.
- 빈 제안은 삭제 지시가 아니다(건너뛴다). 두 번 돌리면 이미 바뀐 것은 '이미 적용됨'으로 센다.
사용: python3 scripts/l31-ko183.py [--check]
"""
import csv, io, json, sys, collections

ROOT = 'src/data/lexicon/'
FILES = {'words-1500.json': dict(indent=2, nl=True), 'words-basic.json': dict(indent=2, nl=True), 'words-adv.json': dict(indent=1, nl=False), 'words-l28.json': dict(indent=None, nl=False)}
SRC = 'docs/l31-words/ko183/'

def rows(name):
    r = list(csv.reader(io.open(SRC + name, encoding='utf-8-sig')))
    return [dict(zip(r[0], x)) for x in r[1:]]

def main():
    check = '--check' in sys.argv
    data = {f: json.load(open(ROOT + f, encoding='utf-8')) for f in FILES}
    byid = {e['id']: e for f in FILES for e in data[f]}
    todo = collections.defaultdict(list)
    stat = collections.Counter()
    for r in rows('Review91.csv'):
        if r['판정'] in ('표현 개선', '수정 제안'): todo[r['낱말 ID']].append(('opt', r))
        else: stat['풀이 ' + r['판정'] + '(기존 값 유지)'] += 1
    for r in rows('Notes183.csv'):
        if r['판정'] == '표현 개선': todo[r['낱말 ID']].append(('note', r))
        else: stat['참고 설명 ' + r['판정']] += 1
    held = []
    for wid, items in todo.items():
        e = byid.get(wid)
        why = None; plan = []; done = 0
        if not e: why = '사전에 없는 낱말 ID'
        for kind, r in items:
            if why: break
            new = r['제안'].strip()
            if not new: stat['빈 제안(건너뜀)'] += 1; continue
            s = next((x for x in e['senses'] if x['id'] == r['뜻 ID']), None)
            if not s: why = f"없는 뜻 ID({r['뜻 ID']})"; break
            if kind == 'opt':
                o = next((x for x in s.get('options', []) if x['id'] == r['선택지 ID']), None)
                if not o: why = f"없는 선택지 ID({r['선택지 ID']})"; break
                if o['ko'] == new: done += 1; continue
                if o['pos'] != r['품사']: why = f"품사 다름({r['선택지 ID']}: {o['pos']} ≠ {r['품사']})"; break
                if o['ko'] != r['기존 풀이']: why = f"기존 풀이 다름({r['선택지 ID']}: '{o['ko']}' ≠ '{r['기존 풀이']}')"; break
                plan.append((o, 'ko', new, kind))
            else:
                if s.get('note') == new: done += 1; continue
                if s.get('note') != r['기존 풀이']: why = "기존 참고 설명 다름"; break
                plan.append((s, 'note', new, kind))
            if str(e['revision']) != r['개정'] and not done: why = f"개정 번호 다름({e['revision']} ≠ {r['개정']})"; break
        if why:
            held.append((wid, why, len(items))); stat['보류(충돌)'] += len(items); continue
        stat['이미 적용됨'] += done
        if not plan: continue
        for obj, key, new, kind in plan:
            obj[key] = new
            stat['풀이 적용' if kind == 'opt' else '참고 설명 적용'] += 1
        e['revision'] += 1
        stat['개정 번호를 올린 낱말'] += 1
    print(dict(stat))
    for h in held: print('보류', h)
    if not check:
        for f, o in FILES.items():
            s = json.dumps(data[f], ensure_ascii=False, indent=o['indent'])
            open(ROOT + f, 'w', encoding='utf-8').write(s + ('\n' if o['nl'] else ''))

main()
