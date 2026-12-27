/**
 * 하루 학습량(학습 UX 2.0 ②).
 * - 하루 총량 안에서 새 표현 몫과 복습 몫을 나눈다. 복습이 아무리 밀려도 새 표현 몫은 지킨다.
 * - 오늘 이미 마친 서로 다른 카드를 종류별 한도에서 뺀다(건너뛴 것 · 같은 카드 재연습은 세지 않는다).
 * - (L25) 하루 목표의 분모는 설정한 총량 그대로다. 준비된 묶음을 다 풀어도 총량에 못 미치면 달성이 아니다(2장을 풀면 2/10).
 *   오늘 처음 마친 서로 다른 카드만 센다(재풀이 · 건너뛰기 · 체험 · 담기만 한 것은 세지 않는다). 더 풀기로 푼 카드도 센다.
 * - (L25 · L27) 묶음은 목표까지 남은 장수 안에서 짠다: 기본 복습 몫 → 남는 자리는 담아 둔 새 카드 → 그래도 모자라면 남은 기한 도래 복습.
 *   미래 복습은 앞당기지 않는다. 한 종류의 몫이 0인 설정은 그 종류를 자동으로 넣지 않는다.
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
  /** 준비된 묶음(지금 풀 수 있는 계획)의 장수와 그 가운데 마친 장수 */
  size: number;
  done: number;
  freshSize: number;
  reviewSize: number;
  /** 하루 목표: 오늘 마친 서로 다른 카드 수(총량과 견준다)와 목표까지 남은 장수 */
  goalDone: number;
  goalLeft: number;
  /** 목표 달성: 마친 카드가 설정한 총량에 닿았다 */
  met: boolean;
  /** 준비된 묶음을 다 풀었다(목표에는 못 미쳤을 수 있다) */
  bundleDone: boolean;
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
  // (L27) 오늘 묶음은 '목표까지 남은 장수' 안에서만 짠다. 오늘 처음 마친 서로 다른 카드는 모두 센다(더 풀기 포함).
  const goalDone = freshDone + reviewDone;
  const remaining = Math.max(0, set.total - goalDone);
  // ① 기본 복습 몫에서 오늘 마친 복습을 뺀 만큼, 기한이 된 카드부터.
  const reviewBase = Math.min(Math.max(0, set.review - reviewDone), due, remaining);
  // ② 남는 자리는 담아 둔 새 카드로(새 표현 몫이 0인 설정은 넣지 않는다).
  const freshLeft = set.fresh > 0 ? Math.min(fresh, remaining - reviewBase) : 0;
  // ③ 그래도 모자라면 남은 기한 도래 복습으로(복습 몫이 0인 설정은 넣지 않는다). 미래 복습은 앞당기지 않는다.
  const reviewExtra = set.review > 0 ? Math.min(due - reviewBase, remaining - reviewBase - freshLeft) : 0;
  const reviewLeft = reviewBase + reviewExtra;
  const left = freshLeft + reviewLeft;
  const fd = freshDone;
  const rd = reviewDone;
  const freshQuota = freshDone + freshLeft;
  return {
    target: set.total,
    freshLimit: freshQuota,
    reviewLimit: reviewDone + reviewLeft,
    freshDone,
    reviewDone,
    freshLeft,
    reviewLeft,
    left,
    size: Math.min(goalDone, set.total) + left,
    done: Math.min(goalDone, set.total),
    freshSize: fd + freshLeft,
    reviewSize: rd + reviewLeft,
    goalDone,
    goalLeft: Math.max(0, set.total - goalDone),
    met: goalDone >= set.total,
    bundleDone: left === 0 && goalDone > 0,
    backlog: due - reviewLeft,
    spareFresh: fresh - freshLeft,
    extra: Math.max(0, goalDone - set.total),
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
