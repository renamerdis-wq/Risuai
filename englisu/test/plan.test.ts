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
  it('L25: 준비된 묶음과 하루 목표는 따로다. 복습 2 · 새 3 을 다 풀어도 5/10이고 달성이 아니다', () => {
    const d = world(2, 3);
    let p = dayPlan(d, T);
    expect([p.size, p.target, p.met, p.goalDone, p.goalLeft]).toEqual([5, 10, false, 0, 10]);
    expect(dayPlan(world(0, 0), T).met).toBe(false);
    // (L27) 새 카드가 없으면 남은 목표만큼 기한이 된 복습으로 채운다: 복습 100 · 새 0 → 10장
    expect(dayPlan(world(100, 0), T).size).toBe(10);
    for (const c of d.cards) {
      d.reviews.push(log(c.id, c.srs.stage < 0));
      c.srs = { stage: 1, due: '2026-12-30', learnedOn: T };
    }
    p = dayPlan(d, T);
    expect([p.done, p.size, p.left, p.bundleDone, p.met, p.goalDone, p.goalLeft]).toEqual([5, 5, 0, true, false, 5, 5]);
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
  it('L25 표: 복습이 모자라면 담아 둔 새 카드로 그만큼만 채운다(복습 0 · 2 · 5 · 7 · 30장 → 새 10 · 8 · 5 · 3 · 3장). 목표는 늘 설정한 총량이다', () => {
    // [오늘 복습 가능, 새 카드 보유] → [묶음 장수, 그중 복습, 그중 새 표현]
    const table: [number, number, number, number, number][] = [
      [0, 0, 0, 0, 0],
      [0, 1, 1, 0, 1],
      [0, 2, 2, 0, 2],
      [0, 30, 10, 0, 10],
      [2, 30, 10, 2, 8],
      [5, 30, 10, 5, 5],
      [5, 3, 8, 5, 3],
      [7, 30, 10, 7, 3],
      [30, 30, 10, 7, 3],
      [30, 0, 10, 10, 0],
      // (L27 검수표) 100+10 → 7+3, 100+2 → 8+2, 100+0 → 10+0, 5+5 → 5+5, 0+10 → 0+10, 5+0 → 5, 0+0 → 0
      [100, 10, 10, 7, 3],
      [100, 2, 10, 8, 2],
      [100, 0, 10, 10, 0],
      [5, 5, 10, 5, 5],
      [5, 0, 5, 5, 0],
    ];
    for (const [due, fresh, size, r, f] of table) {
      const p = dayPlan(world(due, fresh), T);
      expect([due, fresh, p.size, p.reviewSize, p.freshSize, p.target]).toEqual([due, fresh, size, r, f, 10]);
      expect(p.met).toBe(false);
    }
    // 복습만 하는 설정(새 표현 0)은 채우지 않는다.
    expect(dayPlan(world(2, 30, { dailyTotal: 10, dailyNew: 0 }), T).freshSize).toBe(0);
    const solve = (d: any, id: string, fresh: boolean) => { d.reviews.push(log(id, fresh)); d.cards.find((c: any) => c.id === id).srs = { stage: 1, due: '2027-01-05', learnedOn: T }; };
    // 두 장만 준비해 둘 다 풀면 2/10, 남은 8장. 새 카드 8장을 담아도 2/10 그대로이고, 다 풀어야 10/10이다.
    const d = world(0, 2);
    solve(d, 'f0', true);
    solve(d, 'f1', true);
    let p = dayPlan(d, T);
    expect([p.bundleDone, p.met, p.goalDone, p.goalLeft, p.left]).toEqual([true, false, 2, 8, 0]);
    const more = world(0, 8);
    for (const c of more.cards) c.id = 'g' + c.id;
    d.cards.push(...more.cards.map((c: any) => ({ ...c, sentenceId: 'x' + c.sentenceId })));
    d.sentences.push(...more.sentences.map((x: any) => ({ ...x, id: 'x' + x.id })));
    p = dayPlan(d, T);
    expect([p.met, p.goalDone, p.left, p.freshLeft]).toEqual([false, 2, 8, 8]);
    for (const c of more.cards) solve(d, c.id, true);
    p = dayPlan(d, T);
    expect([p.met, p.goalDone, p.goalLeft]).toEqual([true, 10, 0]);
    // 달성 뒤에 더 담은 카드는 목표를 되돌리지 않는다. 같은 카드를 다시 풀거나 건너뛴 것은 세지 않는다.
    const late = world(0, 3);
    d.cards.push(...late.cards.map((c: any) => ({ ...c, id: 'h' + c.id, sentenceId: 'y' + c.sentenceId })));
    d.sentences.push(...late.sentences.map((x: any) => ({ ...x, id: 'y' + x.id })));
    d.reviews.push(log('f0', false), log('hf0', true, 'skipped'));
    p = dayPlan(d, T);
    expect([p.met, p.goalDone]).toEqual([true, 10]);
  });
  it('L27: 이어 풀 때는 목표까지 남은 장수만 배정한다(7/10 → 복습 3장, 8/10에 새 카드를 담아도 2장까지). 목표가 5 · 30장이어도, 한쪽 몫이 0이어도 같다', () => {
    const solve = (d: any, id: string, fresh: boolean) => { d.reviews.push(log(id, fresh)); d.cards.find((c: any) => c.id === id).srs = { stage: 1, due: '2027-01-05', learnedOn: T }; };
    // 복습 100 · 새 0 에서 7장을 푼 계정: 남은 3장을 복습으로
    const d = world(100, 0);
    for (let i = 0; i < 7; i++) solve(d, 'd' + String(i).padStart(3, '0'), false);
    let p = dayPlan(d, T);
    expect([p.goalDone, p.goalLeft, p.reviewLeft, p.freshLeft, p.left, p.met]).toEqual([7, 3, 3, 0, 3, false]);
    expect(startSession(d, T).queue).toHaveLength(3);
    // 8장째를 풀고 새 카드 다섯 장을 담아도 남은 2장까지만(새 카드가 먼저 자리를 채운다)
    solve(d, 'd007', false);
    const more = world(0, 5);
    d.cards.push(...more.cards.map((c: any) => ({ ...c, id: 'n' + c.id, sentenceId: 'n' + c.sentenceId })));
    d.sentences.push(...more.sentences.map((x: any) => ({ ...x, id: 'n' + x.id })));
    p = dayPlan(d, T);
    expect([p.goalDone, p.left, p.freshLeft, p.reviewLeft]).toEqual([8, 2, 2, 0]);
    const q = startSession(d, T).queue;
    expect(q).toHaveLength(2);
    for (const id of q) solve(d, id, true);
    p = dayPlan(d, T);
    expect([p.met, p.goalDone, p.left]).toEqual([true, 10, 0]);
    // 달성 뒤에는 자동으로 더 넣지 않는다(더 하기는 직접 고른다)
    expect(startSession(d, T).queue).toHaveLength(0);
    expect(startSession(d, T, { moreReview: 4 }).queue).toHaveLength(4);
    // 목표 5장 · 30장
    expect([dayPlan(world(100, 0, { dailyTotal: 5, dailyNew: 2 }), T).size, dayPlan(world(100, 10, { dailyTotal: 5, dailyNew: 2 }), T).freshSize]).toEqual([5, 2]);
    const big = dayPlan(world(40, 20, { dailyTotal: 30, dailyNew: 3 }), T);
    expect([big.size, big.reviewSize, big.freshSize]).toEqual([30, 27, 3]);
    // 새 표현 몫이 0이면 새 카드를 자동으로 넣지 않고, 복습 몫이 0이면 복습을 자동으로 넣지 않는다
    const ro = dayPlan(world(3, 20, { dailyTotal: 10, dailyNew: 0 }), T);
    expect([ro.size, ro.freshSize, ro.reviewSize]).toEqual([3, 0, 3]);
    const no = dayPlan(world(50, 4, { dailyTotal: 10, dailyNew: 10 }), T);
    expect([no.size, no.freshSize, no.reviewSize]).toEqual([4, 4, 0]);
  });
});
