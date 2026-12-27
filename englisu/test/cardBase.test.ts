import { describe, expect, it } from 'vitest';
import { baseLabel, cardBase, cardGrammar } from '../src/core/cardBase';

const card = (en: string, phrase: string, exprId?: string) => ({ start: en.indexOf(phrase), end: en.indexOf(phrase) + phrase.length, answer: phrase, exprId });

describe('L20 · 카드의 기본형과 동사(내장 사전에서)', () => {
  it('사전의 표현: 표제어가 기본형, 첫 낱말이 동사로 확인될 때만 동사', () => {
    const en = 'He had sat down before the bell rang.';
    expect(cardBase(card(en, 'sat down', 'en.sit_down'), en)).toEqual({ base: 'sit down', verb: 'sit' });
    // 낱말 사전에 없는 동사(pick · look)는 패턴의 활용형 목록으로 확인한다
    const en2 = 'She picked it up yesterday.';
    expect(cardBase(card(en2, 'picked it up', 'en.pick_up'), en2)).toEqual({ base: 'pick up', verb: 'pick' });
    // (내장 사전에 look at 은 없다. 있는 표현인 look up at 으로 본다.)
    const en3 = 'She was looking up at the sky.';
    expect(cardBase(card(en3, 'looking up at', 'en.look_up_at'), en3)).toEqual({ base: 'look up at', verb: 'look' });
    expect(cardBase(card(en3, 'looking up at', 'en.no_such_entry'), en3)).toEqual({});
  });
  it('동사가 아닌 표현은 기본형만', () => {
    const en = 'For a moment nobody spoke.';
    const b = cardBase(card(en, 'For a moment', 'en.for_a_moment'), en);
    expect(b.verb).toBeUndefined();
  });
  it('사전의 낱말: 원형이 기본형', () => {
    const en = 'He has gone home.';
    expect(cardBase(card(en, 'gone', 'w.go'), en)).toEqual({ base: 'go', verb: 'go' });
    expect(baseLabel(card(en, 'gone', 'w.go'), { en })).toBe('go');
  });
  it('사전 연결이 없는 카드: 한 낱말이고 항목이 하나일 때, 또는 같은 자리에서 사전의 표현이 잡힐 때만', () => {
    const en = 'He held the rope.';
    expect(cardBase(card(en, 'held'), en)).toEqual({ base: 'hold', verb: 'hold' });
    const en2 = 'The made-up clerk filed it under the lamp.';
    expect(cardBase(card(en2, 'under the lamp'), en2)).toEqual({});
  });
  it('원문과 범위가 어긋나면 아무것도 돌려주지 않는다', () => {
    const en = 'He had sat down before the bell rang.';
    expect(cardBase({ ...card(en, 'sat down', 'en.sit_down'), answer: 'sat dawn' }, en)).toEqual({});
    expect(cardGrammar({ ...card(en, 'sat down', 'en.sit_down'), answer: 'sat dawn' }, { en })).toBeUndefined();
    expect(cardGrammar(card(en, 'sat down', 'en.sit_down'), undefined)).toBeUndefined();
  });
  it('기본형이 원문과 같으면 목록 · 검색용 표시는 없다', () => {
    const en = 'Sit down, please.';
    expect(baseLabel(card(en, 'Sit down', 'en.sit_down'), { en })).toBeUndefined();
  });
});

describe('L22 · 표현 속 동사와 완료형으로 시작하는 카드(사전 연결 없는 카드, 가상 문장)', () => {
  const gram = (en: string, phrase: string) => cardGrammar(card(en, phrase), { en });
  it('who knew how long: knew 만 know 의 과거형으로 알린다(표현 전체의 기본형 · 시제는 말하지 않는다)', () => {
    for (const [en, phrase] of [['The printer had been jammed for who knew how long before anyone noticed.', 'who knew how long'], ['Who knew how long it would take?', 'Who knew how long']] as const) {
      const g = gram(en, phrase)!;
      expect(g.inner, en).toBe(true);
      expect(g.base, en).toBeUndefined();
      expect(g.tense, en).toBeUndefined();
      expect(g.verb, en).toMatchObject({ lemma: 'know', surface: 'knew', forms: ['know', 'knew', 'known'], tick: 'past', note: 'knew: know의 과거형이에요.' });
    }
    const s = gram('Who knows how long it will take?', 'Who knows how long')!;
    expect(s.verb).toMatchObject({ surface: 'knows', kind: 's', note: 'knows: know의 3인칭 단수 현재형이에요.' });
    expect(s.verb!.tick).toBeUndefined();
    // 앞의 had been jammed 을 이 표현에 붙이지 않는다
    expect(gram('The printer had been jammed for who knew how long before anyone noticed.', 'had been jammed')).toBeUndefined();
  });
  it('같은 질문에서 knew 한 낱말 카드는 예전 그대로(know, 과거형)', () => {
    const g = gram('Who knew how long it would take?', 'knew')!;
    expect(g.base).toBe('know');
    expect(g.verb).toMatchObject({ tick: 'past' });
    expect(g.inner).toBeUndefined();
  });
  it('had sat down: 카드가 had 부터 잡혀 있어도 sat down 카드와 같은 결과', () => {
    const en = 'She had sat down.';
    const a = gram(en, 'sat down')!;
    const b = gram(en, 'had sat down')!;
    const c = gram(en, 'sat')!;
    for (const g of [a, b]) {
      expect(g.base).toBe('sit down');
      expect([g.verb!.tick, g.tense!.id, g.tense!.span]).toEqual(['pp', 'pastPerfect', 'had sat down']);
    }
    expect([c.base, c.verb!.tick, c.tense!.id]).toEqual(['sit', 'pp', 'pastPerfect']);
    // 끼움말 하나까지
    expect(gram('She had already sat down.', 'had already sat down')!.tense).toMatchObject({ id: 'pastPerfect', span: 'had already sat down' });
  });
  it('보류: 조동사 뒤의 have 로 시작하는 카드는 현재완료라고 하지 않고, 사전이 모르는 뒤쪽은 보충하지 않는다', () => {
    const g = gram('He would never have gone.', 'have gone')!;
    expect([g.verb!.tick, g.tense]).toEqual(['pp', undefined]);
    // (L26) 사전 연결이 없어도 내장 사전으로 확인되는 동사는 원문으로 판정한다: had + -ly 부사 하나 + 과거분사 → 과거완료
    const f = gram('She had quietly folded the map.', 'had quietly folded')!;
    expect([f.fromSentence, f.verb!.lemma, f.verb!.tick, f.tense?.id]).toEqual([true, 'fold', 'pp', 'pastPerfect']);
    // 확인되지 않는 낱말은 여전히 보충하지 않는다
    expect(gram('She had quietly blorfed the map.', 'had quietly blorfed')).toBeUndefined();
    // 단독 sat down 은 여전히 한 열로 확정하지 않는다
    expect(gram('sat down', 'sat down')!.verb!.tick).toBeUndefined();
  });
});

