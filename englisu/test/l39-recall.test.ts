/** (L39) 배운 표현 떠올리기: 복습 단계 · 예정일을 바꾸지 않고 오늘 푼 것으로 한 번만 센다 */
import { describe, expect, it } from 'vitest';
import { gradeCard, recallCards } from '../src/core/srs';
import { dayPlan } from '../src/core/plan';
import { recallPicks, startSession } from '../src/core/store';

const card = (id: string, stage: number, due?: string, extra: any = {}) => ({ id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:00.000Z', srs: { stage, due, ...extra } }) as any;
const sent = (id: string) => ({ id: 's' + id, en: 'A line.', ko: '문장', link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z' }) as any;
const g = (over: any = {}) => ({ first: 'correct', hint: false, mode: 'recall', today: '2027-01-02', at: '2027-01-02T03:00:00.000Z', keep: true, ...over }) as any;

describe('L39 배운 표현 떠올리기', () => {
  it('맞혀도 단계 · 예정일 · 빈칸 길이는 그대로이고, 풀이 기록은 남는다', () => {
    const c = card('a', 2, '2027-01-07', { learnedOn: '2026-12-31' });
    const out = gradeCard(c, g({ blankLevel: 0, blankLevels: 3 }));
    expect(out.card.srs.stage).toBe(2);
    expect(out.card.srs.due).toBe('2027-01-07');
    expect(out.card.blankLevel).toBeUndefined();
    expect(out.log).toMatchObject({ cardId: 'a', date: '2027-01-02', fresh: false, stage: 2, nextDue: '2027-01-07', first: 'correct' });
    expect(out.requeue).toBe(false);
  });
  it('틀리거나 힌트를 써도 단계를 내리지 않는다(이번 묶음 끝에 한 번 더 낼 뿐이다). 평소 채점이면 1일 단계로 내려간다', () => {
    const c = card('a', 3, '2027-01-10');
    const kept = gradeCard(c, g({ first: 'wrong' }));
    expect([kept.card.srs.stage, kept.card.srs.due, kept.requeue]).toEqual([3, '2027-01-10', true]);
    const normal = gradeCard(c, g({ first: 'wrong', keep: false }));
    expect(normal.card.srs.stage).toBe(0);
  });
  it('같은 날 다시 풀면 기록을 더 남기지 않는다(목표 · 도토리를 두 번 세지 않는다)', () => {
    const once = gradeCard(card('a', 2, '2027-01-07'), g());
    const twice = gradeCard(once.card, g());
    expect(twice.log).toBeUndefined();
    expect(twice.card.srs).toEqual(once.card.srs);
  });
  it('고르는 카드: 배웠고 기한이 안 됐고 오늘 풀지 않은 것만, 다음 복습이 가까운 순으로', () => {
    const cards = [card('new', -1), card('due', 1, '2027-01-02'), card('far', 2, '2027-01-20'), card('near', 1, '2027-01-03'), card('done', 1, '2027-01-05'), card('off', 1, '2027-01-04', {})];
    cards[5].active = false;
    const map = new Map(cards.map((c) => [c.sentenceId, sent(c.id)]));
    expect(recallCards(cards, map, '2027-01-02', new Set(['done'])).map((c) => c.id)).toEqual(['near', 'far']);
  });
  it('목표까지 남은 장수만큼만 짠다. 평소 묶음이 남아 있거나 목표를 채웠으면 비운다. 카드가 모자라면 있는 만큼', () => {
    const mk = (n: number, total: number, more: any[] = []) => {
      const cards = [...Array.from({ length: n }, (_, i) => card('c' + i, 1, '2027-01-0' + (3 + (i % 5)))), ...more];
      return { cards, sentences: cards.map((c) => sent(c.id)), reviews: [] as any[], settings: { dailyTotal: total, dailyNew: 3 } } as any;
    };
    expect(recallPicks(mk(30, 10), '2027-01-02').length).toBe(10);
    expect(recallPicks(mk(4, 10), '2027-01-02').length).toBe(4);
    expect(recallPicks(mk(0, 10), '2027-01-02').length).toBe(0);
    // 풀 새 카드가 있으면 평소 묶음이 먼저다
    expect(recallPicks(mk(30, 10, [card('fresh', -1)]), '2027-01-02').length).toBe(0);
    const d = mk(30, 10);
    const s = startSession(d, '2027-01-02', { recall: true });
    expect(s).toMatchObject({ recall: true, kind: 'review', date: '2027-01-02' });
    expect(s.queue.length).toBe(10);
    // 열 장을 떠올리면 목표를 채운 것으로 센다(한 장에 한 번)
    for (const id of s.queue) { const i = d.cards.findIndex((c: any) => c.id === id); const out = gradeCard(d.cards[i], g()); d.cards[i] = out.card; d.reviews.push(out.log); }
    expect(dayPlan(d, '2027-01-02')).toMatchObject({ goalDone: 10, met: true });
    expect(recallPicks(d, '2027-01-02').length).toBe(0);
    expect(d.cards.every((c: any) => c.srs.stage === 1 && c.srs.due >= '2027-01-03')).toBe(true);
  });
});
