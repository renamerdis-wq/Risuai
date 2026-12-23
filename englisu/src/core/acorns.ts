import { CONFIG } from './config';
import type { AppData, LocalDate } from './types';

/**
 * 도토리: 학습 보상. 누적 수량은 저장하고, 한 번만 주는 보상은 이름을 적어 중복 지급을 막는다.
 * 일일 학습 목표(새 표현 수)와는 따로 센다.
 */
export const DIAG_BONUS = 'diag-first';

/** 카드 한 장을 풀 때마다 한 알. 같은 날 같은 카드를 다시 풀어도(재시도) 더 주지 않는다 — 호출하는 쪽이 첫 채점일 때만 부른다. */
export function awardStudy(data: AppData, today: LocalDate, n: number = CONFIG.acorns.perCard): number {
  data.acorns.total += n;
  data.acorns.lastOn = today;
  return n;
}

/** 최초 20문항 진단 완료 보상. 재진단에는 주지 않는다. 준 개수를 돌려준다(이미 받았으면 0). */
export function awardDiagFirst(data: AppData, today: LocalDate): number {
  if (data.acorns.bonuses.includes(DIAG_BONUS)) return 0;
  data.acorns.bonuses.push(DIAG_BONUS);
  data.acorns.total += CONFIG.acorns.diagFirst;
  if (today) data.acorns.lastOn = today;
  return CONFIG.acorns.diagFirst;
}

/** 진단을 끝까지 마친 적이 있는지: 네 영역 모두 진단 근거가 남아 있거나 20문항 이력이 있다. */
export function hasFinishedDiagnostic(data: AppData): boolean {
  const total = Object.values(CONFIG.diagnostic).reduce((a, b) => a + b, 0);
  return data.diagHistory.length >= total;
}

/**
 * 도토리 기능이 생기기 전의 자료를 옮긴다(소급).
 * - 지금까지 푼 카드(카드·날짜 기준 한 번씩)만큼 도토리를 준다.
 * - 진단을 이미 마친 사용자에게 최초 진단 보상을 준다.
 * 이미 옮긴 자료에는 아무것도 하지 않는다. 소급으로 준 진단 보상 개수를 돌려준다.
 */
export function migrateAcorns(data: AppData, today: LocalDate): number {
  if (data.acorns.migrated) return 0;
  data.acorns.migrated = true;
  const studied = new Set(data.reviews.filter((r) => r.first !== 'skipped').map((r) => `${r.cardId}|${r.date}`)).size;
  data.acorns.total = Math.max(data.acorns.total, studied);
  return hasFinishedDiagnostic(data) ? awardDiagFirst(data, today) : 0;
}

/* ---------- 도토리 도장: 일일 목표를 달성한 날 ---------- */

/**
 * 도장 기능이 생기기 전의 자료를 옮긴다. 이전 화면은 학습한 날마다 표시를 했으므로,
 * 그 기록이 사라지지 않게 지금까지 학습한 날(오늘 제외)을 모두 도장으로 옮긴다.
 * 오늘은 목표를 실제로 달성했을 때 찍는다.
 */
export function migrateGoalDays(data: AppData, today: LocalDate): void {
  if (Array.isArray(data.acorns.goalDays)) return;
  data.acorns.goalDays = [...new Set(data.reviews.filter((r) => r.first !== 'skipped' && r.date < today).map((r) => r.date))].sort();
}

/**
 * 오늘의 목표를 달성했으면 도장을 찍는다. 새로 찍었을 때만 true (찍기 효과는 그때 한 번만 보여준다).
 * 도장은 보상을 주지 않으며, 다시 불러도 바뀌지 않는다.
 */
export function stampGoalDay(data: AppData, today: LocalDate, met: boolean): boolean {
  migrateGoalDays(data, today);
  const days = data.acorns.goalDays!;
  if (!met || days.includes(today)) return false;
  days.push(today);
  if (days.length > 800) days.splice(0, days.length - 800);
  return true;
}

export const hasStamp = (data: AppData, date: LocalDate): boolean => !!data.acorns.goalDays?.includes(date);
