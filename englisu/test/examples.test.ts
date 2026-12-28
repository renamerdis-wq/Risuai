import { describe, expect, it } from 'vitest';
import raw from '../src/data/examples.json';
import { exampleCandidates, exampleBlank, exampleRoom, exampleStart, setExamples, type Example } from '../src/core/examples';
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

describe('L29 내장 예문 자료(220장: A1~B2 30장씩, C1 · C2 50장씩)', () => {
  const all = raw as Example[];
  it('여섯 수준에 30장씩, ID가 겹치지 않고, 모든 정답 범위가 원문 안의 적힌 자리에 있다', () => {
    expect(all).toHaveLength(220);
    expect(new Set(all.map((e) => e.id)).size).toBe(220);
    expect(new Set(all.map((e) => e.en)).size).toBe(220);
    for (const lv of LEVELS) expect(all.filter((e) => e.level === lv)).toHaveLength(lv === 'C1' || lv === 'C2' ? 50 : 30);
    for (const e of all) {
      const at = exampleStart(e);
      expect(at, e.id).toBeGreaterThanOrEqual(0);
      expect(e.en.slice(at, at + e.answer.length), e.id).toBe(e.answer);
      expect(e.ko.trim() && e.meaningKo.trim(), e.id).toBeTruthy();
    }
  });
  it('여섯 수준 모두 연결된다. 첫인사와 겹치는 turn off 예문은 그 수준의 맨 뒤에 권한다', () => {
    setExamples(all);
    for (const lv of LEVELS) expect(exampleCandidates({ cards: [] }, lv)).toHaveLength(lv === 'C1' || lv === 'C2' ? 50 : 30);
    // 기존 고급 예문 30장을 이미 담은 사람: 새 20장이 남는다(031~050)
    for (const lv of ['C1', 'C2'] as const) {
      const had = all.filter((e) => e.level === lv).slice(0, 30).map((e, i) => ({ id: 'c' + i, exampleId: e.id }));
      const left = exampleCandidates({ cards: had as any }, lv);
      expect(left).toHaveLength(20);
      expect(left[0].id).toBe(`l29-${lv.toLowerCase()}-031`);
    }
    const a2 = exampleCandidates({ cards: [] }, 'A2');
    expect(a2[0].id).toBe('l29-a2-001');
    expect(a2[29].id).toBe('l29-a2-002');
    setExamples([]);
  });
  it('처음 가리는 범위는 직접 만든 카드와 같은 규칙이다: 긴 표현은 핵심 낱말부터 가리고 목적어 · 나머지는 보인다', () => {
    const first = (id: string) => {
      const e = all.find((x) => x.id === id)!;
      const b = exampleBlank(e)!;
      return e.en.slice(b.start, b.end);
    };
    expect(first('l29-b1-006')).toBe('pick');
    expect(first('l29-b2-012')).toBe('take');
    expect(first('l29-b2-019')).toBe('let');
    expect(first('l29-b2-030')).toBe('tell');
    expect(first('l29-a2-001')).toBe('wake');
    expect(first('l29-a1-001')).toBe('name');
    // 180장 모두: 가린 범위가 정답 범위 안에 있고, 가린 뒤에도 문장에 낱말이 남는다
    for (const e of all) {
      const at = exampleStart(e);
      const b = exampleBlank(e)!;
      expect(b.start >= at && b.end <= at + e.answer.length, e.id).toBe(true);
      expect((e.en.slice(0, b.start) + e.en.slice(b.end)).trim().length, e.id).toBeGreaterThan(3);
    }
  });
});

