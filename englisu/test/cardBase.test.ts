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
