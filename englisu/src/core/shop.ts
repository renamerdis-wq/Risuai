/**
 * 잉수 꾸미기 상점의 규칙(순수 로직). 그림은 모르고, 카탈로그(아이템 목록)와 상태만 다룬다.
 * 카탈로그는 assets/shop/manifest.json 에서 온다.
 */
import type { AppData } from './types';

/**
 * 꾸밀 수 있는 자리(슬롯). 왼쪽·오른쪽 소품은 같은 종류(prop)의 아이템을 함께 쓴다:
 * 한 번 산 소품은 양쪽 어디에나 놓을 수 있고, 양쪽에 같은 소품을 놓아도 값은 한 번만 낸다.
 */
export const CATEGORIES = ['theme', 'lamp', 'propL', 'propR', 'friend', 'effect'] as const;
export type ShopCategory = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<ShopCategory, string> = { theme: '서재', lamp: '조명', propL: '왼쪽 소품', propR: '오른쪽 소품', friend: '꼬마 친구', effect: '이펙트' };
/** 아이템의 종류 */
export type ItemKind = 'theme' | 'lamp' | 'prop' | 'friend' | 'effect';
export const kindOf = (slot: ShopCategory): ItemKind => (slot === 'propL' || slot === 'propR' ? 'prop' : slot);

export interface ShopItem {
  id: string;
  category: ItemKind;
  name: string;
  species?: string;
  /** 도토리 가격. 0 이면 처음부터 가지고 있는 아이템 */
  price: number;
  /** false 면 상점에 내놓지 않는다(기능 플래그). 자료는 남겨 둔다. */
  enabled: boolean;
  asset?: string;
  uri?: string;
  icon?: string;
  effect?: string;
  frames?: number;
  fps?: number;
  aspect?: number;
  /** 값을 내고 사는 것이 아니라 기념장 등으로 받는 아이템. 받기 전에는 잠겨 있다 */
  unlock?: string;
  /**
   * 이 아이템과 함께 열리는 서재(조명): 그 서재를 영구 보유하면 값을 따로 내지 않고 가진 것으로 본다.
   * 그 서재가 계절 무료 기간이면 그 기간에만 쓸 수 있다. price 가 0 보다 크면 단독으로도 살 수 있다(추후 판매용).
   */
  with?: string;
  /** 조명이 본래 놓이던 서재(표시용) */
  home?: string;
  /** 서재의 기본 조명 */
  lamp?: string;
  /** 조명 슬롯의 특수 값: auto = 지금 서재의 기본 조명, none = 조명 빼기 */
  mode?: 'auto' | 'none';
  /** 서재의 배치값(960×640 기준 px): 바닥선, 잉수·친구의 세로 이동, 조명 중심, 좌우 소품의 [중심, 최대 폭] */
  room?: { floor: number; offsetY: number; lampX: number; left: [number, number]; right: [number, number] };
  /** 서재에 딸린 무료 장식: 그 자리가 비어 있고 사용자가 치우지 않았으면 보여준다(소유·장착과 무관) */
  decor?: { slot: ShopCategory; item: string };
  /** 조명의 표시 높이와 가로 보정(960×640 기준 px) */
  height?: number;
  shift?: number;
  /** 소품이 함께 나온 서재(표시용. 어느 서재에나 놓을 수 있다) */
  from?: string;
  /** 그림의 원래 크기(소품의 가로세로 비율용) */
  w?: number;
  h?: number;
}

export interface ShopLayout {
  mascot: { left: number; width: number; bottom: number; leftWithFriend?: number; bottomByMood?: Record<string, number> };
  shadow?: { left: number; width: number; bottom: number; height: number };
  friend: { left: number; width: number; bottom: number };
  crown?: { width: number };
  /** 꼬마 친구와 오른쪽 소품이 함께 있을 때: 서로 가리지 않게 잉수와 친구를 조금 왼쪽으로 옮긴다 */
  crowded?: { mascotLeft: number; friendLeft: number };
  /** 조명 상자의 너비, 소품 상자의 최대 높이, 후광의 자리(모두 960×640 기준) */
  lamp?: { width: number };
  prop?: { maxHeight: number };
  halo?: { dx: number; dy: number; width: number; height: number };
  /** 기존 서재의 잉수 세로 기준(이 값과의 차이만큼 서재마다 잉수·친구를 올리거나 내린다) */
  base?: { petOffsetY: number };
}

/** 표시 이름만 바꾼다. 원본 카탈로그와 구매·장착 ID는 그대로 유지한다. */
export function namedFriend(item: ShopItem, names?: Record<string, string>): ShopItem {
  const raw = names?.[item.id];
  if (item.category !== 'friend' || item.id === 'friend.none' || typeof raw !== 'string') return item;
  const name = Array.from(raw.trim()).slice(0, 12).join('');
  return name ? { ...item, name } : item;
}

export interface ShopCatalog {
  version: number;
  defaults: Record<ShopCategory, string>;
  layout: ShopLayout;
  /** 화면 곳곳에서 쓰는 작은 그림 */
  ui?: { acorn?: string; shop?: string; careBath?: string; carePlay?: string; careSleep?: string; closet?: string; setForest?: string };
  items: ShopItem[];
}

/** 카테고리마다 하나씩 고른 조합 */
export type Look = Record<ShopCategory, string>;

export interface ShopState {
  /** 구매해서 영구 소유한 아이템(가격 0 인 아이템은 적지 않아도 가진 것으로 본다) */
  owned: string[];
  equipped: Look;
  purchases: { at: string; items: string[]; cost: number }[];
  /** 계절 무료 이용(v0.5) */
  season?: SeasonUse;
  /** 옷장: 받은 옷과 입고 있는 옷. 없으면 평소 모습 */
  outfits?: string[];
  outfit?: string;
  /** 조명의 은은한 후광. 없으면 켜짐 */
  glow?: boolean;
  /** 서재에 딸린 무료 장식을 치운 서재 ID(예: 크리스마스 방의 배경 트리) */
  decorOff?: string[];
}

export interface SeasonUse {
  /** 무료 서재를 쓰는 동안: 기간이 끝나면 돌아갈 영구 서재 */
  revert?: { item: string; to: string; key: string };
  /** '나중에'로 닫은 초대(계절 키) */
  dismissed?: string[];
  /** 아직 보여주지 않은 종료 안내 */
  endedNotice?: { name: string; to: string };
  /** 기념장 진행도(예: 겨울 서재를 쓰며 푼 장수) */
  counts?: Record<string, number>;
}

/** 오늘 무료로 쓸 수 있는 아이템 ID 모음(없으면 빈 집합) */
export type FreeSet = ReadonlySet<string> | ReadonlyMap<string, unknown>;
const NONE: FreeSet = new Set<string>();


export const DEFAULT_LOOK: Look = { theme: 'theme.moon', lamp: 'lamp.auto', propL: 'prop.none', propR: 'prop.none', friend: 'friend.none', effect: 'effect.none' };

export function emptyShop(): ShopState {
  return { owned: [], equipped: { ...DEFAULT_LOOK }, purchases: [] };
}

export const itemOf = (catalog: ShopCatalog, id: string): ShopItem | undefined => catalog.items.find((i) => i.id === id);

/** 상점에 보이는 아이템. flags 로 특정 아이템을 켤 수 있다(검토 중인 아이템 시험용). */
export function visibleItems(catalog: ShopCatalog, category: ShopCategory, flags: Record<string, boolean> = {}): ShopItem[] {
  return catalog.items.filter((i) => i.category === kindOf(category) && (flags[i.id] ?? i.enabled));
}

/** 영구 보유 여부. 계절 무료 이용은 보유가 아니다. */
export function owns(state: ShopState, item: ShopItem): boolean {
  if (state.owned.includes(item.id)) return true;
  // 서재와 함께 열리는 조명: 그 서재를 영구 보유하면 가진 것이다(기존 서재 보유자도 따로 옮길 것 없이 바로 가진다).
  if (item.with) return state.owned.includes(item.with);
  return item.price <= 0 && !item.unlock;
}

/** 지금 장착할 수 있는지: 영구 보유했거나 오늘 무료로 열려 있다 */
export function usable(state: ShopState, item: ShopItem, free: FreeSet = NONE): boolean {
  // 계절 무료 서재의 조명은 그 기간에 함께 쓸 수 있다.
  return owns(state, item) || (free.has(item.id) && !item.unlock) || (!!item.with && free.has(item.with));
}

/** 지금 이 아이템을 장착하는 데 드는 값: 가진 아이템과 무료 기간의 아이템은 0 */
export function priceOf(state: ShopState, item: ShopItem, free: FreeSet = NONE): number {
  return usable(state, item, free) ? 0 : item.price;
}


/* ---------- 옷장 ---------- */

/**
 * 옷 목록. free: 누구나 한 번 받아 영구 소장. earn: 조건을 채우면 옷장에서 무료로 받아 영구 소장(받기 전에는 입어 보기만).
 * 한 번 받은 옷은 기록이 줄어도 회수하지 않는다.
 */
export const OUTFITS = [
  { id: 'strawberry', name: '딸기 소풍', how: 'free', need: '' },
  { id: 'bee', name: '꿀벌 배달부', how: 'earn', need: '오늘의 학습 목표를 채울 때마다 도장이 하나씩 쌓여요.' },
  { id: 'detective', name: '꼬마 탐정', how: 'earn', need: '잉수 탐정단에서 사건 하나를 해결하면 받을 수 있어요.' },
] as const;
export type OutfitId = (typeof OUTFITS)[number]['id'];
const CLAIMABLE = new Set<string>(OUTFITS.map((o) => o.id));
export const BEE_STAMPS = 7;

/** 옷을 받을 조건의 진행도. 저장된 기록만 본다: 꿀벌은 서로 다른 날의 도장 수(예전 도장 포함), 탐정은 해결한 사건이나 도토리 탐정 배지. */
export function outfitProgress(data: { acorns: { goalDays?: string[] }; detective?: { solved?: Record<string, string> }; book?: { got: Record<string, string> } }, id: string): { n: number; goal: number; ready: boolean } {
  if (id === 'strawberry') return { n: 1, goal: 1, ready: true };
  if (id === 'bee') {
    const n = Math.min(BEE_STAMPS, new Set(data.acorns.goalDays || []).size);
    return { n, goal: BEE_STAMPS, ready: n >= BEE_STAMPS };
  }
  if (id === 'detective') {
    const n = Object.keys(data.detective?.solved || {}).length || data.book?.got.T01 ? 1 : 0;
    return { n, goal: 1, ready: n >= 1 };
  }
  return { n: 0, goal: 1, ready: false };
}
/** 조건을 채웠지만 아직 받지 않은 옷 */
export function claimableOutfits(data: Parameters<typeof outfitProgress>[0] & { shop: ShopState }): string[] {
  return OUTFITS.filter((o) => !hasOutfit(data.shop, o.id) && outfitProgress(data, o.id).ready).map((o) => o.id);
}

/** 저장 자료를 읽을 때: 아는 옷의 ID만 남긴다. */
export const cleanOutfits = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && CLAIMABLE.has(x)))] : []);
export const hasOutfit = (shop: ShopState, id: string): boolean => !!shop.outfits?.includes(id);
/** 지금 입은 옷(가진 옷일 때만). 없으면 평소 모습 */
export const wornOutfit = (shop: ShopState): string | undefined => (shop.outfit && hasOutfit(shop, shop.outfit) ? shop.outfit : undefined);

/** 옷을 받고 입는다(무료). 도토리 · 업적 · 다른 기록은 건드리지 않는다. 이미 받았으면 입기만 한다. */
export function claimOutfit(shop: ShopState, id: string, data?: Parameters<typeof outfitProgress>[0]): boolean {
  if (!CLAIMABLE.has(id)) return false;
  // 조건이 있는 옷은 조건을 채웠을 때만(이미 가진 옷은 다시 확인하지 않는다).
  if (id !== 'strawberry' && !hasOutfit(shop, id) && !(data && outfitProgress(data, id).ready)) return false;
  if (!hasOutfit(shop, id)) shop.outfits = [...(shop.outfits || []), id];
  shop.outfit = id;
  return true;
}
/** 가진 옷을 입거나(''이면 평소 모습으로) 벗는다. 보유 목록은 그대로다. */
export function wearOutfit(shop: ShopState, id: string): boolean {
  if (id && !hasOutfit(shop, id)) return false;
  shop.outfit = id;
  return true;
}

/**
 * 저장된 상태를 지금 카탈로그에 맞춘다: 없는(또는 꺼진) 아이템을 장착하고 있으면 기본값으로 돌리고,
 * 소유 목록에서 중복을 없앤다. 소유 기록 자체는 지우지 않는다(아이템이 다시 켜지면 그대로 쓴다).
 */
export function normalizeShop(raw: Partial<ShopState> | undefined, catalog: ShopCatalog, flags: Record<string, boolean> = {}, free: FreeSet = NONE): ShopState {
  const state: ShopState = {
    owned: [...new Set(Array.isArray(raw?.owned) ? raw!.owned.filter((x) => typeof x === 'string') : [])],
    // 이전 저장에는 소품 자리가 없다 → 양쪽 비움으로 시작한다.
    equipped: { ...DEFAULT_LOOK, ...catalog.defaults },
    purchases: Array.isArray(raw?.purchases) ? raw!.purchases.filter((p) => p && Array.isArray(p.items) && typeof p.cost === 'number') : [],
  };
  // 옷장: 받은 옷과 입은 옷을 그대로 가져간다(받을 수 있는 옷의 ID만 남긴다).
  const outfits = cleanOutfits(raw?.outfits);
  if (outfits.length) state.outfits = outfits;
  if (typeof raw?.outfit === 'string' && (raw.outfit === '' || outfits.includes(raw.outfit))) state.outfit = raw.outfit;
  if (raw?.glow === false) state.glow = false;
  if (Array.isArray(raw?.decorOff) && raw!.decorOff.length) state.decorOff = raw!.decorOff.filter((x) => typeof x === 'string');
  const season: SeasonUse = raw?.season && typeof raw.season === 'object' ? { ...raw.season } : {};
  for (const c of CATEGORIES) {
    const id = raw?.equipped?.[c];
    const item = typeof id === 'string' ? itemOf(catalog, id) : undefined;
    if (item && item.category === kindOf(c) && (flags[item.id] ?? item.enabled) && usable(state, item, free)) state.equipped[c] = item.id;
    else if (c === 'theme' && item && season.revert?.item === item.id) {
      // 무료 기간이 끝났는데 아직 그 서재를 쓰고 있다 → 쓰던 영구 서재로 돌아간다(없으면 기본 서재).
      const back = itemOf(catalog, season.revert.to);
      if (back && back.category === 'theme' && (flags[back.id] ?? back.enabled) && owns(state, back)) state.equipped.theme = back.id;
      season.endedNotice = { name: item.name, to: itemOf(catalog, state.equipped.theme)?.name || '' };
    }
  }
  // 복귀 예약은 '무료로 쓰는 중인 미보유 서재'가 그대로일 때만 남긴다.
  const cur = itemOf(catalog, state.equipped.theme);
  if (season.revert && (season.revert.item !== state.equipped.theme || (cur && owns(state, cur)))) delete season.revert;
  if (Object.keys(season).length) state.season = season;
  return state;
}

export interface Quote {
  /** 새로 사야 하는 아이템 */
  buy: ShopItem[];
  /** 고른 조합 가운데 지금 무료 기간이라 값을 내지 않는 아이템 */
  free: ShopItem[];
  cost: number;
  /** 지금 장착한 조합과 같은지 */
  same: boolean;
  /** 모자란 도토리(충분하면 0) */
  short: number;
  /** 고를 수 없는 아이템이 섞여 있으면 그 이유 */
  invalid?: string;
}

export interface QuoteOptions {
  flags?: Record<string, boolean>;
  free?: FreeSet;
  /** 무료 기간이어도 값을 내고 영구 소장할 아이템(사용자가 따로 고른 것만) */
  keep?: string[];
}

/** 미리보기 조합의 값을 계산한다. 아무것도 바꾸지 않는다. */
export function quote(state: ShopState, balance: number, catalog: ShopCatalog, pick: Look, opt: QuoteOptions | Record<string, boolean> = {}): Quote {
  const o: QuoteOptions = 'flags' in opt || 'free' in opt || 'keep' in opt ? (opt as QuoteOptions) : { flags: opt as Record<string, boolean> };
  const flags = o.flags || {};
  const free = o.free || NONE;
  const buy: ShopItem[] = [];
  const freeItems: ShopItem[] = [];
  let invalid: string | undefined;
  for (const c of CATEGORIES) {
    const item = itemOf(catalog, pick[c]);
    if (!item || item.category !== kindOf(c) || !(flags[item.id] ?? item.enabled)) {
      invalid = '지금은 고를 수 없는 아이템이 있어요.';
      continue;
    }
    if (owns(state, item)) continue;
    if (item.unlock) {
      invalid = '아직 잠겨 있는 아이템이 있어요.';
      continue;
    }
    if (item.with && free.has(item.with)) {
      // 무료 기간인 서재의 조명: 값을 받지 않고 그 기간에만 쓴다.
      if (!freeItems.includes(item)) freeItems.push(item);
      continue;
    }
    if (item.with && item.price <= 0) {
      // 서재를 사면 따라오는 조명: 같은 조합에서 그 서재를 사고 있으면 함께 열린다. 아니면 아직 쓸 수 없다.
      if (buy.some((b) => b.id === item.with)) continue;
      const home = itemOf(catalog, item.with);
      invalid = `‘${item.name}’은 ${home ? home.name : '해당 서재'}를 가지면 쓸 수 있어요.`;
      continue;
    }
    // 무료 기간의 아이템은 값을 받지 않는다. 사용자가 영구 소장을 따로 골랐을 때만 산다.
    if (free.has(item.id) && !o.keep?.includes(item.id)) {
      if (!freeItems.includes(item)) freeItems.push(item);
      continue;
    }
    // 같은 소품을 양쪽에 놓아도 한 번만 산다.
    if (!buy.includes(item)) buy.push(item);
  }
  const cost = buy.reduce((a, i) => a + i.price, 0);
  return { buy, free: freeItems, cost, same: CATEGORIES.every((c) => pick[c] === state.equipped[c]), short: Math.max(0, cost - balance), invalid };
}

export type PurchaseResult = { ok: true; cost: number; bought: string[] } | { ok: false; reason: string; stale?: boolean };

export interface PurchaseOptions extends QuoteOptions {
  /** 사용자가 확인 창에서 본 값. 그 사이 값이 달라졌으면(무료 기간이 끝남 등) 아무것도 하지 않는다 */
  expectCost?: number;
  /** 무료 이용 기록에 쓸 계절 키(아이템 ID → 키) */
  seasonKeys?: Record<string, string>;
}

/**
 * 구매를 확정하고 장착한다. 한 번의 호출 안에서만 도토리를 차감하며,
 * 잔액이 모자라거나 고를 수 없는 아이템이 있으면 아무것도 바꾸지 않는다.
 * 이미 가진 아이템은 값을 다시 받지 않으므로, 같은 요청이 연달아 와도 두 번 차감되지 않는다.
 * 무료 기간의 서재는 값을 받지 않고 장착만 하며, 영구 보유 목록에 넣지 않는다.
 */
export function purchaseAndEquip(data: Pick<AppData, 'acorns' | 'shop'>, catalog: ShopCatalog, pick: Look, at: string, opt: PurchaseOptions | Record<string, boolean> = {}): PurchaseResult {
  const o: PurchaseOptions = 'flags' in opt || 'free' in opt || 'keep' in opt || 'expectCost' in opt ? (opt as PurchaseOptions) : { flags: opt as Record<string, boolean> };
  const q = quote(data.shop, data.acorns.total, catalog, pick, o);
  if (q.invalid) return { ok: false, reason: q.invalid };
  // 확인하는 사이에 값이 달라졌다(예: 무료 기간이 끝남) → 자동으로 유료로 바꾸지 않고 멈춘다.
  if (o.expectCost !== undefined && o.expectCost !== q.cost) return { ok: false, reason: '그 사이 값이 달라졌어요. 다시 확인해 주세요.', stale: true };
  if (q.short > 0) return { ok: false, reason: `도토리가 ${q.short}알 모자라요.` };
  const before = data.shop.equipped.theme;
  const beforeItem = itemOf(catalog, before);
  if (q.cost > 0) {
    data.acorns.total -= q.cost;
    data.shop.owned.push(...q.buy.map((i) => i.id));
    data.shop.purchases.push({ at, items: q.buy.map((i) => i.id), cost: q.cost });
  }
  data.shop.equipped = { ...pick };
  // 계절 무료 서재: 돌아갈 영구 서재를 기억한다. 무료 이용 중에 소품만 바꿀 때는 덮어쓰지 않는다.
  const theme = itemOf(catalog, pick.theme);
  const season: SeasonUse = { ...(data.shop.season || {}) };
  if (theme && !owns(data.shop, theme) && q.free.includes(theme)) {
    if (season.revert?.item !== theme.id) season.revert = { item: theme.id, to: beforeItem && owns(data.shop, beforeItem) ? before : season.revert?.to || catalog.defaults.theme, key: o.seasonKeys?.[theme.id] || '' };
  } else delete season.revert; // 영구 서재로 바꿨거나 영구 구매했다 → 복귀 예약 해제
  if (Object.keys(season).length) data.shop.season = season;
  else delete data.shop.season;
  return { ok: true, cost: q.cost, bought: q.buy.map((i) => i.id) };
}

/** 백업을 합칠 때: 소유는 합집합, 구매 기록은 시각·내용이 같은 것을 한 번만. 도토리는 건드리지 않는다. */
export function mergeShop(current: ShopState, incoming: Partial<ShopState> | undefined): void {
  if (!incoming) return;
  // 옷은 합집합. 입은 옷은 지금 기기에서 고른 적이 없을 때만 가져온 것을 따른다.
  const outfits = cleanOutfits([...(current.outfits || []), ...(Array.isArray(incoming.outfits) ? incoming.outfits : [])]);
  if (outfits.length) current.outfits = outfits;
  if (current.outfit === undefined && typeof incoming.outfit === 'string' && outfits.includes(incoming.outfit)) current.outfit = incoming.outfit;
  current.owned = [...new Set([...current.owned, ...(Array.isArray(incoming.owned) ? incoming.owned : [])])];
  const key = (p: { at: string; items: string[] }) => p.at + '|' + p.items.join(',');
  const seen = new Set(current.purchases.map(key));
  for (const p of Array.isArray(incoming.purchases) ? incoming.purchases : []) if (p && Array.isArray(p.items) && !seen.has(key(p))) current.purchases.push(p);
  // 지금 기기에서 아직 아무것도 꾸미지 않았다면 백업의 장착 상태를 따른다.
  const untouched = CATEGORIES.every((c) => (current.equipped[c] ?? DEFAULT_LOOK[c]) === DEFAULT_LOOK[c]);
  if (untouched && incoming.equipped) {
    current.equipped = { ...DEFAULT_LOOK, ...current.equipped, ...incoming.equipped };
    // 임시 이용권은 복원한 시점에 다시 판정한다(복귀 예약은 장착 상태와 함께 가져온다).
    if (incoming.season?.revert) current.season = { ...(current.season || {}), revert: incoming.season.revert };
  }
  // 닫은 초대와 기념장 진행도는 합친다(진행도는 큰 쪽).
  if (incoming.season) {
    const s = (current.season ||= {});
    if (incoming.season.dismissed) s.dismissed = [...new Set([...(s.dismissed || []), ...incoming.season.dismissed])];
    for (const [k, v] of Object.entries(incoming.season.counts || {})) (s.counts ||= {})[k] = Math.max(s.counts[k] || 0, v);
  }
}
