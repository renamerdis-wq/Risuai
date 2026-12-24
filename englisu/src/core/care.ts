/**
 * 잉수 돌봄(v0.6): 접속하지 않은 시간만큼 잉수의 모습이 변하고, 무료 행동으로 회복한다.
 * - 포만감은 마지막 식사, 청결은 마지막 목욕, 활력은 마지막 교류에서 지난 시간으로 판정한다.
 * - 잃는 것은 없다: 도토리·연속 학습·도장·진도는 건드리지 않고, 상한을 넘으면 더 나빠지지 않는다.
 * - 시각은 UTC 밀리초로 저장한다. 날짜·시간대가 바뀌어도 상태가 초기화되지 않는다.
 * - 추가 AI 요청·외부 요청·알림은 없다. 문구는 이 파일의 목록에서 고른다.
 */
import { CONFIG } from './config';
import type { AppData } from './types';

export interface CareState {
  schemaVersion: 1;
  lastFedAt: number;
  lastBathAt: number;
  lastInteractionAt: number;
  /** 복귀 인사를 보여준 교류 시각(같은 공백에 인사를 되풀이하지 않는다) */
  greetedForInteractionAt?: number;
  /** 직접 재운 상태 */
  asleep?: boolean;
}

export interface CareStatus {
  /** 0 배부름 · 1 배고픔(12h) · 2 많이 배고픔(24h) */
  hunger: 0 | 1 | 2;
  /** 0 깨끗 · 1 볼에 얼룩(24h) · 2 짙은 얼룩과 먼지(48h) */
  dirt: 0 | 1 | 2;
  /** 0 활기 · 1 졸림(24h) · 2 엎드림(48h) · 3 웅크려 잠(72h) */
  tired: 0 | 1 | 2 | 3;
  asleep: boolean;
}

/** 몸동작 하나: 새 그림이 생기면 같은 이름의 스프라이트가 쓰이고, 없으면 기존 모션이 대신한다. */
export type CarePose = 'asleep' | 'curled' | 'flop' | 'hungry2' | 'hungry' | 'drowsy' | 'normal';

const H = 3600000;
const level = (elapsed: number, hours: readonly number[]) => hours.filter((h) => elapsed >= h * H).length;

/** 첫 활성화: 세 시각을 모두 지금으로 둔다(업데이트 전의 공백은 소급하지 않는다). 잘못된 미래 시각은 지금으로 고친다. */
export function ensureCare(data: AppData, now: number): CareState {
  const c = data.care;
  if (!c || c.schemaVersion !== 1) {
    data.care = { schemaVersion: 1, lastFedAt: now, lastBathAt: now, lastInteractionAt: now };
    return data.care;
  }
  for (const k of ['lastFedAt', 'lastBathAt', 'lastInteractionAt'] as const) if (!Number.isFinite(c[k]) || c[k] > now) c[k] = now;
  return c;
}

export function statusOf(c: CareState, now: number): CareStatus {
  const since = (t: number) => Math.max(0, now - t); // 음수 경과는 0
  const T = CONFIG.care;
  return {
    hunger: level(since(c.lastFedAt), T.hungry) as CareStatus['hunger'],
    dirt: level(since(c.lastBathAt), T.dirty) as CareStatus['dirt'],
    tired: level(since(c.lastInteractionAt), T.tired) as CareStatus['tired'],
    asleep: !!c.asleep,
  };
}

/** 겹칠 때의 몸동작: 직접 재운 잠 → 72시간 잠 → 48시간 엎드림 → 배고픔 → 졸림 → 평소 (돌봄 동작은 화면이 따로 먼저 보여준다) */
export function poseOf(s: CareStatus): CarePose {
  if (s.asleep) return 'asleep';
  if (s.tired >= 3) return 'curled';
  if (s.tired === 2) return 'flop';
  if (s.hunger === 2) return 'hungry2';
  if (s.hunger === 1) return 'hungry';
  if (s.tired === 1) return 'drowsy';
  return 'normal';
}

/** 필요한 항목만 적은 한 줄 요약. 몸동작에 가려진 상태도 모두 보여준다. */
export function needsOf(s: CareStatus): string[] {
  const out: string[] = [];
  if (s.hunger) out.push('배고파요');
  if (s.dirt) out.push('목욕할 때예요');
  if (s.tired) out.push('기운이 없어요');
  return out;
}

/** 한 줄 대사. 호칭은 설정한 별명을 쓰고, 없으면 생략한다. */
export function lineOf(s: CareStatus, nickname = ''): string {
  const name = nickname.trim();
  switch (poseOf(s)) {
    case 'asleep':
      return '쿨쿨…';
    case 'curled':
      return name ? `…${name} 냄새 난다.` : '…익숙한 냄새 난다.';
    case 'flop':
      return name ? `${name}… 왔어…?` : '왔어…?';
    case 'hungry2':
      return '도토리 한 알만 줄래?';
    case 'hungry':
      return '나 배고파잉…';
    case 'drowsy':
      return '조금만 쉬었다 할까…';
    default:
      return s.dirt === 2 ? '거품 목욕 할래!' : s.dirt === 1 ? '나 볼에 뭐 묻었어?' : '';
  }
}

/** 잉수를 다시 누를 때 차례로 말하는 요구(복귀 인사 뒤에는 눌렀을 때만 말한다) */
export function wantsOf(s: CareStatus): string[] {
  const out: string[] = [];
  if (s.hunger) out.push(s.hunger === 2 ? '도토리 한 알만 줄래?' : '나 배고파잉…');
  if (s.dirt) out.push(s.dirt === 2 ? '거품 목욕 할래!' : '나 볼에 뭐 묻었어?');
  if (s.tired) out.push('조금만 쉬었다 할까…');
  return out;
}

export type CareAction = 'feed' | 'bathe' | 'pat' | 'sleep' | 'wake' | 'study';

/**
 * 돌봄 행동을 확정한다. 교류(쓰다듬기·먹이·목욕·재우기·학습 카드 완료)는 활력을 바로 되돌리고,
 * 식사와 목욕은 자기 항목만 더 회복한다. 먹이·목욕·쓰다듬기는 직접 재운 잠도 깨운다.
 * 깨우기는 수동 잠만 풀고 다른 상태는 그대로 둔다. 도토리는 쓰지 않는다.
 */
export function act(data: AppData, action: CareAction, now: number): CareState {
  const c = ensureCare(data, now);
  if (action === 'wake') {
    delete c.asleep;
    return c;
  }
  c.lastInteractionAt = now;
  if (action === 'feed') c.lastFedAt = now;
  if (action === 'bathe') c.lastBathAt = now;
  if (action === 'sleep') c.asleep = true;
  else if (action !== 'study') delete c.asleep;
  return c;
}

/**
 * 48시간 넘게 비웠다가 처음 홈에 들어왔는지. 같은 공백 동안에는 한 번만 true 를 돌려주고 그 사실을 적는다.
 * 인사만으로는 활력이 돌아오지 않는다.
 */
export function greetOnce(c: CareState, now: number): boolean {
  if (statusOf(c, now).tired < 2 || c.greetedForInteractionAt === c.lastInteractionAt) return false;
  c.greetedForInteractionAt = c.lastInteractionAt;
  return true;
}

/** 다음으로 모습이 바뀌는 때까지 남은 시간(ms). 더 바뀔 것이 없으면 undefined */
export function nextChangeIn(c: CareState, now: number): number | undefined {
  const T = CONFIG.care;
  const times = [...T.hungry.map((h) => c.lastFedAt + h * H), ...T.dirty.map((h) => c.lastBathAt + h * H), ...T.tired.map((h) => c.lastInteractionAt + h * H)].filter((t) => t > now);
  return times.length ? Math.min(...times) - now : undefined;
}

/** 백업을 합칠 때: 항목마다 더 최근에 돌본 시각을 남긴다(저장된 시각으로 다시 계산된다). */
export function mergeCare(current: AppData, incoming: Partial<CareState> | undefined, now: number): void {
  if (!incoming || incoming.schemaVersion !== 1) return;
  const c = current.care;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(v, now) : 0);
  if (!c) {
    current.care = { schemaVersion: 1, lastFedAt: num(incoming.lastFedAt) || now, lastBathAt: num(incoming.lastBathAt) || now, lastInteractionAt: num(incoming.lastInteractionAt) || now, greetedForInteractionAt: incoming.greetedForInteractionAt, asleep: incoming.asleep || undefined };
    return;
  }
  c.lastFedAt = Math.max(c.lastFedAt, num(incoming.lastFedAt));
  c.lastBathAt = Math.max(c.lastBathAt, num(incoming.lastBathAt));
  c.lastInteractionAt = Math.max(c.lastInteractionAt, num(incoming.lastInteractionAt));
}
