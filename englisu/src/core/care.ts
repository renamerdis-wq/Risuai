/**
 * 잉수 돌봄(v0.6): 접속하지 않은 시간만큼 잉수의 모습이 변하고, 무료 행동으로 회복한다.
 * - 포만감은 마지막 식사, 청결은 마지막 목욕, 활력은 마지막 교류에서 지난 시간으로 판정한다.
 * - 잃는 것은 없다: 도토리·연속 학습·도장·진도는 건드리지 않고, 상한을 넘으면 더 나빠지지 않는다.
 * - 시각은 UTC 밀리초로 저장한다. 날짜·시간대가 바뀌어도 상태가 초기화되지 않는다.
 * - 추가 AI 요청·외부 요청·알림은 없다. 문구는 이 파일의 목록에서 고른다.
 */
import { mergeGifts } from './gifts';
import { CONFIG } from './config';
import type { AppData } from './types';

export interface CareState {
  schemaVersion: 1;
  lastFedAt: number;
  lastBathAt: number;
  lastInteractionAt: number;
  /** 복귀 인사를 보여준 교류 시각(같은 공백에 인사를 되풀이하지 않는다) */
  greetedForInteractionAt?: number;
  /** 직접 재운 상태(v0.6.1). 기본은 false */
  manualSleep?: boolean;
  /** 고슴도치 친구가 건넨 도토리가 방석에 놓여 있는지. 누르면 무료 식사 한 번으로 처리하고 지운다 */
  pendingGift?: boolean;
  /** 돌봄 상태를 마지막으로 바꾼 시각(백업을 합칠 때 수동 잠과 선물을 어느 쪽에서 가져올지 정한다) */
  changedAt?: number;
  /** 이 기기에서 실제로 돌본(먹이 · 목욕 · 쓰다듬기 · 놀이 · 재우기 · 카드 완료) 마지막 시각. 한 번도 없으면 새 기기로 본다(백업을 옮길 때) */
  actedAt?: number;
  /** 돌봄 2.0: 네 가지 점수. 없으면(1.x 기록) 처음 읽을 때 옛 단계에서 옮긴다 */
  m?: Meters;
  /** 사용자가 마지막으로 서재에 있던 시각. 오래 비우면 잉수가 혼자 잠든다 */
  seenAt?: number;
  /** 친밀도(누적, 내려가지 않는다)와 그날의 횟수 */
  bond?: Bond;
  /** 작은 저장고: 간식 수량과 볼주머니(core/pantry.ts) */
  pantry?: import('./pantry').Pantry;
  /** 잉수를 한 번이라도 직접 쓰다듬었는지(첫 교감). 그 뒤에만 부위별 교감을 켠다 */
  met?: boolean;
  /** 선물과 추억(core/gifts.ts) */
  gifts?: import('./gifts').Gifts;
}

/**
 * 네 가지 점수(0~100, 계산 중에는 소수). `at` 시각의 값만 저장하고, 지금 값은 읽을 때 계산한다.
 * 그래서 앱을 자주 열어도 더 빨리 닳지 않는다. 값을 다시 적는 것은 행동을 했을 때와 잠들고 깰 때뿐이다.
 */
export interface Meters {
  at: number;
  full: number;
  clean: number;
  fun: number;
  energy: number;
  /** 자는 중이면 잠든 시각과 그때의 활력 */
  sleepAt?: number;
  sleepEnergy?: number;
  /** 혼자 잠든 것인지(오래 비웠을 때). 세 시간 자고 스스로 일어난다. 직접 재운 잠은 깨울 때까지 잔다 */
  alone?: boolean;
}
export type MeterId = 'full' | 'clean' | 'fun' | 'energy';
export interface Bond {
  pts: number;
  /** 횟수를 센 학습일 */
  day?: string;
  n?: Record<string, number>;
}

export interface CareStatus {
  /** 0 배부름 · 1 배고픔(12h) · 2 많이 배고픔(24h) */
  hunger: 0 | 1 | 2;
  /** 0 깨끗 · 1 볼에 얼룩(24h) · 2 짙은 얼룩과 먼지(48h) */
  dirt: 0 | 1 | 2;
  /** 0 활기 · 1 졸림(24h) · 2 엎드림(48h) · 3 웅크려 잠(72h) */
  tired: 0 | 1 | 2 | 3;
  asleep: boolean;
  /** 혼자 잠든 것인지(직접 재운 잠과 구분) */
  alone?: boolean;
}

/** 몸동작 하나: 새 그림이 생기면 같은 이름의 스프라이트가 쓰이고, 없으면 기존 모션이 대신한다. */
export type CarePose = 'asleep' | 'curled' | 'tired' | 'dirty' | 'hungry2' | 'hungry' | 'drowsy' | 'grin' | 'normal';

const H = 3600000;

/* ───────── 돌봄 2.0: 점수 계산 ───────── */

/** 깨어 있을 때 다른 행동 없이 지난 시간 → 점수. 사이는 직선으로 잇는다 */
export const DECAY: Record<MeterId, [number, number][]> = {
  full: [[0, 100], [2, 60], [4, 40], [8, 20], [12, 0]],
  clean: [[0, 100], [8, 60], [16, 40], [24, 20], [36, 0]],
  fun: [[0, 100], [3, 60], [6, 40], [12, 20], [24, 0]],
  energy: [[0, 100], [6, 60], [10, 40], [14, 20], [18, 0]],
};
/** 잔 시간 → 회복한 활력 */
export const SLEEP_GAIN: [number, number][] = [[0, 0], [0.5, 20], [1, 35], [2, 55], [4, 80], [6, 100]];
/** 이만큼 서재를 비우면 잉수가 혼자 잠든다 · 혼자 자는 시간 */
export const ALONE_AFTER_H = 6;
export const ALONE_SLEEP_H = 3;
/** 자는 동안 포만감이 줄어드는 속도(깨어 있을 때의 ¼) */
const SLEEP_HUNGER = 0.25;
export const METERS: MeterId[] = ['full', 'clean', 'fun', 'energy'];

const clamp100 = (v: number) => Math.max(0, Math.min(100, v));
function lerp(table: [number, number][], x: number): number {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x0, y0] = table[i - 1];
    const [x1, y1] = table[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return table[table.length - 1][1];
}
/** 점수에 해당하는 경과 시간(감소 표의 역함수) */
function hoursAt(table: [number, number][], score: number): number {
  const v = clamp100(score);
  for (let i = 1; i < table.length; i++) {
    const [x0, y0] = table[i - 1];
    const [x1, y1] = table[i];
    if (v >= y1) return x0 + ((x1 - x0) * (y0 - v)) / (y0 - y1);
  }
  return table[table.length - 1][0];
}
/** 지금 점수에서 깨어 있는 채로 hours 시간이 지난 뒤의 점수 */
export function decay(id: MeterId, score: number, hours: number): number {
  return hours <= 0 ? clamp100(score) : lerp(DECAY[id], hoursAt(DECAY[id], score) + hours);
}
/** 잠든 순간의 활력에서 hours 시간 잔 뒤의 활력 */
export function sleepEnergy(start: number, hours: number): number {
  return clamp100(start + lerp(SLEEP_GAIN, Math.max(0, hours)));
}

const awake = (m: Meters, to: number): Meters => {
  const h = Math.max(0, to - m.at) / H;
  return { at: Math.max(m.at, to), full: decay('full', m.full, h), clean: decay('clean', m.clean, h), fun: decay('fun', m.fun, h), energy: decay('energy', m.energy, h) };
};
const asleepTo = (m: Meters, to: number): Meters => {
  const h = Math.max(0, to - (m.sleepAt ?? m.at)) / H;
  const since = Math.max(0, to - m.at) / H;
  // 자는 동안: 포만감은 ¼ 속도, 청결함과 즐거움은 그대로, 활력은 잔 시간만큼 회복
  return { at: Math.max(m.at, to), full: decay('full', m.full, since * SLEEP_HUNGER), clean: m.clean, fun: m.fun, energy: sleepEnergy(m.sleepEnergy ?? m.energy, h), sleepAt: m.sleepAt ?? m.at, sleepEnergy: m.sleepEnergy ?? m.energy, alone: m.alone };
};

/**
 * 지금의 점수를 계산한다(저장값은 바꾸지 않는다).
 * 혼자 잠든 잉수는 세 시간 뒤 스스로 일어나고, 그 뒤로는 다시 깨어 있는 시간이 흐른다. 직접 재운 잠은 깨울 때까지 잔다.
 * 시계가 뒤로 가면 경과 0 으로 본다.
 */
export function metersNow(m: Meters, now: number): Meters {
  if (m.sleepAt === undefined) return awake(m, now);
  if (!m.alone) return asleepTo(m, now);
  const wake = m.sleepAt + ALONE_SLEEP_H * H;
  if (now < wake) return asleepTo(m, now);
  const up = asleepTo(m, wake);
  return awake({ at: wake, full: up.full, clean: up.clean, fun: up.fun, energy: up.energy }, now);
}

/**
 * 돌봄으로 오르는 활력(우체통 003에서 확정): 기본 도토리 +10 · 특별 간식 +15 · 쓰다듬기와 목욕 +5.
 * 이 행동들로는 CARE_ENERGY_CAP(60)까지만 오른다(58 → 60, 80 은 80 그대로). 하루 횟수 제한은 없고, 그 위는 잠으로만 회복한다.
 */
export const CARE_ENERGY = { feed: 10, snack: 15, pat: 5, bathe: 5 } as const;
export const CARE_ENERGY_CAP = 60;
export function perk(energy: number, gain: number): number {
  return energy >= CARE_ENERGY_CAP ? clamp100(energy) : Math.min(CARE_ENERGY_CAP, clamp100(energy + gain));
}

/** 화면에 보이는 정수 점수. 상태 판정도 이 정수로 한다 */
export const shown = (v: number) => Math.round(clamp100(v));
/** 61~100 편안 · 41~60 약간 부족 · 21~40 돌봄 추천 · 0~20 많이 부족 → 0 · 1 · 2 · 3 */
export function band(v: number): 0 | 1 | 2 | 3 {
  const n = shown(v);
  return n > 60 ? 0 : n > 40 ? 1 : n > 20 ? 2 : 3;
}
export const METER_NAME: Record<MeterId, string> = { full: '포만감', clean: '청결함', fun: '즐거움', energy: '활력' };
const BAND_WORD: Record<MeterId, [string, string, string, string]> = {
  full: ['배불러요', '출출해요', '배고파요', '많이 배고파요'],
  clean: ['깨끗해요', '말끔해요', '꼬질해요', '많이 꼬질해요'],
  fun: ['신나요', '기분 좋아요', '심심해요', '많이 심심해요'],
  energy: ['쌩쌩해요', '괜찮아요', '졸려요', '많이 졸려요'],
};
/** 서재(오늘 화면) 아래에 띄우는 한마디: 돌봄이 필요할 때만 */
export const HINT_LINE: Record<MeterId, string> = { full: '배에서 꼬르륵 소리가 나요', clean: '뽀득뽀득 씻고 싶어요', fun: '같이 놀아 줄래요?', energy: '눈이 스르르 감겨요' };
export const meterWord = (id: MeterId, v: number) => BAND_WORD[id][band(v)];
/** 다섯 칸(칸마다 20점). 마지막 칸은 일부만 찰 수 있다. 각 칸이 찬 비율(0~1) */
export function cells(v: number): number[] {
  const n = shown(v);
  return [0, 1, 2, 3, 4].map((i) => Math.max(0, Math.min(1, (n - i * 20) / 20)));
}
/** 가장 먼저 말할 항목: 가장 낮은 것. 같으면 포만감 → 활력 → 청결함 → 즐거움 */
export function neediest(m: Meters): MeterId | undefined {
  const order: MeterId[] = ['full', 'energy', 'clean', 'fun'];
  const low = order.filter((id) => band(m[id]) >= 2).sort((a, b) => shown(m[a]) - shown(m[b]) || order.indexOf(a) - order.indexOf(b));
  return low[0];
}

/* ───────── 친밀도 ───────── */

export const BOND_LEVELS: { at: number; name: string }[] = [
  { at: 0, name: '첫 만남' },
  { at: 50, name: '친해지는 중' },
  { at: 150, name: '공부 단짝' },
  { at: 350, name: '소중한 친구' },
  { at: 700, name: '세상에서 제일 친한 사이' },
  { at: 1200, name: '평생 가족' },
];
/** 행동마다 얻는 점수와 하루 횟수 */
export const BOND_GAIN: Record<string, { pts: number; perDay: number }> = {
  visit: { pts: 2, perDay: 1 },
  feed: { pts: 2, perDay: 2 },
  bathe: { pts: 3, perDay: 1 },
  pat: { pts: 1, perDay: 2 },
  goal: { pts: 5, perDay: 1 },
  wake: { pts: 3, perDay: 1 },
  play: { pts: 3, perDay: 1 },
};
export function bondLevel(pts: number, nickname?: string): { level: number; name: string; hearts: number; toNext?: number } {
  let i = 0;
  while (i + 1 < BOND_LEVELS.length && pts >= BOND_LEVELS[i + 1].at) i++;
  const next = BOND_LEVELS[i + 1];
  if (!next) return { level: i + 1, name: BOND_LEVELS[i].name, hearts: 5 };
  const ratio = (pts - BOND_LEVELS[i].at) / (next.at - BOND_LEVELS[i].at);
  return { level: i + 1, name: i === 4 && nickname?.trim() ? nickname.trim() + ' 바라기' : BOND_LEVELS[i].name, hearts: Math.floor(ratio * 5 + 1e-9), toNext: next.at - pts };
}
/** 친밀도를 올린다(하루 횟수 안에서만). 올린 점수를 돌려준다. 내려가는 일은 없다 */
export function gainBond(c: CareState, kind: string, day: string): number {
  const g = BOND_GAIN[kind];
  if (!g) return 0;
  const b = (c.bond ||= { pts: 0 });
  if (b.day !== day) {
    b.day = day;
    b.n = {};
  }
  const n = (b.n ||= {});
  if ((n[kind] || 0) >= g.perDay) return 0;
  n[kind] = (n[kind] || 0) + 1;
  b.pts += g.pts;
  return g.pts;
}
const level = (elapsed: number, hours: readonly number[]) => hours.filter((h) => elapsed >= h * H).length;

const fresh = (now: number): Meters => ({ at: now, full: 100, clean: 100, fun: 100, energy: 100 });
const okNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 저장된 점수를 걸러 읽는다(손상된 값이면 undefined) */
export function cleanMeters(m: unknown, now: number): Meters | undefined {
  const x = m as Meters | undefined;
  if (!x || typeof x !== 'object' || !okNum(x.at) || !METERS.every((id) => okNum(x[id]))) return undefined;
  const out: Meters = { at: Math.min(x.at, now), full: clamp100(x.full), clean: clamp100(x.clean), fun: clamp100(x.fun), energy: clamp100(x.energy) };
  if (okNum(x.sleepAt)) {
    out.sleepAt = Math.min(x.sleepAt, now);
    out.sleepEnergy = okNum(x.sleepEnergy) ? clamp100(x.sleepEnergy) : out.energy;
    if (x.alone === true) out.alone = true;
  }
  return out;
}

/**
 * 1.x 기록을 네 점수로 옮긴다. 옮기는 순간의 옛 단계를 점수로 바꾸고 기준 시각을 지금으로 잡는다
 * (이전 공백에 새 규칙을 소급하지 않는다). 즐거움은 100 에서 시작한다. 직접 재운 잠은 그대로 두되 수면 계산은 지금부터다.
 */
function migrateMeters(c: CareState, now: number): Meters {
  const since = (t: number) => Math.max(0, now - t);
  const T = CONFIG.care;
  const hunger = level(since(c.lastFedAt), T.hungry);
  const dirt = level(since(c.lastBathAt), T.dirty);
  const tired = level(since(c.lastInteractionAt), T.tired);
  const m: Meters = { at: now, full: [100, 40, 20][hunger], clean: [100, 40, 20][dirt], fun: 100, energy: [100, 40, 20, 0][tired] };
  if (c.manualSleep) {
    m.sleepAt = now;
    m.sleepEnergy = m.energy;
  }
  return m;
}

/**
 * 돌봄 상태를 준비한다. 서재에 들어올 때와 돌봄 행동 직전에 부른다(사용자가 지금 여기 있다는 뜻이다).
 * - 첫 활성화: 모두 100점, 시각은 지금(업데이트 전의 공백은 소급하지 않는다). 잘못된 미래 시각은 지금으로 고친다.
 * - 1.x 기록은 한 번만 네 점수로 옮긴다.
 * - 여섯 시간 넘게 비웠으면 잉수는 그때 혼자 잠들었다. 여섯 시간을 다 자고 스스로 일어났으면 그것도 반영한다.
 */
export function ensureCare(data: AppData, now: number): CareState {
  let c = data.care;
  if (!c || c.schemaVersion !== 1) {
    c = data.care = { schemaVersion: 1, lastFedAt: now, lastBathAt: now, lastInteractionAt: now, m: fresh(now), seenAt: now };
    return c;
  }
  for (const k of ['lastFedAt', 'lastBathAt', 'lastInteractionAt'] as const) if (!Number.isFinite(c[k]) || c[k] > now) c[k] = now;
  // 1.2.0 의 이름(asleep)으로 저장된 값을 옮긴다.
  const old = c as CareState & { asleep?: boolean };
  if (old.asleep !== undefined) {
    if (old.asleep) c.manualSleep = true;
    delete old.asleep;
  }
  const had = cleanMeters(c.m, now);
  let m = had || migrateMeters(c, now);
  if (!had) c.seenAt = now; // 방금 옮겼다: 비운 시간을 새 규칙으로 세지 않는다
  // 잠 표시와 점수의 수면 기록이 어긋나 있으면(옛 백업을 합친 경우 등) 맞춘다.
  if (c.manualSleep && m.sleepAt === undefined) m = { ...m, sleepAt: m.at, sleepEnergy: m.energy };
  else if (!c.manualSleep && m.sleepAt !== undefined && !m.alone) {
    const up = asleepTo(m, now);
    m = { at: now, full: up.full, clean: up.clean, fun: up.fun, energy: up.energy };
  }
  const seen = okNum(c.seenAt) ? Math.min(c.seenAt, now) : now;
  if (m.sleepAt === undefined && now - seen >= ALONE_AFTER_H * H) {
    // 혼자 잠들었다: 떠난 지 여섯 시간 되던 때부터 잔다(그때까지는 깨어 있었다).
    const at = Math.max(m.at, seen + ALONE_AFTER_H * H);
    const up = awake(m, at);
    m = { ...up, sleepAt: at, sleepEnergy: up.energy, alone: true };
  }
  if (m.alone && m.sleepAt !== undefined && now >= m.sleepAt + ALONE_SLEEP_H * H) {
    // 다 자고 스스로 일어났다.
    const wake = m.sleepAt + ALONE_SLEEP_H * H;
    const up = asleepTo(m, wake);
    m = { at: wake, full: up.full, clean: up.clean, fun: up.fun, energy: up.energy };
  }
  c.m = m;
  c.seenAt = now;
  return c;
}

/** 지금의 네 점수(1.x 기록이면 옮긴 값으로 계산만 한다) */
export function metersOf(c: CareState, now: number): Meters {
  return metersNow(cleanMeters(c.m, now) || migrateMeters(c, now), now);
}

/**
 * 몸동작을 고르는 데 쓰는 단계. 네 점수에서 만든다(화면의 정수 점수와 같은 기준).
 * 배고픔·얼룩: 21~40 이면 1, 0~20 이면 2. 졸림: 21~40 이면 1, 1~20 이면 2, 0 이면 3(지쳐 웅크려 잠).
 */
export function statusOf(c: CareState, now: number): CareStatus {
  const m = metersOf(c, now);
  const lv = (v: number): 0 | 1 | 2 => (band(v) >= 3 ? 2 : band(v) >= 2 ? 1 : 0);
  return { hunger: lv(m.full), dirt: lv(m.clean), tired: shown(m.energy) === 0 ? 3 : lv(m.energy), asleep: m.sleepAt !== undefined, alone: m.sleepAt !== undefined && !!m.alone };
}

/**
 * 겹칠 때의 몸동작 하나(v0.6.1 연결표). 돌봄 동작은 화면이 따로 먼저 보여준다.
 * 직접 재운 잠 → 72시간(웅크림) → 48시간(엎드림) → 꼬질하고 배고픔 → 배고픔 → 졸림 → 꼬질하지만 괜찮음 → 평소.
 * 얼룩이 그려진 그림(tired · dirty · grin)은 실제로 더러울 때만 고른다.
 */
export function poseOf(s: CareStatus): CarePose {
  if (s.asleep) return 'asleep';
  if (s.tired >= 3) return 'curled';
  if (s.tired === 2) return 'tired';
  if (s.hunger && s.dirt) return 'dirty';
  if (s.hunger === 2) return 'hungry2';
  if (s.hunger === 1) return 'hungry';
  if (s.tired === 1) return 'drowsy';
  if (s.dirt) return 'grin';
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

/**
 * 한 줄 대사. 호칭은 사용자가 설정에 직접 적었을 때만 붙인다(선택).
 * 사용자나 RP 캐릭터의 이름을 자동으로 가져오지 않는다.
 */
export function lineOf(s: CareStatus, nickname?: string): string {
  const name = (nickname || '').trim();
  switch (poseOf(s)) {
    case 'asleep':
      return '쿨쿨…';
    case 'curled':
      return '…익숙한 냄새 난다.';
    case 'tired':
      return name ? `${name}, 왔어…?` : '왔어…?';
    case 'dirty':
    case 'hungry2':
      return s.hunger === 2 ? '도토리 한 알만 줄래?' : '나 배고파잉…';
    case 'hungry':
      return '나 배고파잉…';
    case 'drowsy':
      return '조금만 쉬었다 할까…';
    case 'grin':
      return s.dirt === 2 ? '거품 목욕 할래!' : '나 볼에 뭐 묻었어?';
    default:
      return '';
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

export type CareAction = 'feed' | 'bathe' | 'pat' | 'play' | 'sleep' | 'wake' | 'study';

/**
 * 돌봄 행동을 확정한다. 교류(쓰다듬기·먹이·목욕·재우기·학습 카드 완료)는 활력을 바로 되돌리고,
 * 식사와 목욕은 자기 항목만 더 회복한다. 먹이·목욕·쓰다듬기는 직접 재운 잠도 깨운다.
 * 깨우기는 수동 잠만 풀고 다른 상태는 그대로 둔다. 도토리는 쓰지 않는다.
 */
export function act(data: AppData, action: CareAction, now: number, day?: string, food?: { full: number; fun: number }): CareState {
  const c = ensureCare(data, now);
  c.changedAt = now;
  c.actedAt = now;
  const cur = metersNow(c.m!, now);
  const sleeping = cur.sleepAt !== undefined;
  const up = (m: Meters): Meters => ({ at: now, full: m.full, clean: m.clean, fun: m.fun, energy: m.energy });
  const bond = (kind: string) => (day ? gainBond(c, kind, day) : 0);
  if (action === 'wake') {
    // 깨우기: 잔 만큼 회복한 활력이 남는다. 배고픔·청결은 깨운다고 바뀌지 않는다.
    if (sleeping && now - cur.sleepAt! >= 2 * H) bond('wake');
    c.m = up(cur);
    delete c.manualSleep;
    return c;
  }
  if (action === 'study') {
    // 함께 공부하기: 즐거움만 조금 오른다. 자는 잉수를 깨우지 않는다.
    c.lastInteractionAt = now;
    c.m = { ...cur, at: now, fun: clamp100(cur.fun + 10) };
    return c;
  }
  c.lastInteractionAt = now;
  const m = up(cur);
  if (action === 'feed') {
    // 먹이마다 회복량이 다르다(기본 도토리 +70, 즐거움 +5).
    m.full = clamp100(m.full + (food ? food.full : 70));
    m.fun = clamp100(m.fun + (food ? food.fun : 5));
    m.energy = perk(m.energy, CARE_ENERGY.feed);
    c.lastFedAt = now;
    delete c.pendingGift; // 어느 경로로 먹이든 선물은 한 번만 처리하고 지운다
    bond('feed');
  }
  if (action === 'bathe') {
    m.clean = 100;
    m.fun = clamp100(m.fun + 10);
    m.energy = perk(m.energy, CARE_ENERGY.bathe);
    c.lastBathAt = now;
    bond('bathe');
  }
  if (action === 'pat') {
    c.met = true; // 첫 교감(되돌리지 않는다)
    m.fun = clamp100(m.fun + 25);
    m.energy = perk(m.energy, CARE_ENERGY.pat);
    bond('pat');
  }
  if (action === 'play') {
    // 놀아주기: 즐거움이 크게 오르고 배와 기운이 조금 준다.
    m.fun = clamp100(m.fun + 60);
    m.full = clamp100(m.full - 5);
    m.energy = clamp100(m.energy - 10);
    bond('play');
  }
  if (action === 'sleep') {
    // 재우기: 잠든 순간에는 그대로이고, 잔 시간만큼 회복한다.
    m.sleepAt = now;
    m.sleepEnergy = m.energy;
    c.manualSleep = true;
  } else delete c.manualSleep; // 먹이·목욕·쓰다듬기는 자는 잉수도 깨운다
  c.m = m;
  return c;
}

/**
 * 고슴도치 친구의 도토리: 고슴도치가 장착돼 있고 마지막 식사와 교류가 모두 48시간 넘게 지났을 때만 나온다.
 * 직접 재운 동안에는 보류한다. 선물은 무료 식사의 연출일 뿐 지급·지출·업적·학습 실적과 무관하다.
 */
export function giftEligible(c: CareState, now: number, friendId: string | undefined): boolean {
  // 오래 비웠다는 것은 시각으로 판단한다(점수는 혼자 자고 일어나면 회복되므로 쓰지 않는다).
  return friendId === GIFT_FRIEND && !statusOf(c, now).asleep && now - c.lastInteractionAt >= 48 * H && now - c.lastFedAt >= 48 * H;
}
export const GIFT_FRIEND = 'friend.hedge';
export const GIFT_LINE = '내 거 하나 줄게. 잉수한테 건네줄래?';

/**
 * 48시간 넘게 비웠다가 처음 홈에 들어왔는지. 같은 공백 동안에는 한 번만 true 를 돌려주고 그 사실을 적는다.
 * 인사만으로는 활력이 돌아오지 않는다.
 */
export function greetOnce(c: CareState, now: number): boolean {
  if (now - c.lastInteractionAt < 48 * H || c.greetedForInteractionAt === c.lastInteractionAt) return false;
  c.greetedForInteractionAt = c.lastInteractionAt;
  return true;
}

/** 다음으로 모습이 바뀌는 때까지 남은 시간(ms). 더 바뀔 것이 없으면 undefined */
export function nextChangeIn(_c: CareState, _now: number): number | undefined {
  // 점수는 계속 흐르므로 서재가 열려 있는 동안 5분마다 다시 그린다.
  return 5 * 60000;
}

/** 이 돌봄 기록에 실제로 돌본 흔적이 있는지(처음 열 때 생긴 기본값 · 방문 점수만 있는 것은 아니다) */
export function hasCareHistory(c: Partial<CareState> | undefined): boolean {
  if (!c) return false;
  return !!c.met || (typeof c.actedAt === 'number' && c.actedAt > 0) || !!c.manualSleep || (c.bond?.pts || 0) >= 10;
}

/** 백업을 합칠 때: 항목마다 더 최근에 돌본 시각을 남긴다(저장된 시각으로 다시 계산된다). */
export function mergeCare(current: AppData, incoming: (Partial<CareState> & { asleep?: boolean }) | undefined, now: number): void {
  if (!incoming || incoming.schemaVersion !== 1) return;
  const c = current.care;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(v, now) : 0);
  const flags = (from: Partial<CareState> & { asleep?: boolean }, to: CareState) => {
    // 수동 잠과 선물은 한 묶음으로 옮긴다.
    if (from.manualSleep || from.asleep) to.manualSleep = true;
    else delete to.manualSleep;
    if (from.pendingGift) to.pendingGift = true;
    else delete to.pendingGift;
  };
  if (!c) {
    const made: CareState = { schemaVersion: 1, lastFedAt: num(incoming.lastFedAt) || now, lastBathAt: num(incoming.lastBathAt) || now, lastInteractionAt: num(incoming.lastInteractionAt) || now, greetedForInteractionAt: incoming.greetedForInteractionAt, changedAt: num(incoming.changedAt) || undefined };
    flags(incoming, made);
    // 네 점수는 한 묶음으로 옮긴다(없으면 다음에 읽을 때 옛 단계에서 옮긴다).
    made.m = cleanMeters(incoming.m, now);
    if (incoming.bond && okNum(incoming.bond.pts)) made.bond = { pts: Math.max(0, incoming.bond.pts), ...(incoming.bond.day ? { day: incoming.bond.day, n: { ...(incoming.bond.n || {}) } } : {}) };
    if (incoming.met) made.met = true;
    if (num(incoming.actedAt)) made.actedAt = num(incoming.actedAt);
    if (incoming.pantry) made.pantry = incoming.pantry;
    if (incoming.gifts) made.gifts = incoming.gifts;
    current.care = made;
    return;
  }
  // (1.81.2) 이 기기에서 실제로 돌본 적이 없으면 새 기기로 옮기는 것이다: 백업의 돌봄 상태와 저장고를 한 묶음으로 가져온다.
  // 처음 열 때 생긴 기본값이나 자동으로 준비된 선물 때문에 changedAt 이 백업보다 늦어도, 그것으로 백업을 가리지 않는다.
  // 점수는 저장된 시각(at)부터 다시 계산되므로 그동안 지난 시간이 그대로 적용된다.
  const lived = hasCareHistory(c);
  const theirs = hasCareHistory(incoming as CareState) || !!incoming.pantry || !!incoming.m;
  const takeBundle = !lived ? theirs : num(incoming.changedAt) > (c.changedAt || 0);
  if (!lived && theirs) {
    for (const k of ['lastFedAt', 'lastBathAt', 'lastInteractionAt'] as const) if (num(incoming[k])) c[k] = num(incoming[k]);
    if (incoming.met) c.met = true;
    if (num(incoming.actedAt)) c.actedAt = num(incoming.actedAt);
    if (incoming.greetedForInteractionAt !== undefined) c.greetedForInteractionAt = incoming.greetedForInteractionAt;
  } else {
    // 시간은 정상 범위 안의 최신값
    c.lastFedAt = Math.max(c.lastFedAt, num(incoming.lastFedAt));
    c.lastBathAt = Math.max(c.lastBathAt, num(incoming.lastBathAt));
    c.lastInteractionAt = Math.max(c.lastInteractionAt, num(incoming.lastInteractionAt));
    if (incoming.met) c.met = true;
  }
  if (takeBundle) {
    flags(incoming, c);
    // 점수·수면은 한쪽의 묶음을 통째로 가져온다(항목별로 섞지 않는다).
    const m = cleanMeters(incoming.m, now);
    if (m) c.m = m;
    // 저장고도 같은 묶음으로 옮긴다(수량을 더하지 않아 같은 간식이 두 번 생기지 않는다).
    if (incoming.pantry) c.pantry = incoming.pantry;
    if (num(incoming.changedAt)) c.changedAt = num(incoming.changedAt);
  }
  // 추억은 어느 쪽이 늦게 바뀌었든 ID로 모은다(사라지지도, 두 번 생기지도 않는다).
  if (incoming.gifts) c.gifts = mergeGifts(c.gifts, incoming.gifts);
  // 친밀도는 내려가지 않는다: 큰 쪽을 남긴다(더하지 않는다).
  // 그날의 횟수 기록도 함께 합친다: 같은 날이면 항목별로 큰 쪽, 다른 날이면 더 늦은 날의 것.
  // (점수만 옮기면 오늘 이미 받은 방문 · 목표 점수를 다시 실행할 때 한 번 더 받게 된다.)
  if (incoming.bond && okNum(incoming.bond.pts)) {
    const mine = c.bond || { pts: 0 };
    const b = incoming.bond;
    const day = b.day && (!mine.day || b.day > mine.day) ? b.day : mine.day;
    const n: Record<string, number> = {};
    for (const src of [mine, b]) if (src.day === day) for (const [k, v] of Object.entries(src.n || {})) if (okNum(v)) n[k] = Math.max(n[k] || 0, v);
    c.bond = { pts: Math.max(mine.pts || 0, Math.max(0, b.pts)), ...(day ? { day, n } : {}) };
  }
}
