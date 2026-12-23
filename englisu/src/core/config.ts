import type { Cefr, Domain } from './types';

/**
 * 학습 규칙의 계수와 경계값. 기획서 v0.3의 제안값이며 바꿀 때는 version 을 올린다.
 */
export const CONFIG = {
  version: 'rules-2026.12-1',
  formatVersion: 1,
  bankVersion: 'bank-2026.12-1',
  promptVersion: 'prompt-2026.12-3',
  statsRuleVersion: 'stats-1',
  /** 복습 간격(일) */
  intervals: [1, 3, 7, 14, 30],
  recent: { answers: 5, perAnswer: 2, total: 10 },
  recommend: { max: 3 },
  analyze: { perSentence: 2 },
  daily: { defaultNew: 3 },
  defaultLevel: 'A2' as Cefr,
  diagnostic: { vocab: 8, grammar: 5, expression: 4, reading: 3 } as Record<Domain, number>,
  checkup: { perRound: 5, batch: 10, up: 0.85, down: 0.5 },
  /** 최근 새 문제 20장 기준 난도 배분: 현재 단계 대비 차이 → 목표 장수 */
  distribution: { window: 20, target: { '-1': 4, '0': 10, '1': 5, '2': 1 } as Record<string, number> },
  mastery: { dates: 2, spanDays: 7 },
  /** 이 단어 수를 넘으면 문제에서 짧은 절만 먼저 보여준다 */
  longSentenceWords: 18,
  /** 도토리 보상 */
  acorns: { perCard: 1, diagFirst: 5 },
  /** 아직 열지 않은 학습 유형. 구현되면 true 로 바꾼다. */
  features: { grammar: false, listening: false },
  /** 상점 아이템을 manifest 의 enabled 와 다르게 켜거나 끌 때 쓴다(예: { 'effect.crown': true }) */
  shopFlags: {} as Record<string, boolean>,
} as const;
