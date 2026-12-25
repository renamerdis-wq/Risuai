/**
 * 작은 저장고: 먹이를 골라 주고, 배부를 때는 볼주머니 한 칸에 넣어 둔다.
 * - 무료 먹이(도토리·해바라기씨·땅콩)는 수량이 없다. 무료 먹이만으로도 돌봄을 마칠 수 있다.
 * - 유한 간식은 수량만큼만 준다. 넣을 때 한 번 빼고, 꺼내 먹을 때는 더 빼지 않으며, 돌려놓을 때만 하나 되돌린다.
 * - 회복(포만감·즐거움·친밀도)은 실제로 먹을 때 한 번만 준다. 볼에 넣는 것만으로는 주지 않는다.
 * 모두 순수 계산이다. 외부 요청·결제는 없다.
 */
import { act, ensureCare, metersOf, type CareState } from './care';
import { josa } from './text';
import type { AppData } from './types';

export type FoodId = 'acorn' | 'sunflower' | 'peanut' | 'strawberry' | 'blueberry' | 'apple' | 'walnut' | 'chestnut' | 'carrot';

export interface Food {
  id: FoodId;
  name: string;
  /** 포만감 회복량 */
  full: number;
  /** 무제한 무료 먹이인지 */
  free: boolean;
  /** 먹을 때 하는 말 */
  line: string;
  /** 수량이 0일 때 보여 줄 얻는 방법(유한 간식) */
  how?: string;
}

export const FOODS: Food[] = [
  { id: 'acorn', name: '도토리', full: 70, free: true, line: '역시 이게 최고야!' },
  { id: 'sunflower', name: '해바라기씨', full: 25, free: true, line: '셋… 어? 다 먹었네?' },
  { id: 'peanut', name: '땅콩', full: 45, free: true, line: '껍질 쏙! 반씩 나눠 먹자!' },
  { id: 'strawberry', name: '딸기', full: 35, free: false, line: '내 볼보다 빨개!', how: '목표를 채우면 사과와 번갈아 받아요' },
  { id: 'apple', name: '사과 조각', full: 30, free: false, line: '아삭! 소리 들렸어?', how: '목표를 채우면 딸기와 번갈아 받아요' },
  { id: 'blueberry', name: '블루베리', full: 20, free: false, line: '나 혀 보라색 됐어?', how: '산책길 덤불에서 발견해요' },
  { id: 'walnut', name: '호두', full: 40, free: false, line: '고소해! 도와줘서 고마워.', how: '같이 깨 먹을 호두를 찾아요' },
  { id: 'chestnut', name: '밤', full: 40, free: false, line: '호호 불어서 먹어야지!', how: '잎사귀 밑에서 찾아요' },
  { id: 'carrot', name: '당근', full: 25, free: false, line: '토끼 친구 것도 남겨 둘래!', how: '작은 텃밭에서 뽑아 와요' },
];
export const food = (id: string): Food | undefined => FOODS.find((f) => f.id === id);

/** 이 점수부터는 유한 간식을 바로 쓰지 않고 먼저 묻는다(지금 먹기 / 볼에 쏙) */
export const POUCH_ASK_AT = 80;
/** 무료 먹이의 즐거움 · 특별 간식의 즐거움 */
export const FUN_FREE = 5;
export const FUN_SPECIAL = 10;
const MAX_STOCK = 99;
/** 목표 보상으로 번갈아 받는 간식 */
const GOAL_SNACKS: FoodId[] = ['strawberry', 'apple'];

export interface Pantry {
  /** 유한 간식의 수량(무료 먹이는 적지 않는다) */
  stock: Partial<Record<FoodId, number>>;
  /** 볼주머니 한 칸 */
  pouch?: FoodId;
  /** 목표 간식을 마지막으로 받은 학습일과 받은 횟수(번갈아 주는 데 쓴다) */
  goalDay?: string;
  goalN?: number;
  /** 산책 도장: 마지막으로 찍은 학습일과 지금까지 찍은 날 수(세 날마다 산책 바구니가 열린다) */
  walkDay?: string;
  walkN?: number;
  /** 산책에서 가져온 간식을 아직 보여 주지 않았으면 적어 둔다(간식은 이미 저장고에 들어 있다. 장면만 남은 것) */
  walkShow?: { food: FoodId; added: boolean; friend?: string };
}

/** 저장고를 꺼낸다. 처음이면 딸기 한 개(첫 체험)를 넣어 만든다 */
export function pantryOf(c: CareState): Pantry {
  return (c.pantry ||= { stock: { strawberry: 1 } });
}

/** 불러온 저장고 값을 다듬는다(모르는 먹이·이상한 수량은 버린다) */
export function cleanPantry(v: unknown): Pantry | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const raw = v as Partial<Pantry>;
  const stock: Pantry['stock'] = {};
  for (const f of FOODS) {
    const n = (raw.stock as Record<string, unknown> | undefined)?.[f.id];
    if (!f.free && typeof n === 'number' && Number.isFinite(n) && n > 0) stock[f.id] = Math.min(MAX_STOCK, Math.floor(n));
  }
  const out: Pantry = { stock };
  if (typeof raw.pouch === 'string' && food(raw.pouch)) out.pouch = raw.pouch;
  if (typeof raw.goalDay === 'string') out.goalDay = raw.goalDay;
  if (typeof raw.goalN === 'number' && raw.goalN > 0) out.goalN = Math.floor(raw.goalN);
  if (typeof raw.walkDay === 'string') out.walkDay = raw.walkDay;
  if (typeof raw.walkN === 'number' && raw.walkN > 0) out.walkN = Math.floor(raw.walkN);
  const ws = raw.walkShow as { food?: unknown; added?: unknown; friend?: unknown } | undefined;
  if (ws && typeof ws.food === 'string' && food(ws.food) && !food(ws.food)!.free) out.walkShow = { food: ws.food as FoodId, added: ws.added !== false, ...(typeof ws.friend === 'string' ? { friend: ws.friend.slice(0, 40) } : {}) };
  return out;
}

/** 가진 수량. 무료 먹이는 Infinity */
export function countOf(p: Pantry, id: FoodId): number {
  const f = food(id);
  if (!f) return 0;
  return f.free ? Infinity : p.stock[id] || 0;
}

const take = (p: Pantry, id: FoodId): boolean => {
  const f = food(id)!;
  if (f.free) return true;
  const n = p.stock[id] || 0;
  if (n < 1) return false;
  if (n === 1) delete p.stock[id];
  else p.stock[id] = n - 1;
  return true;
};
/** 하나 넣는다. 상한(볼에 넣어 둔 것 포함 99개)이라 담지 못했으면 false */
const give = (p: Pantry, id: FoodId, n = 1): boolean => {
  if (food(id)?.free) return true; // 무료 먹이는 수량이 없다(돌려놓아도 늘지 않는다)
  const room = MAX_STOCK - (p.pouch === id ? 1 : 0);
  const cur = p.stock[id] || 0;
  if (cur >= room) return false;
  p.stock[id] = Math.min(room, cur + n);
  return true;
};

/** 보상 간식을 받았을 때 보여 줄 한 줄. 가득 차서 담지 못했으면 이름과 이유를 알려 준다 */
export const snackLine = (r: { id: FoodId; added: boolean }, how: string): string => (r.added ? `${how} ${food(r.id)!.name} 1개를 받았어요.` : `${josa(food(r.id)!.name, '이', '가')} ${MAX_STOCK}개라 더 담을 수 없어요.`);

const recover = (data: AppData, id: FoodId, now: number, day?: string): void => {
  const f = food(id)!;
  act(data, 'feed', now, day, { full: f.full, fun: f.free ? FUN_FREE : FUN_SPECIAL });
};

export type FeedPlan = 'eat' | 'ask' | 'stash-only';
/**
 * 이 먹이를 눌렀을 때 무엇을 할지: 평소에는 바로 먹인다.
 * 배부르면(80 이상) 유한 간식은 먼저 묻고, 가득 찼으면(100) 볼에 넣는 것만 권한다. 무료 먹이는 늘 바로 먹일 수 있다.
 */
export function planFeed(data: AppData, id: FoodId, now: number): FeedPlan {
  const f = food(id);
  if (!f || f.free) return 'eat';
  const full = Math.round(metersOf(ensureCare(data, now), now).full);
  return full >= 100 ? 'stash-only' : full >= POUCH_ASK_AT ? 'ask' : 'eat';
}

/** 먹인다: 수량을 하나 쓰고(무료는 쓰지 않는다) 회복을 한 번 준다. 수량이 없으면 아무것도 바꾸지 않는다 */
export function feedFood(data: AppData, id: FoodId, now: number, day?: string): boolean {
  if (!food(id)) return false;
  const p = pantryOf(ensureCare(data, now));
  if (!take(p, id)) return false;
  recover(data, id, now, day);
  return true;
}

/** 볼에 쏙: 수량 하나를 볼주머니로 옮긴다. 회복·친밀도는 아직 주지 않는다. 주머니가 차 있으면 덮어쓰지 않는다 */
export function stash(data: AppData, id: FoodId, now: number): boolean {
  if (!food(id)) return false;
  const c = ensureCare(data, now);
  const p = pantryOf(c);
  if (p.pouch || !take(p, id)) return false;
  p.pouch = id;
  c.changedAt = now;
  return true;
}

/** 꺼내 먹기: 더 빼지 않고, 이때 한 번만 회복한다. 먹은 먹이를 돌려준다 */
export function eatPouch(data: AppData, now: number, day?: string): FoodId | undefined {
  const p = pantryOf(ensureCare(data, now));
  const id = p.pouch;
  if (!id) return undefined;
  delete p.pouch;
  recover(data, id, now, day);
  return id;
}

/** 저장고로 돌려놓기: 유한 간식만 수량을 하나 되돌린다 */
export function returnPouch(data: AppData, now: number): FoodId | undefined {
  const c = ensureCare(data, now);
  const p = pantryOf(c);
  const id = p.pouch;
  if (!id) return undefined;
  delete p.pouch;
  give(p, id);
  c.changedAt = now;
  return id;
}

/**
 * 오늘의 목표를 처음 채운 날 간식 하나(딸기 → 사과 번갈아). 같은 학습일에는 한 번만 준다.
 * (임시 규칙: 간식을 얻는 길은 찌삐삐·쮠과 정하는 중이다.)
 */
export function grantGoalSnack(data: AppData, day: string, now: number): { id: FoodId; added: boolean } | undefined {
  const c = ensureCare(data, now);
  const p = pantryOf(c);
  if (p.goalDay === day) return undefined;
  const n = p.goalN || 0;
  const id = GOAL_SNACKS[n % GOAL_SNACKS.length];
  p.goalDay = day;
  p.goalN = n + 1;
  return { id, added: give(p, id) };
}

/** 산책 바구니에서 차례로 나오는 간식 */
export const WALK_SNACKS: FoodId[] = ['walnut', 'blueberry', 'carrot', 'chestnut'];
export const WALK_EVERY = 3;

/** 지금 도장 수(0~2)와 다음에 나올 간식 */
export function walkState(p: Pantry): { stamps: number; next: FoodId } {
  const n = p.walkN || 0;
  return { stamps: n % WALK_EVERY, next: WALK_SNACKS[Math.floor(n / WALK_EVERY) % WALK_SNACKS.length] };
}

/**
 * 산책 도장: 그 학습일에 카드 한 장을 처음 채점하면 하나 찍는다(복습 포함, 정답 여부와 무관, 건너뛰기는 부르지 않는다).
 * 서로 다른 학습일 세 날마다 산책 바구니가 열려 호두 → 블루베리 → 당근 → 밤을 차례로 하나 준다.
 * 실제 위치나 걸음 수는 읽지 않는다. 받은 간식이 있으면 돌려준다.
 */
export function walkStamp(data: AppData, day: string, now: number, friend?: string): { id: FoodId; added: boolean } | undefined {
  const c = ensureCare(data, now);
  const p = pantryOf(c);
  if (p.walkDay === day) return undefined;
  const { next } = walkState(p);
  p.walkDay = day;
  p.walkN = (p.walkN || 0) + 1;
  if (p.walkN % WALK_EVERY !== 0) return undefined;
  const got = { id: next, added: give(p, next) };
  // 공부를 마친 그때의 친구와 간식을 적어 둔다(나중에 친구를 바꿔도 장면은 그때 그대로).
  p.walkShow = { food: next, added: got.added, ...(friend ? { friend } : {}) };
  return got;
}

/** 산책 장면을 봤다(담기). 간식은 이미 들어 있으므로 수량은 바꾸지 않는다 */
export function walkSeen(data: AppData, now: number): boolean {
  const p = pantryOf(ensureCare(data, now));
  if (!p.walkShow) return false;
  delete p.walkShow;
  return true;
}

/** 열린 산책 바구니 수 */
export const basketsOf = (p: Pantry | undefined): number => Math.floor((p?.walkN || 0) / WALK_EVERY);

/** 백업을 합칠 때: 더 늦게 바뀐 쪽의 저장고를 통째로 쓴다(수량을 더하지 않는다 — 같은 간식이 두 번 생기지 않게) */
export function pickPantry(mine: Pantry | undefined, theirs: Pantry | undefined, theirsNewer: boolean): Pantry | undefined {
  return theirsNewer ? theirs || mine : mine || theirs;
}
