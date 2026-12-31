import { describe, expect, it } from 'vitest';
import { streak } from '../src/core/srs';
import { buildQuestion, focusClause, makeCardFromCandidate, makeManualCard } from '../src/core/cards';
import { seededRng } from '../src/core/dates';
import { dueCards, gradeCard } from '../src/core/srs';
import type { Card, Sentence } from '../src/core/types';
import { validateResponse } from '../src/core/analysis';

const S: Sentence = { id: 's1', en: 'He let out a sigh and put the phone down.', ko: '그는 한숨을 내쉬고 전화기를 내려놓았다.', koSource: 'existing', link: 'confirmed', work: 'A', savedAt: '2026-12-23T01:00:00.000Z' };
const manual = () => makeManualCard({ sentence: S, start: 3, end: 17, meaningKo: '한숨을 내쉬다' });
const g = (card: Card, today: string, first: any = 'correct', hint = false) => gradeCard(card, { first, hint, mode: 'recall', today, at: today + 'T10:00:00.000Z' });

describe('카드', () => {
  it('원문 일부를 골라 뜻을 적으면 모델 없이 빈칸 카드가 된다', () => {
    const c = manual();
    expect(c.answer).toBe('let out a sigh');
    const q = buildQuestion(c, S, true);
    expect(q.mode).toBe('recall');
    // v0.4: 첫 빈칸은 핵심 한 단어다. 표현 전체(card.answer)는 그대로 남는다.
    expect(q.before + '_____' + q.after).toBe('He _____ out a sigh and put the phone down.');
    expect(q.target).toBe('let');
  });
  it('뜻이 없거나 범위가 원문 밖이면 만들지 않는다', () => {
    expect(() => makeManualCard({ sentence: S, start: 3, end: 17, meaningKo: ' ' })).toThrow();
    expect(() => makeManualCard({ sentence: S, start: 30, end: 99, meaningKo: '뜻' })).toThrow();
  });
  it('v0.4: 새 카드에 보기가 있어도 직접 입력이 먼저다. 보기는 요청용으로만 딸려 온다', () => {
    const [cand] = validateResponse('recommend', JSON.stringify([{ sentenceId: 'n', quote: 'let out a sigh', meaningKo: '한숨을 내쉬다', choiceTarget: 'let out', distractors: ['put down', 'picked up'] }]), [{ n: 'n', en: S.en }]);
    const c = makeCardFromCandidate(S, cand, undefined)!;
    const first = buildQuestion(c, S, true, seededRng(1));
    expect(first.mode).toBe('recall');
    expect(first.before + '_____' + first.after).toBe('He _____ a sigh and put the phone down.');
    expect([...first.options!].sort()).toEqual(['let out', 'picked up', 'put down']);
    // 다음 단계(표현 전체)에서는 지금 빈칸과 맞는 보기가 없으므로 보기를 주지 않는다.
    const later = buildQuestion({ ...c, blankLevel: 1 }, S, false);
    expect(later.target).toBe('let out a sigh');
    expect(later.options).toBeUndefined();
  });
  it('위치가 정해지지 않은 후보로는 카드를 만들지 않는다', () => {
    const s2 = { ...S, en: 'He let out a sigh, then let out a sigh again.' };
    const [cand] = validateResponse('recommend', JSON.stringify([{ sentenceId: 'n', quote: 'let out a sigh', meaningKo: '뜻' }]), [{ n: 'n', en: s2.en }]);
    expect(makeCardFromCandidate(s2, cand, undefined)).toBeNull();
    expect(makeCardFromCandidate(s2, cand, cand.positions[1])!.start).toBe(cand.positions[1]);
  });
  it('긴 문장은 원래 문구를 보존한 짧은 절을 제안한다', () => {
    const en = 'When the rain finally stopped and the street lights came on one by one, he let out a sigh and put the phone down, because nobody was going to call him back tonight.';
    const at = en.indexOf('let out a sigh');
    const [lo, hi] = focusClause(en, at, at + 14)!;
    expect(en.slice(lo, hi)).toContain('let out a sigh');
    expect(hi - lo).toBeLessThan(en.length);
    expect(en).toContain(en.slice(lo, hi));
  });
});

describe('복습 간격', () => {
  it('새 카드 학습 완료 → 다음 날 원문 복원형', () => {
    const r = g(manual(), '2026-12-23');
    expect(r.card.srs).toMatchObject({ stage: 0, due: '2026-12-24', learnedOn: '2026-12-23' });
    expect(r.log).toMatchObject({ fresh: true, first: 'correct' });
    const smap = new Map([[S.id, S]]);
    expect(dueCards([r.card], smap, '2026-12-23')).toHaveLength(0);
    expect(dueCards([r.card], smap, '2026-12-24')).toHaveLength(1);
    expect(buildQuestion(r.card, S, r.card.srs.stage < 0).mode).toBe('recall');
  });
  it('힌트 없이 첫 시도 정답 → 1 → 3 → 7 → 14 → 30일, 이후 30일 유지', () => {
    let c = g(manual(), '2026-01-01').card;
    const dues: string[] = [c.srs.due!];
    for (let i = 0; i < 6; i++) {
      c = g(c, c.srs.due!).card;
      dues.push(c.srs.due!);
    }
    expect(dues).toEqual(['2026-01-02', '2026-01-05', '2026-01-12', '2026-01-26', '2026-02-25', '2026-03-27', '2026-04-26']);
  });
  it('힌트 사용 또는 오답 → 이번 학습 끝에 한 번 더, 다음 날 1일 단계부터', () => {
    let c = g(manual(), '2026-01-01').card;
    c = g(c, '2026-01-02').card;
    c = g(c, '2026-01-05').card;
    expect(c.srs.stage).toBe(2);
    const wrong = g(c, '2026-01-12', 'wrong');
    expect(wrong.requeue).toBe(true);
    expect(wrong.card.srs).toMatchObject({ stage: 0, due: '2026-01-13' });
    const hinted = g(c, '2026-01-12', 'correct', true);
    expect(hinted.requeue).toBe(true);
    expect(hinted.card.srs.stage).toBe(0);
  });
  it('같은 날 반복한 정답으로 간격을 여러 단계 올리지 않는다', () => {
    let c = g(manual(), '2026-01-01').card;
    c = g(c, '2026-01-02').card;
    const again = g(c, '2026-01-02');
    expect(again.card.srs).toEqual(c.srs);
    expect(again.log).toBeUndefined();
  });
  it('하루를 건너뛰면 밀린 카드부터 보여준다', () => {
    const a = { ...g(manual(), '2026-01-01').card, id: 'a' };
    const b = { ...g(manual(), '2026-01-03').card, id: 'b' };
    expect(dueCards([b, a], new Map([[S.id, S]]), '2026-01-10').map((c) => c.id)).toEqual(['a', 'b']);
  });
  it('아는 표현·건너뜀은 출제하거나 기록하지 않는다. (L40) 번역 연결이 미확인인 문장의 카드는 출제한다', () => {
    const c = g(manual(), '2026-01-01').card;
    expect(dueCards([{ ...c, known: true }], new Map([[S.id, S]]), '2026-01-09')).toHaveLength(0);
    expect(dueCards([c], new Map([[S.id, { ...S, link: 'unconfirmed' as const }]]), '2026-01-09')).toHaveLength(1);
    expect(dueCards([c], new Map([[S.id, { ...S, en: '' }]]), '2026-01-09')).toHaveLength(0);
    expect(g(c, '2026-01-09', 'skipped').log).toBeUndefined();
  });
});

describe('연속 학습일(하루 한 장부터)', () => {
  const r = (date: string, first = 'correct') => ({ cardId: 'c', date, at: date + 'T01:00:00.000Z', mode: 'recall', first, hint: false, stage: 0, fresh: true }) as any;
  it('하루에 한 장만 풀어도 이어지고, 같은 날 여러 번은 하루로 센다', () => {
    expect(streak([r('2026-06-09'), r('2026-06-10'), r('2026-06-10'), r('2026-06-11')], '2026-06-11')).toBe(3);
    // 오늘 아직 안 풀었으면 어제까지를 보여 준다
    expect(streak([r('2026-06-09'), r('2026-06-10')], '2026-06-11')).toBe(2);
    expect(streak([r('2026-06-08')], '2026-06-11')).toBe(0);
  });
  it('건너뛴 것만 있는 날은 세지 않는다', () => {
    expect(streak([r('2026-06-10'), r('2026-06-11', 'skipped')], '2026-06-11')).toBe(1);
    expect(streak([r('2026-06-09'), r('2026-06-10', 'skipped'), r('2026-06-11')], '2026-06-11')).toBe(1);
  });
});

