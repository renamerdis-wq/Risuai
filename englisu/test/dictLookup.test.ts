import { describe, expect, it } from 'vitest';
import { isLookupQuery, lookupLocal, noteId } from '../src/core/dictLookup';
import { rememberSense } from '../src/core/lexUser';
import { emptyData } from '../src/core/store';
import { advIndex, lookupSource, wordIndex } from '../src/core/lexiconData';

const find = (q: string, data = emptyData(), scope = 'c:room') => lookupLocal(q, lookupSource(), data, scope);

describe('기기 안에서 사전 찾기(L19 1단계)', () => {
  it('찾을 만한 입력만 받는다: 영문 1~4낱말, 40자 이하', () => {
    for (const ok of ['held', 'pick up', "don't", 'well-known', 'a handful of', 'Mina']) expect(isLookupQuery(ok), ok).toBe(true);
    for (const no of ['', '  ', '한참 동안', 'held!', 'a b c d e', 'x'.repeat(41), '3 times', 'held.', 'https://a.b']) expect(isLookupQuery(no), no).toBe(false);
  });
  it('낱말은 활용형으로 찾고(난도 제한 없이), 기본형 · 품사 · 수준 · 뜻을 돌려준다', () => {
    const r = find('Held');
    expect(r.hits.length).toBe(1);
    expect(r.hits[0]).toMatchObject({ id: 'w.hold', term: 'hold', kind: 'word', pos: 'verb' });
    expect(r.hits[0].senses.length).toBeGreaterThan(0);
    // 고급 낱말(보충)과 초급 낱말도 찾는다
    expect(find('gravely').hits[0]?.term).toBe('gravely');
    expect(find('brothers').hits[0]?.term).toBe('brother');
    expect(wordIndex().byForm.has('held') && advIndex().byForm.has('gravely')).toBe(true);
  });
  it('표현은 이름이 같을 때 찾는다. 임시 안내(…_unsure)는 뜻으로 보여 주지 않는다', () => {
    const r = find('pick up');
    expect(r.hits[0]).toMatchObject({ id: 'en.pick_up', kind: 'phrase', term: 'pick up' });
    expect(r.hits[0].senses.length).toBeGreaterThan(1);
    expect(r.hits[0].senses.every((k) => !k.includes('문맥 확인'))).toBe(true);
  });
  it('이 방에서 내가 적은 뜻을 따로 보여 준다. 다른 방의 뜻은 보여 주지 않는다', () => {
    const d = emptyData();
    rememberSense(d, { exprId: 'w.hold', ko: '붙들다(내 말로)', scope: 'c:room' }, '2026-06-10T00:00:00.000Z');
    rememberSense(d, { exprId: 'w.hold', ko: '다른 방의 뜻', scope: 'c:other' }, '2026-06-10T00:00:00.000Z');
    expect(find('held', d).hits[0].mine).toEqual(['붙들다(내 말로)']);
    expect(find('held', d, 'c:other').hits[0].mine).toEqual(['다른 방의 뜻']);
    expect(find('held', d, '').hits[0].mine).toEqual([]);
  });
  it('사전에 없으면 빈 결과다. 한 글자 다른 낱말을 기기 안에서 찾아 권하고, 적어 둔 뜻이 있으면 보여 준다', () => {
    const r = find('zzzqx');
    expect([r.hits, r.near, r.noted]).toEqual([[], [], []]);
    expect(find('monent').near).toContain('moment');
    expect(find('recieve').near.length).toBeLessThanOrEqual(3);
    const d = emptyData();
    rememberSense(d, { exprId: noteId('Zzzqx'), ko: '지어낸 말', scope: 'c:room' }, '2026-06-10T00:00:00.000Z');
    expect(find('zzzqx', d).noted).toEqual(['지어낸 말']);
    expect(noteId('Pick  Up')).toBe('w.pick_up');
  });
  it('찾는 것만으로는 아무것도 바뀌지 않는다', () => {
    const d = emptyData();
    const before = JSON.stringify(d);
    find('held', d);
    find('zzzqx', d);
    expect(JSON.stringify(d)).toBe(before);
  });
});
