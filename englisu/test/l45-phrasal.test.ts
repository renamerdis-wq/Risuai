/** L45 구동사 단계별 출제: 동사 → 짝이 되는 말 → 표현 전체(첫 빈칸이 짝말이면 짝말 → 동사 → 전체) */
import { describe, expect, it } from 'vitest';
import { blankLevels, blankPart, currentBlank, migrateBlankSteps, nextBlankLevel, BLANK_VER } from '../src/core/blank';
import { phrasalOf } from '../src/core/phrasal';
import { gradeCard } from '../src/core/srs';
import { matchSentence } from '../src/core/lexicon';
import { commonIndex, rpIndex } from '../src/core/lexiconData';
import type { Card, Sentence } from '../src/core/types';

const sn = (en: string): Sentence => ({ id: 's1', en, savedAt: '' }) as unknown as Sentence;
/** 사전에서 잡힌 그대로 카드를 만든다(첫 빈칸은 사전의 mask) */
const dictCard = (en: string, exprId: string, extra: Partial<Card> = {}): Card => {
  const m = [...matchSentence(en, rpIndex()), ...matchSentence(en, commonIndex())].find((x) => x.exprId === exprId)!;
  expect(m, `${exprId} 가 "${en}" 에서 잡혀야 한다`).toBeTruthy();
  const whole = m.mask.start === m.start && m.mask.end === m.end;
  return { id: 'c1', sentenceId: 's1', start: m.start, end: m.end, answer: en.slice(m.start, m.end), meaningKo: m.ko, short: whole ? undefined : { start: m.mask.start, end: m.mask.end }, source: 'dict', exprId, active: true, known: false, createdAt: '', srs: { stage: 0, due: '2026-01-01', firstOn: '2026-01-01' }, ...extra } as unknown as Card;
};
const steps = (card: Card, en: string) => blankLevels(card, sn(en)).map((r) => en.slice(r.start, r.end));

describe('세 단계', () => {
  it('give up: 동사 → 짝이 되는 말 → 표현 전체(원문의 활용형 그대로)', () => {
    const en = 'He gave up too soon.';
    const c = dictCard(en, 'en.give_up');
    expect(steps(c, en)).toEqual(['gave', 'up', 'gave up']);
    expect(blankLevels(c, sn(en)).map((r) => blankPart(c, sn(en), r))).toEqual(['verb', 'particle', 'whole']);
  });
  it('turn off: 사전의 첫 빈칸이 짝말이면 짝말 → 동사 → 전체', () => {
    const en = 'He turned off the lamp.';
    const c = dictCard(en, 'en.turn_off');
    expect(en.slice(c.short!.start, c.short!.end)).toBe('off');
    expect(steps(c, en)).toEqual(['off', 'turned', 'turned off']);
    expect(blankLevels(c, sn(en)).map((r) => blankPart(c, sn(en), r))).toEqual(['particle', 'verb', 'whole']);
  });
  it('첫 학습 → 다음 복습 → 그다음 복습: 도움 없이 맞히면 한 단계씩 나아가고 전체에서 머문다. 틀리면 한 단계 물러나고 도움을 받으면 그대로다', () => {
    const en = 'He gave up too soon.';
    let c = dictCard(en, 'en.give_up');
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const b = currentBlank(c, sn(en));
      seen.push(en.slice(b.range.start, b.range.end));
      c = gradeCard(c, { at: '', today: '2026-06-1' + i, mode: 'recall', first: 'correct', hint: false, blankLevel: b.level, blankLevels: b.levels } as any).card;
    }
    expect(seen).toEqual(['gave', 'up', 'gave up', 'gave up']);
    expect(c.blankVer).toBe(BLANK_VER);
    expect([nextBlankLevel(2, 3, 'wrong'), nextBlankLevel(0, 3, 'wrong'), nextBlankLevel(1, 3, 'helped')]).toEqual([1, 0, 1]);
  });
});

describe('적용하지 않는 것', () => {
  it('사용자가 직접 고른 빈칸이 먼저다', () => {
    const en = 'He gave up too soon.';
    const c = dictCard(en, 'en.give_up');
    const up = en.indexOf('up');
    c.blank = { start: up, end: up + 2 };
    expect(steps(c, en)).toEqual(['up']);
    expect(blankPart(c, sn(en), c.blank)).toBeUndefined();
  });
  it('두 낱말이라는 이유만으로는 적용하지 않는다: 사전에 없는 표현 · 짝말이 아닌 낱말 · 활용형 목록이 없는 고정 표현', () => {
    expect(phrasalOf({ start: 3, end: 15, meaningKo: '뜻' }, 'He quietly left early.')).toBeUndefined();
    expect(phrasalOf({ exprId: 'en.no_such_entry', start: 3, end: 10 }, 'He gave up too soon.')).toBeUndefined();
    // 사전 연결이 없는 카드: 뜻이 그 표현의 풀이와 같을 때만
    const en = 'He gave up too soon.';
    const at = en.indexOf('gave');
    expect(phrasalOf({ start: at, end: at + 7, meaningKo: '포기하다' }, en)).toBeTruthy();
    expect(phrasalOf({ start: at, end: at + 7, meaningKo: '양보하다' }, en)).toBeUndefined();
  });
  it('세 낱말 이상의 표현 · 한 낱말 카드는 예전 그대로다', () => {
    const en = 'She let out a sigh and closed the book.';
    const at = en.indexOf('let');
    const c = { id: 'c', sentenceId: 's1', start: at, end: at + 'let out a sigh'.length, answer: 'let out a sigh', meaningKo: '한숨을 내쉬다', source: 'manual', active: true, known: false, createdAt: '', srs: { stage: 0, due: '', firstOn: '' } } as unknown as Card;
    expect(phrasalOf(c, en)).toBeUndefined();
    expect(steps(c, en).length).toBeGreaterThanOrEqual(1);
    expect(steps(c, en).includes('out')).toBe(false);
  });
});

describe('예전 데이터 옮기기', () => {
  const en = 'He gave up too soon.';
  it('전체 단계(예전의 1)를 풀던 구동사 카드는 새 단계의 전체(2)로 옮긴다: 뒤로 물러나지 않는다', () => {
    const c = dictCard(en, 'en.give_up', { blankLevel: 1 });
    const before = { due: c.srs.due, stage: c.srs.stage, answer: c.answer, id: c.id };
    expect(migrateBlankSteps({ cards: [c], sentences: [sn(en)] })).toBe(true);
    const b = currentBlank(c, sn(en));
    expect([c.blankLevel, c.blankVer, en.slice(b.range.start, b.range.end)]).toEqual([2, BLANK_VER, 'gave up']);
    expect({ due: c.srs.due, stage: c.srs.stage, answer: c.answer, id: c.id }).toEqual(before);
  });
  it('첫 단계이던 카드 · 구동사가 아닌 카드 · 직접 고른 빈칸은 그대로다. 두 번 돌려도 같다', () => {
    const a = dictCard(en, 'en.give_up');
    const up = en.indexOf('up');
    const mine = dictCard(en, 'en.give_up', { blankLevel: 1, blank: { start: up, end: up + 2 } });
    const other = { id: 'c3', sentenceId: 's1', start: 0, end: 2, answer: 'He', meaningKo: '그', blankLevel: 1, source: 'manual', active: true, known: false, createdAt: '', srs: { stage: 0, due: '', firstOn: '' } } as unknown as Card;
    const data = { cards: [a, mine, other], sentences: [sn(en)] };
    migrateBlankSteps(data);
    expect([a.blankLevel, mine.blankLevel, other.blankLevel]).toEqual([undefined, 1, 1]);
    expect(migrateBlankSteps(data)).toBe(false);
  });
  it('새 방식으로 한 단계 나아간 카드(단계 1 = 짝말)는 다시 불러와도 전체로 건너뛰지 않는다', () => {
    let c = dictCard(en, 'en.give_up');
    migrateBlankSteps({ cards: [c], sentences: [sn(en)] });
    const b = currentBlank(c, sn(en));
    c = gradeCard(c, { at: '', today: '2026-06-10', mode: 'recall', first: 'correct', hint: false, blankLevel: b.level, blankLevels: b.levels } as any).card;
    migrateBlankSteps({ cards: [c], sentences: [sn(en)] });
    const n = currentBlank(c, sn(en));
    expect([c.blankLevel, en.slice(n.range.start, n.range.end)]).toEqual([1, 'up']);
  });
});
