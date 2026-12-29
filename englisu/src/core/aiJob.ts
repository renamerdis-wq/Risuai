/**
 * (L35) 한 번 보낸 AI 추천 요청을 끝까지 받기 위한 대기 작업.
 * - 화면의 타이머는 안내만 바꾼다. 실제 요청의 완료 처리와 중복 방지는 화면과 분리한다(이 작업이 살아 있는 동안 새 요청을 보내지 않는다).
 * - 늦게 온 답도 같은 처리 함수로 한 번만 검증 · 보관한다. 자동으로 다시 보내지 않는다.
 * - 사용자가 명시적으로 결과를 받지 않기로 했거나(discarded) 응답 없는 요청을 정리했으면(released) 늦은 답은 사용량에만 적는다.
 * - 메모리에만 둔다(플러그인이 살아 있는 동안). 새로 고침 · 종료 뒤에 미완료 요청을 되살리지 않는다.
 */
export type AiJobState = 'waiting' | 'done' | 'failed' | 'discarded' | 'released';
export type AiJobPhase = 'start' | 'slow' | 'ask' | 'background' | 'stale';

export const AI_SLOW_MS = 60_000;
export const AI_ASK_MS = 90_000;
export const AI_BACKGROUND_MS = 180_000;
export const AI_STALE_MS = 300_000;

/** 경과 시간에 따른 안내 단계: 60초 '조금 더' → 90초 '기다리는 중 · 다시 보내지 않아도 돼요' → 180초 목록으로 → 300초 뒤 '이 요청 정리' 가능 */
export function phaseAt(elapsedMs: number): AiJobPhase {
  if (elapsedMs >= AI_STALE_MS) return 'stale';
  if (elapsedMs >= AI_BACKGROUND_MS) return 'background';
  if (elapsedMs >= AI_ASK_MS) return 'ask';
  if (elapsedMs >= AI_SLOW_MS) return 'slow';
  return 'start';
}

export interface AiJob<R = unknown, F = unknown> {
  /** 사용량 기록과 같은 요청 ID(요청 하나에 기록 한 건) */
  id: string;
  /** 같은 요청인지 가리는 키(작업 종류 · 문장 · 수준 · 모델 · 가림 · 번역 포함 여부 · 형식) */
  key: string;
  /** 보낸 문장 수(안내에 쓴다) */
  n: number;
  /** 요청을 만든 화면 상태(같은 방 · 같은 찾기에서만 결과를 보여 준다) */
  owner: unknown;
  startedAt: number;
  state: AiJobState;
  /** 90초 안내를 보여 준 시각(완료 시각과 따로 적는다) */
  noticedAt?: number;
  settledAt?: number;
  result?: R;
  failure?: F;
  /** 결과를 화면에 넘겼는가(한 번만 넘긴다) */
  delivered?: boolean;
  /** 응답 없는 요청을 정리할 때 잠금을 푼다 */
  release?: () => void;
  /** 대기 창이 열려 있으면 그 창을 닫는 함수 */
  closeView?: () => void;
  /** 결과(또는 실패)를 요청한 화면에 넘긴다. 한 번만 동작한다 */
  deliver?: () => void;
}

/**
 * 답(또는 오류)이 도착했을 때 한 번만 처리한다. 이미 처리했거나, 받지 않기로 했거나, 정리한 작업이면 처리하지 않고 false 를 돌려준다
 * (그때는 사용량만 갱신하면 된다).
 */
export function settleOnce<R, F>(job: AiJob<R, F>, now: number, outcome: { result: R } | { failure: F }): boolean {
  if (job.state !== 'waiting') return false;
  job.settledAt = now;
  if ('result' in outcome) {
    job.result = outcome.result;
    job.state = 'done';
  } else {
    job.failure = outcome.failure;
    job.state = 'failed';
  }
  return true;
}

/** 사용자가 결과를 받지 않기로 했다(전송 취소가 아니다: 요금은 나갈 수 있다). 이미 끝난 작업이면 바꾸지 않는다 */
export function discard(job: AiJob): boolean {
  if (job.state !== 'waiting') return false;
  job.state = 'discarded';
  return true;
}

/** 300초 넘게 답이 없는 요청을 정리해 새 요청을 보낼 수 있게 한다. 그 전에는 정리할 수 없다 */
export function releaseStale(job: AiJob, now: number): boolean {
  if (job.state !== 'waiting' && job.state !== 'discarded') return false;
  if (now - job.startedAt < AI_STALE_MS) return false;
  job.state = 'released';
  job.release?.();
  return true;
}

/** 아직 원 요청이 끝나지 않아 새 요청을 막아야 하는가 */
export const blocksNew = (job: AiJob | undefined): boolean => !!job && (job.state === 'waiting' || (job.state === 'discarded' && job.settledAt === undefined));
