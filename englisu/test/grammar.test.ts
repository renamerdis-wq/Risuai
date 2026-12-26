import { describe, expect, it } from 'vitest';
import { analyzeGrammar, formKind } from '../src/core/grammar';

const at = (en: string, phrase: string, nth = 0) => {
  let i = -1;
  for (let k = 0; k <= nth; k++) i = en.indexOf(phrase, i + 1);
  return { en, start: i, end: i + phrase.length };
};
const g = (en: string, phrase: string, base: string, verb?: string, nth = 0) => analyzeGrammar({ ...at(en, phrase, nth), base, verb });

describe('L20 · 기본형과 문법 해설(가상 문장)', () => {
  it('had sat down: 과거분사 열, 과거완료', () => {
    const r = g('He had sat down before the bell rang.', 'sat down', 'sit down', 'sit')!;
    expect(r.base).toBe('sit down');
    expect(r.verb).toMatchObject({ lemma: 'sit', surface: 'sat', forms: ['sit', 'sat', 'sat'], tick: 'pp', note: '이 문장의 sat: sit의 과거분사예요.' });
    expect(r.tense).toMatchObject({ id: 'pastPerfect', label: '과거완료', span: 'had sat down' });
  });
  it('sat down yesterday: 과거형 열, 단순과거', () => {
    const r = g('He sat down yesterday.', 'sat down', 'sit down', 'sit')!;
    expect(r.verb).toMatchObject({ tick: 'past' });
    expect(r.tense).toMatchObject({ id: 'simplePast', span: 'sat down' });
  });
  it('sat down 단독: 두 가능성만 알리고 열 · 시제는 고르지 않는다', () => {
    const r = g('sat down', 'sat down', 'sit down', 'sit')!;
    expect(r.verb!.tick).toBeUndefined();
    expect(r.verb!.note).toBe('sat: sit의 과거형과 과거분사에 모두 쓰이는 모양이에요.');
    expect(r.tense).toBeUndefined();
  });
  it('had a snack and sat down: 멀리 있는 had 를 붙이지 않는다', () => {
    const r = g('He had a snack and sat down.', 'sat down', 'sit down', 'sit')!;
    expect(r.tense).toBeUndefined();
    expect(r.verb!.tick).toBeUndefined();
  });
  it('같은 표현이 두 번: 첫 자리만 과거완료, 둘째 자리는 앞의 had 를 쓰지 않는다', () => {
    const en = 'He had sat down before she sat down.';
    expect(g(en, 'sat down', 'sit down', 'sit', 0)!.tense!.id).toBe('pastPerfect');
    const second = g(en, 'sat down', 'sit down', 'sit', 1)!;
    expect(second.tense).toMatchObject({ id: 'simplePast' });
    expect(second.verb!.tick).toBe('past');
  });
  it('picked it up: 기본형 pick up, 목적어는 그대로, 단순과거, 불규칙 표 없음', () => {
    const r = g('She picked it up yesterday.', 'picked it up', 'pick up', 'pick')!;
    expect(r.base).toBe('pick up');
    expect(r.verb).toMatchObject({ surface: 'picked', tick: 'past' });
    expect(r.verb!.forms).toBeUndefined();
    expect(r.tense).toMatchObject({ id: 'simplePast', span: 'picked it up' });
  });
  it('was looking at: -ing형, 과거진행형', () => {
    const r = g('She was looking at the sky.', 'looking at', 'look at', 'look')!;
    expect(r.verb).toMatchObject({ kind: 'ing', note: 'looking: look의 -ing형이에요.' });
    expect(r.verb!.tick).toBeUndefined();
    expect(r.tense).toMatchObject({ id: 'pastProgressive', span: 'was looking at' });
  });
  it('has gone home: go → went → gone, 과거분사, 현재완료', () => {
    const r = g('He has gone home.', 'gone', 'go', 'go')!;
    expect(r.verb).toMatchObject({ forms: ['go', 'went', 'gone'], tick: 'pp' });
    expect(r.tense).toMatchObject({ id: 'presentPerfect', span: 'has gone' });
  });
  it('shook his head: shake → shook → shaken, 과거형', () => {
    const r = g('He shook his head.', 'shook his head', "shake one's head", 'shake')!;
    expect(r.base).toBe("shake one's head");
    expect(r.verb).toMatchObject({ forms: ['shake', 'shook', 'shaken'], tick: 'past' });
    expect(r.tense!.id).toBe('simplePast');
  });
  it('would have gone: 현재완료로 보지 않는다(과거분사라는 것만)', () => {
    const r = g('She would have gone.', 'gone', 'go', 'go')!;
    expect(r.tense).toBeUndefined();
    expect(r.verb!.tick).toBe('pp');
  });
  it('조동사와 have 사이에 부사가 있어도 현재완료로 보지 않는다(1.55.0의 오판)', () => {
    for (const en of ['He would never have gone.', 'She could not have gone.', 'They should already have gone.', 'He would never have already gone.', 'She seems to have gone.', "He wouldn't have gone.", "She'd have gone."]) {
      const r = g(en, 'gone', 'go', 'go')!;
      expect(r.tense, en).toBeUndefined();
      expect(r.verb!.tick, en).toBe('pp');
    }
    expect(g('She has gone.', 'gone', 'go', 'go')!.tense).toMatchObject({ id: 'presentPerfect', note: '과거의 경험이나 일이 지금과 이어져 있어요.' });
  });
  it('검수한 끼움말 하나는 건너뛴다: had already sat · had not sat (표시하는 구간에 그 말도 남긴다)', () => {
    const a = g('She had already sat down.', 'sat down', 'sit down', 'sit')!;
    expect([a.verb!.tick, a.tense!.id, a.tense!.span]).toEqual(['pp', 'pastPerfect', 'had already sat down']);
    const n = g('She had not sat down.', 'sat down', 'sit down', 'sit')!;
    expect([n.verb!.tick, n.tense!.id, n.tense!.span]).toEqual(['pp', 'pastPerfect', 'had not sat down']);
    expect(g("She hasn't gone yet.", 'gone', 'go', 'go')!.tense!.id).toBe('presentPerfect');
    // 끼움말이 둘이거나 목록에 없는 말이면 보류한다
    expect(g('She had quite suddenly sat down.', 'sat down', 'sit down', 'sit')!.tense).toBeUndefined();
    expect(g('She had, in the end, sat down.', 'sat down', 'sit down', 'sit')!.tense).toBeUndefined();
  });
  it('원형과 과거분사가 같은 동사(come · run): 완료 조동사가 있을 때만 과거분사', () => {
    const c = g('She has come home.', 'come', 'come', 'come')!;
    expect([c.verb!.tick, c.tense!.id]).toEqual(['pp', 'presentPerfect']);
    const r = g('They had run away.', 'run away', 'run away', 'run')!;
    expect([r.verb!.tick, r.tense!.id, r.tense!.span]).toEqual(['pp', 'pastPerfect', 'had run away']);
    for (const en of ['They run away.', 'They can run away.']) {
      const x = g(en, 'run away', 'run away', 'run')!;
      expect([x.verb!.tick, x.tense], en).toEqual([undefined, undefined]);
    }
    const st = g('She has set it down.', 'set it down', 'set down', 'set')!;
    expect([st.verb!.tick, st.tense!.id]).toEqual(['pp', 'presentPerfect']);
  });
  it('단정하지 않는 경우: 수동태 · 축약형 · had been', () => {
    expect(g('The rug was shaken out.', 'shaken', 'shake', 'shake')!.tense).toBeUndefined();
    const d = g("He'd sat down already.", 'sat down', 'sit down', 'sit')!;
    expect([d.tense, d.verb!.tick]).toEqual([undefined, undefined]);
    expect(g('It had been taken away.', 'taken away', 'take away', 'take')!.tense).toBeUndefined();
    expect(g('He was held back.', 'held back', 'hold back', 'hold')!.verb!.tick).toBeUndefined();
  });
  it('세 형태가 같은 동사(set): 과거형으로 확정하지 않는다', () => {
    const r = g('He set the bag down on the mat.', 'set the bag down', 'set down', 'set')!;
    expect(r.tense).toBeUndefined();
    expect(r.verb).toMatchObject({ kind: 'all', note: 'set: 원형 · 과거형 · 과거분사의 모양이 같아요.' });
    expect(r.verb!.tick).toBeUndefined();
  });
  it('기본형이나 동사를 모르면 덜 말한다. 범위가 원문과 맞지 않으면 아무것도', () => {
    expect(analyzeGrammar({ en: 'He sat down.', start: 3, end: 11 })).toBeUndefined();
    expect(analyzeGrammar({ en: 'He sat down.', start: 3, end: 11, base: 'sit down' })).toEqual({ base: 'sit down' });
    expect(analyzeGrammar({ en: 'He sat down.', start: 3, end: 99, base: 'sit down', verb: 'sit' })).toBeUndefined();
    // 범위 안에 그 동사의 형태가 없으면 기본형만
    expect(analyzeGrammar({ en: 'He sat down.', start: 7, end: 11, base: 'sit down', verb: 'sit' })).toEqual({ base: 'sit down' });
  });
  it('형태 판정', () => {
    expect([formKind('sat', 'sit'), formKind('sitting', 'sit'), formKind('sits', 'sit'), formKind('sit', 'sit')]).toEqual(['pastpp', 'ing', 's', 'base']);
    expect([formKind('went', 'go'), formKind('gone', 'go'), formKind('goes', 'go'), formKind('going', 'go')]).toEqual(['past', 'pp', 's', 'ing']);
    expect([formKind('picked', 'pick'), formKind('tried', 'try'), formKind('stopped', 'stop'), formKind('smiled', 'smile'), formKind('making', 'make')]).toEqual(['pastpp', 'pastpp', 'pastpp', 'pastpp', 'ing']);
    expect(formKind('sad', 'sit')).toBeUndefined();
  });
});
