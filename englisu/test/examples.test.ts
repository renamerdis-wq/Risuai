import { describe, expect, it } from 'vitest';
import raw from '../src/data/examples.json';
import { exampleCandidates, exampleRoom, exampleShort, exampleStart, setExamples, type Example } from '../src/core/examples';
import { LEVELS } from '../src/core/types';

/** L29 · 내장 예문(지어낸 문장) */
const T = '2026-06-10';
const ex = (i: number, level = 'A2'): Example => ({ id: `ex.t.${level}.${i}`, level: level as any, en: `Please hold on ${i} more minute.`, ko: '조금만 더 기다려 줘.', answer: 'hold on', meaningKo: '기다리다' });
const world = (due: number, fresh: number, settings: any = { dailyTotal: 10, dailyNew: 3 }) => {
  const sentences: any[] = [];
  const cards: any[] = [];
  const add = (id: string, srs: any) => {
    sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' });
    cards.push({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:00.000Z', srs });
  };
  for (let i = 0; i < due; i++) add('d' + i, { stage: 1, due: '2026-06-01', learnedOn: '2026-05-20' });
  for (let i = 0; i < fresh; i++) add('f' + i, { stage: -1 });
  return { sentences, cards, reviews: [] as any[], settings } as any;
};

describe('L29 내장 예문', () => {
  it('정답 범위가 원문에 한 번만 있을 때만 쓴다(여러 번이면 start 가 있어야 한다)', () => {
    expect(exampleStart(ex(1))).toBe(7);
    expect(exampleStart({ ...ex(1), answer: 'zzz' })).toBe(-1);
    const twice: Example = { ...ex(1), en: 'Hold on, hold on a second.', answer: 'old on' };
    expect(exampleStart(twice)).toBe(-1);
    expect(exampleStart({ ...twice, start: 1 })).toBe(1);
    expect(exampleStart({ ...ex(1), level: 'Z9' as any })).toBe(-1);
  });
  it('채울 자리: 목표 − 오늘 마친 카드 − 준비된 계획 카드. 첫날 10, 한 장 푼 뒤 9, 복습 2 + 새 3 이면 5, 복습만 설정이면 0, 한 번에 최대 10', () => {
    expect(exampleRoom(world(0, 0), T)).toBe(10);
    expect(exampleRoom(world(2, 3), T)).toBe(5);
    expect(exampleRoom(world(30, 9), T)).toBe(0);
    expect(exampleRoom(world(0, 0, { dailyTotal: 10, dailyNew: 0 }), T)).toBe(0);
    expect(exampleRoom(world(0, 0, { dailyTotal: 30, dailyNew: 3 }), T)).toBe(10);
    const d = world(0, 1);
    d.reviews.push({ cardId: 'f0', date: T, at: T + 'T01:00:00.000Z', mode: 'recall', first: 'correct', hint: false, stage: 0, fresh: true });
    d.cards[0].srs = { stage: 1, due: '2026-06-20', learnedOn: T };
    expect(exampleRoom(d, T)).toBe(9);
  });
  it('내 수준의, 아직 담지 않은 예문만. 담은 예문의 카드를 지우면 다시 후보가 되고, 수준을 낮춰 채우지 않는다', () => {
    setExamples([ex(1), ex(2), ex(3), ex(1, 'B1'), { ...ex(9), answer: 'not there' }]);
    const d = world(0, 0);
    expect(exampleCandidates(d, 'A2').map((e) => e.id)).toEqual(['ex.t.A2.1', 'ex.t.A2.2', 'ex.t.A2.3']);
    expect(exampleCandidates(d, 'B1')).toHaveLength(1);
    expect(exampleCandidates(d, 'C1')).toHaveLength(0);
    d.cards.push({ id: 'c1', exampleId: 'ex.t.A2.2' });
    expect(exampleCandidates(d, 'A2').map((e) => e.id)).toEqual(['ex.t.A2.1', 'ex.t.A2.3']);
    d.cards.pop();
    expect(exampleCandidates(d, 'A2')).toHaveLength(3);
    setExamples([]);
  });
});

describe('L29 내장 예문 자료(180장)', () => {
  const all = raw as Example[];
  it('여섯 수준에 30장씩, ID가 겹치지 않고, 모든 정답 범위가 원문 안의 적힌 자리에 있다', () => {
    expect(all).toHaveLength(180);
    expect(new Set(all.map((e) => e.id)).size).toBe(180);
    for (const lv of LEVELS) expect(all.filter((e) => e.level === lv)).toHaveLength(30);
    for (const e of all) {
      const at = exampleStart(e);
      expect(at, e.id).toBeGreaterThanOrEqual(0);
      expect(e.en.slice(at, at + e.answer.length), e.id).toBe(e.answer);
      expect(e.ko.trim() && e.meaningKo.trim(), e.id).toBeTruthy();
    }
  });
  it('여섯 수준 모두 연결된다. 첫인사와 겹치는 turn off 예문은 그 수준의 맨 뒤에 권한다', () => {
    setExamples(all);
    for (const lv of LEVELS) expect(exampleCandidates({ cards: [] }, lv)).toHaveLength(30);
    const a2 = exampleCandidates({ cards: [] }, 'A2');
    expect(a2[0].id).toBe('l29-a2-001');
    expect(a2[29].id).toBe('l29-a2-002');
    setExamples([]);
  });
  it('사이에 목적어가 끼는 표현은 첫 낱말만 먼저 가린다(목적어는 보인다). 한두 낱말은 전체를 가린다', () => {
    const pick = all.find((e) => e.answer === 'pick you up')!;
    const s = exampleShort(pick)!;
    expect(pick.en.slice(s.start, s.end)).toBe('pick');
    const acct = all.find((e) => e.answer.endsWith('into account'))!;
    const s2 = exampleShort(acct)!;
    expect(acct.en.slice(s2.start, s2.end)).toBe('taken');
    expect(exampleShort(all.find((e) => e.answer === 'wake up')!)).toBeUndefined();
  });
});

