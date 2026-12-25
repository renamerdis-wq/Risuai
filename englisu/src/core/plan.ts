/**
 * 하루 학습량(학습 UX 2.0 ②).
 * - 하루 총량 안에서 새 표현 몫과 복습 몫을 나눈다. 복습이 아무리 밀려도 새 표현 몫은 지킨다.
 * - 오늘 이미 마친 서로 다른 카드를 종류별 한도에서 뺀다(건너뛴 것 · 같은 카드 재연습은 세지 않는다).
 * - 카드가 모자라면 다른 종류를 몰래 늘리지 않고 '오늘 가능한 분량'으로 본다. 그 분량을 다 풀면 달성이다.
 * - 아무것도 풀지 않은 날은 달성이 아니다.
 */
import type { AppData, Card, LocalDate } from './types';
import { dueCards, newCards } from './srs';

export const PLAN = { total: 10, fresh: 3, min: 1, max: 30, presets: [5, 10, 20] } as const;

/** 설정에서 읽은 하루 총량과 새 표현 몫. 아직 고르지 않은 기존 사용자는 예전 새 표현 수를 지키고 총량은 10장 이상으로 본다. */
export function planSetting(s: { dailyTotal?: number; dailyNew: number }): { total: number; fresh: number; review: number } {
  const total = Math.max(PLAN.min, Math.min(PLAN.max, Math.round(s.dailyTotal ?? Math.max(PLAN.total, s.dailyNew))));
  const fresh = Math.max(0, Math.min(total, Math.round(s.dailyNew)));
  return { total, fresh, review: total - fresh };
}

export interface DayPlan {
  /** 설정한 하루 총량과 종류별 한도 */
  target: number;
  freshLimit: number;
  reviewLimit: number;
  /** 오늘 마친 서로 다른 카드 수(한도와 무관) */
  freshDone: number;
  reviewDone: number;
  /** 오늘 계획에서 남은 장수(지금 풀 수 있는 카드만) */
  freshLeft: number;
  reviewLeft: number;
  left: number;
  /** 오늘 가능한 계획 장수와 그 가운데 마친 장수 */
  size: number;
  done: number;
  freshSize: number;
  reviewSize: number;
  met: boolean;
  /** 계획 밖에 남는 것: 밀린 복습, 더 배울 수 있는 새 표현 */
  backlog: number;
  spareFresh: number;
  /** 계획을 넘겨 더 푼 장수 */
  extra: number;
}

/** 오늘 유효하게 마친 서로 다른 카드: 새 표현과 복습으로 나눈다. */
export function doneToday(data: Pick<AppData, 'reviews'>, today: LocalDate): { fresh: Set<string>; review: Set<string> } {
  const fresh = new Set<string>();
  const review = new Set<string>();
  for (const r of data.reviews) if (r.date === today && r.first !== 'skipped' && r.fresh) fresh.add(r.cardId);
  for (const r of data.reviews) if (r.date === today && r.first !== 'skipped' && !r.fresh && !fresh.has(r.cardId)) review.add(r.cardId);
  return { fresh, review };
}

export function dayPlan(data: Pick<AppData, 'reviews' | 'cards' | 'sentences' | 'settings'>, today: LocalDate): DayPlan {
  const set = planSetting(data.settings);
  const map = new Map(data.sentences.map((s) => [s.id, s]));
  const due = dueCards(data.cards, map, today).length;
  const fresh = newCards(data.cards, map).length;
  const d = doneToday(data, today);
  const freshDone = d.fresh.size;
  const reviewDone = d.review.size;
  const freshLeft = Math.min(Math.max(0, set.fresh - freshDone), fresh);
  const reviewLeft = Math.min(Math.max(0, set.review - reviewDone), due);
  const fd = Math.min(freshDone, set.fresh);
  const rd = Math.min(reviewDone, set.review);
  const left = freshLeft + reviewLeft;
  return {
    target: set.total,
    freshLimit: set.fresh,
    reviewLimit: set.review,
    freshDone,
    reviewDone,
    freshLeft,
    reviewLeft,
    left,
    size: fd + rd + left,
    done: fd + rd,
    freshSize: fd + freshLeft,
    reviewSize: rd + reviewLeft,
    met: left === 0 && freshDone + reviewDone > 0,
    backlog: due - reviewLeft,
    spareFresh: fresh - freshLeft,
    extra: freshDone + reviewDone - fd - rd,
  };
}

/**
 * 복습과 새 표현을 섞는 순서. 각 자리까지의 새 표현 목표를 반올림해 고르게 나누고,
 * 두 종류가 다 있으면 처음 세 장 안에 새 표현이 한 번은 나오게 한다. 예: 복습 7 · 새 3 → 복 새 복 복 새 복 복 복 새 복
 */
export function mixOrder(review: number, fresh: number): ('review' | 'fresh')[] {
  const n = review + fresh;
  const out: ('review' | 'fresh')[] = [];
  let put = 0;
  for (let i = 1; i <= n; i++) {
    const want = Math.round((i * fresh) / n);
    if (put < want) {
      out.push('fresh');
      put++;
    } else out.push('review');
  }
  const first = out.indexOf('fresh');
  if (review > 0 && first > 2) {
    out.splice(first, 1);
    out.splice(2, 0, 'fresh');
  }
  return out;
}

/** 두 종류의 카드를 mixOrder 대로 엮는다. */
export function mixCards(review: Card[], fresh: Card[]): Card[] {
  let r = 0;
  let f = 0;
  return mixOrder(review.length, fresh.length).map((k) => (k === 'fresh' ? fresh[f++] : review[r++]));
}
