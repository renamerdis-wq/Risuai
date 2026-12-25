import { describe, expect, it } from 'vitest';
import { dayPlan, mixOrder, planSetting } from '../src/core/plan';
import { startSession } from '../src/core/store';

const T = '2026-12-25';
function world(due: number, fresh: number, settings: any = { dailyTotal: 10, dailyNew: 3 }) {
  const sentences: any[] = [];
  const cards: any[] = [];
  const add = (id: string, srs: any) => {
    sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', ko: '지어낸 문장', link: 'confirmed', savedAt: '2026-12-01T00:00:00.000Z' });
    cards.push({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-12-01T00:00:' + String(cards.length % 60).padStart(2, '0') + '.000Z', srs });
  };
  for (let i = 0; i < due; i++) add('d' + String(i).padStart(3, '0'), { stage: 1, due: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}`, learnedOn: '2026-10-01' });
  for (let i = 0; i < fresh; i++) add('f' + i, { stage: -1 });
  return { sentences, cards, reviews: [] as any[], settings } as any;
}
const log = (cardId: string, fresh: boolean, first = 'correct') => ({ cardId, date: T, at: T + 'T01:00:00.000Z', mode: 'recall', first, hint: false, stage: 0, fresh });
const kinds = (d: any, q: string[]) => q.map((id) => (id.startsWith('f') ? '새' : '복')).join(' ');

describe('하루 학습량', () => {
  it('섞는 순서: 복습 7 · 새 3 은 복 새 복 복 새 복 복 복 새 복', () => {
    expect(mixOrder(7, 3).map((k) => (k === 'fresh' ? '새' : '복')).join(' ')).toBe('복 새 복 복 새 복 복 복 새 복');
    expect(mixOrder(9, 1).indexOf('fresh')).toBeLessThanOrEqual(2);
    expect(mixOrder(0, 3)).toEqual(['fresh', 'fresh', 'fresh']);
    expect(mixOrder(4, 0)).toEqual(['review', 'review', 'review', 'review']);
    for (const [r, f] of [[7, 3], [1, 9], [20, 10], [3, 3]]) expect(mixOrder(r, f).filter((k) => k === 'fresh').length).toBe(f);
  });
  it('복습이 100장 밀려도 가장 오래된 7장과 새 표현 3장만 담는다', () => {
    const d = world(100, 5);
    const p = dayPlan(d, T);
    expect([p.size, p.freshLeft, p.reviewLeft, p.backlog, p.spareFresh, p.met]).toEqual([10, 3, 7, 93, 2, false]);
    const s = startSession(d, T);
    expect(kinds(d, s.queue)).toBe('복 새 복 복 새 복 복 복 새 복');
    expect(s.plan).toBe(true);
    const dues = s.queue.filter((id) => id.startsWith('d')).map((id) => d.cards.find((c: any) => c.id === id).srs.due);
    expect(dues.every((x: string) => x === '2026-11-01' || x === '2026-11-02')).toBe(true);
  });
  it('오늘 마친 서로 다른 카드만 한도에서 뺀다. 건너뛴 것과 같은 카드 두 번은 세지 않고, 다시 들어와도 한도가 되살아나지 않는다', () => {
    const d = world(100, 5);
    d.reviews.push(log('f0', true), log('d000', false), log('d000', false), log('d001', false, 'skipped'));
    d.cards.find((c: any) => c.id === 'f0').srs = { stage: 0, due: '2026-12-26', learnedOn: T };
    d.cards.find((c: any) => c.id === 'd000').srs.due = '2026-12-28';
    const p = dayPlan(d, T);
    expect([p.done, p.size, p.freshLeft, p.reviewLeft]).toEqual([2, 10, 2, 6]);
    expect(startSession(d, T).queue.length).toBe(8);
    expect(startSession(d, T, { kind: 'vocab' }).queue.length).toBe(8);
  });
  it('카드가 모자라면 다른 종류를 늘리지 않고 오늘 가능한 분량으로 본다. 다 풀면 달성이고 0장은 달성이 아니다', () => {
    const d = world(2, 3);
    let p = dayPlan(d, T);
    expect([p.size, p.target, p.met]).toEqual([5, 10, false]);
    expect(dayPlan(world(0, 0), T).met).toBe(false);
    expect(dayPlan(world(100, 0), T).size).toBe(7);
    for (const c of d.cards) {
      d.reviews.push(log(c.id, c.srs.stage < 0));
      c.srs = { stage: 1, due: '2026-12-30', learnedOn: T };
    }
    p = dayPlan(d, T);
    expect([p.done, p.size, p.left, p.met]).toEqual([5, 5, 0, true]);
  });
  it('복습 전용(새 표현 0)과 더 하기', () => {
    const d = world(20, 4, { dailyTotal: 5, dailyNew: 0 });
    expect(kinds(d, startSession(d, T).queue)).toBe('복 복 복 복 복');
    const more = startSession(d, T, { extra: 2 });
    expect(more.queue.filter((id: string) => id.startsWith('f')).length).toBe(2);
    expect(more.plan).toBeUndefined();
    expect(startSession(d, T, { moreReview: 5 }).queue.length).toBe(10);
  });
  it('기존 사용자: 고르기 전에는 예전 새 표현 수를 지키고 총량은 10장 이상', () => {
    expect(planSetting({ dailyNew: 5 })).toEqual({ total: 10, fresh: 5, review: 5 });
    expect(planSetting({ dailyNew: 10 })).toEqual({ total: 10, fresh: 10, review: 0 });
    expect(planSetting({ dailyTotal: 5, dailyNew: 8 })).toEqual({ total: 5, fresh: 5, review: 0 });
    expect(planSetting({ dailyTotal: 99, dailyNew: 3 }).total).toBe(30);
  });
});
