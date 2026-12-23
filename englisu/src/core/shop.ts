/**
 * 잉수 꾸미기 상점의 규칙(순수 로직). 그림은 모르고, 카탈로그(아이템 목록)와 상태만 다룬다.
 * 카탈로그는 assets/shop/manifest.json 에서 온다.
 */
import type { AppData } from './types';

/**
 * 꾸밀 수 있는 자리(슬롯). 왼쪽·오른쪽 소품은 같은 종류(prop)의 아이템을 함께 쓴다:
 * 한 번 산 소품은 양쪽 어디에나 놓을 수 있고, 양쪽에 같은 소품을 놓아도 값은 한 번만 낸다.
 */
export const CATEGORIES = ['theme', 'propL', 'propR', 'friend', 'effect'] as const;
export type ShopCategory = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<ShopCategory, string> = { theme: '서재', propL: '왼쪽 소품', propR: '오른쪽 소품', friend: '꼬마 친구', effect: '이펙트' };
/** 아이템의 종류 */
export type ItemKind = 'theme' | 'prop' | 'friend' | 'effect';
export const kindOf = (slot: ShopCategory): ItemKind => (slot === 'propL' || slot === 'propR' ? 'prop' : slot);

export interface ShopItem {
  id: string;
  category: ItemKind;
  name: string;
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
  /** 책상 위 소품 자리(방 너비 기준 %). byItem 은 소품별 보정값 */
  propL?: PropSpot;
  propR?: PropSpot;
}

export interface PropSpot {
  left?: number;
  right?: number;
  width: number;
  bottom: number;
  byItem?: Record<string, { left?: number; right?: number; width?: number; bottom?: number }>;
}

export interface ShopCatalog {
  version: number;
  defaults: Record<ShopCategory, string>;
  layout: ShopLayout;
  /** 화면 곳곳에서 쓰는 작은 그림 */
  ui?: { acorn?: string; shop?: string };
  items: ShopItem[];
}

/** 카테고리마다 하나씩 고른 조합 */
export type Look = Record<ShopCategory, string>;

export interface ShopState {
  /** 구매해서 영구 소유한 아이템(가격 0 인 아이템은 적지 않아도 가진 것으로 본다) */
  owned: string[];
  equipped: Look;
  purchases: { at: string; items: string[]; cost: number }[];
}

export const DEFAULT_LOOK: Look = { theme: 'theme.moon', propL: 'prop.none', propR: 'prop.none', friend: 'friend.none', effect: 'effect.none' };

export function emptyShop(): ShopState {
  return { owned: [], equipped: { ...DEFAULT_LOOK }, purchases: [] };
}

export const itemOf = (catalog: ShopCatalog, id: string): ShopItem | undefined => catalog.items.find((i) => i.id === id);

/** 상점에 보이는 아이템. flags 로 특정 아이템을 켤 수 있다(검토 중인 아이템 시험용). */
export function visibleItems(catalog: ShopCatalog, category: ShopCategory, flags: Record<string, boolean> = {}): ShopItem[] {
  return catalog.items.filter((i) => i.category === kindOf(category) && (flags[i.id] ?? i.enabled));
}

export function owns(state: ShopState, item: ShopItem): boolean {
  return item.price <= 0 || state.owned.includes(item.id);
}

/** 이미 가진 아이템은 무료(재장착) */
export function priceOf(state: ShopState, item: ShopItem): number {
  return owns(state, item) ? 0 : item.price;
}

/**
 * 저장된 상태를 지금 카탈로그에 맞춘다: 없는(또는 꺼진) 아이템을 장착하고 있으면 기본값으로 돌리고,
 * 소유 목록에서 중복을 없앤다. 소유 기록 자체는 지우지 않는다(아이템이 다시 켜지면 그대로 쓴다).
 */
export function normalizeShop(raw: Partial<ShopState> | undefined, catalog: ShopCatalog, flags: Record<string, boolean> = {}): ShopState {
  const state: ShopState = {
    owned: [...new Set(Array.isArray(raw?.owned) ? raw!.owned.filter((x) => typeof x === 'string') : [])],
    // 이전 저장에는 소품 자리가 없다 → 양쪽 비움으로 시작한다.
    equipped: { ...DEFAULT_LOOK, ...catalog.defaults },
    purchases: Array.isArray(raw?.purchases) ? raw!.purchases.filter((p) => p && Array.isArray(p.items) && typeof p.cost === 'number') : [],
  };
  for (const c of CATEGORIES) {
    const id = raw?.equipped?.[c];
    const item = typeof id === 'string' ? itemOf(catalog, id) : undefined;
    if (item && item.category === kindOf(c) && (flags[item.id] ?? item.enabled) && owns(state, item)) state.equipped[c] = item.id;
  }
  return state;
}

export interface Quote {
  /** 새로 사야 하는 아이템 */
  buy: ShopItem[];
  cost: number;
  /** 지금 장착한 조합과 같은지 */
  same: boolean;
  /** 모자란 도토리(충분하면 0) */
  short: number;
  /** 고를 수 없는 아이템이 섞여 있으면 그 이유 */
  invalid?: string;
}

/** 미리보기 조합의 값을 계산한다. 아무것도 바꾸지 않는다. */
export function quote(state: ShopState, balance: number, catalog: ShopCatalog, pick: Look, flags: Record<string, boolean> = {}): Quote {
  const buy: ShopItem[] = [];
  let invalid: string | undefined;
  for (const c of CATEGORIES) {
    const item = itemOf(catalog, pick[c]);
    if (!item || item.category !== kindOf(c) || !(flags[item.id] ?? item.enabled)) {
      invalid = '지금은 고를 수 없는 아이템이 있어요.';
      continue;
    }
    // 같은 소품을 양쪽에 놓아도 한 번만 산다.
    if (!owns(state, item) && !buy.includes(item)) buy.push(item);
  }
  const cost = buy.reduce((a, i) => a + i.price, 0);
  return { buy, cost, same: CATEGORIES.every((c) => pick[c] === state.equipped[c]), short: Math.max(0, cost - balance), invalid };
}

export type PurchaseResult = { ok: true; cost: number; bought: string[] } | { ok: false; reason: string };

/**
 * 구매를 확정하고 장착한다. 한 번의 호출 안에서만 도토리를 차감하며,
 * 잔액이 모자라거나 고를 수 없는 아이템이 있으면 아무것도 바꾸지 않는다.
 * 이미 가진 아이템은 값을 다시 받지 않으므로, 같은 요청이 연달아 와도 두 번 차감되지 않는다.
 */
export function purchaseAndEquip(data: Pick<AppData, 'acorns' | 'shop'>, catalog: ShopCatalog, pick: Look, at: string, flags: Record<string, boolean> = {}): PurchaseResult {
  const q = quote(data.shop, data.acorns.total, catalog, pick, flags);
  if (q.invalid) return { ok: false, reason: q.invalid };
  if (q.short > 0) return { ok: false, reason: `도토리가 ${q.short}알 모자라요.` };
  if (q.cost > 0) {
    data.acorns.total -= q.cost;
    data.shop.owned.push(...q.buy.map((i) => i.id));
    data.shop.purchases.push({ at, items: q.buy.map((i) => i.id), cost: q.cost });
  }
  data.shop.equipped = { ...pick };
  return { ok: true, cost: q.cost, bought: q.buy.map((i) => i.id) };
}

/** 백업을 합칠 때: 소유는 합집합, 구매 기록은 시각·내용이 같은 것을 한 번만. 도토리는 건드리지 않는다. */
export function mergeShop(current: ShopState, incoming: Partial<ShopState> | undefined): void {
  if (!incoming) return;
  current.owned = [...new Set([...current.owned, ...(Array.isArray(incoming.owned) ? incoming.owned : [])])];
  const key = (p: { at: string; items: string[] }) => p.at + '|' + p.items.join(',');
  const seen = new Set(current.purchases.map(key));
  for (const p of Array.isArray(incoming.purchases) ? incoming.purchases : []) if (p && Array.isArray(p.items) && !seen.has(key(p))) current.purchases.push(p);
  // 지금 기기에서 아직 아무것도 꾸미지 않았다면 백업의 장착 상태를 따른다.
  const untouched = CATEGORIES.every((c) => (current.equipped[c] ?? DEFAULT_LOOK[c]) === DEFAULT_LOOK[c]);
  if (untouched && incoming.equipped) current.equipped = { ...DEFAULT_LOOK, ...current.equipped, ...incoming.equipped };
}
