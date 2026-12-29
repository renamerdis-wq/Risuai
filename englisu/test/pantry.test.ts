import { josa } from '../src/core/text';
import { describe, expect, it } from 'vitest';
import { ensureCare, mergeCare, metersOf } from '../src/core/care';
import { cleanPantry, countOf, eatPouch, feedFood, FOODS, grantGoalSnack, pantryOf, planFeed, returnPouch, stash, snackLine, walkStamp, walkState, walkSeen, basketsOf } from '../src/core/pantry';
import type { AppData } from '../src/core/types';

const T0 = Date.UTC(2026, 5, 10, 3);
const fresh = (): AppData => ({ sentences: [], cards: [], reviews: [], settings: {} }) as unknown as AppData;
const setFull = (d: AppData, v: number) => {
  const c = ensureCare(d, T0);
  c.m = { ...c.m!, at: T0, full: v };
};
const full = (d: AppData) => Math.round(metersOf(d.care!, T0).full);
const bond = (d: AppData) => d.care!.bond?.pts || 0;

describe('작은 저장고', () => {
  it('먹이 9종: 무료 3종은 수량이 없고, 처음에는 딸기 한 개가 들어 있다', () => {
    expect(FOODS.map((f) => f.id)).toHaveLength(9);
    expect(FOODS.filter((f) => f.free).map((f) => f.id)).toEqual(['acorn', 'sunflower', 'peanut']);
    const d = fresh();
    const p = pantryOf(ensureCare(d, T0));
    expect(countOf(p, 'acorn')).toBe(Infinity);
    expect(countOf(p, 'strawberry')).toBe(1);
    expect(countOf(p, 'walnut')).toBe(0);
  });
  it('먹이마다 회복량이 다르고, 유한 간식은 수량만큼만 준다', () => {
    const d = fresh();
    setFull(d, 10);
    expect(feedFood(d, 'sunflower', T0, '2026-06-10')).toBe(true);
    expect(full(d)).toBe(35);
    expect(feedFood(d, 'strawberry', T0, '2026-06-10')).toBe(true);
    expect(full(d)).toBe(70);
    const before = JSON.stringify(d.care);
    expect(feedFood(d, 'strawberry', T0, '2026-06-10')).toBe(false); // 다 먹었다
    expect(feedFood(d, 'walnut', T0, '2026-06-10')).toBe(false);
    expect(JSON.stringify(d.care)).toBe(before); // 수량이 없으면 아무것도 바뀌지 않는다
    // 무료 먹이는 몇 번이든
    for (let i = 0; i < 5; i++) expect(feedFood(d, 'acorn', T0, '2026-06-10')).toBe(true);
    expect(full(d)).toBe(100);
  });
  it('배부르면 유한 간식은 먼저 묻고, 가득 찼으면 볼에 넣는 것만 권한다. 무료 먹이는 늘 바로 준다', () => {
    const d = fresh();
    setFull(d, 50);
    expect(planFeed(d, 'strawberry', T0)).toBe('eat');
    setFull(d, 80);
    expect(planFeed(d, 'strawberry', T0)).toBe('ask');
    expect(planFeed(d, 'acorn', T0)).toBe('eat');
    setFull(d, 100);
    expect(planFeed(d, 'strawberry', T0)).toBe('stash-only');
  });
  it('볼에 쏙: 넣을 때 한 번 빼고 회복은 주지 않는다. 꺼내 먹을 때 더 빼지 않고 한 번만 회복한다', () => {
    const d = fresh();
    setFull(d, 90);
    const b0 = bond(d);
    expect(stash(d, 'strawberry', T0)).toBe(true);
    const p = pantryOf(d.care!);
    expect([p.pouch, countOf(p, 'strawberry'), full(d), bond(d)]).toEqual(['strawberry', 0, 90, b0]);
    // 차 있으면 덮어쓰지 않는다
    expect(stash(d, 'acorn', T0)).toBe(false);
    expect(p.pouch).toBe('strawberry');
    setFull(d, 30);
    expect(eatPouch(d, T0, '2026-06-10')).toBe('strawberry');
    expect([p.pouch, countOf(p, 'strawberry'), full(d)]).toEqual([undefined, 0, 65]);
    expect(bond(d)).toBeGreaterThan(b0);
    expect(eatPouch(d, T0, '2026-06-10')).toBeUndefined(); // 두 번 먹을 수 없다
    expect(full(d)).toBe(65);
  });
  it('돌려놓기: 유한 간식만 하나 되돌리고, 무료 먹이를 넣었다 돌려도 수량이 늘지 않는다', () => {
    const d = fresh();
    stash(d, 'strawberry', T0);
    expect(returnPouch(d, T0)).toBe('strawberry');
    expect(countOf(pantryOf(d.care!), 'strawberry')).toBe(1);
    stash(d, 'peanut', T0);
    expect(returnPouch(d, T0)).toBe('peanut');
    expect(pantryOf(d.care!).stock).toEqual({ strawberry: 1 });
    expect(returnPouch(d, T0)).toBeUndefined();
  });
  it('목표 간식은 학습일마다 한 번, 딸기와 사과를 번갈아 준다', () => {
    const d = fresh();
    expect(grantGoalSnack(d, '2026-06-10', T0)?.id).toBe('strawberry');
    expect(grantGoalSnack(d, '2026-06-10', T0)).toBeUndefined();
    expect(grantGoalSnack(d, '2026-06-11', T0)?.id).toBe('apple');
    expect(grantGoalSnack(d, '2026-06-12', T0)?.id).toBe('strawberry');
    expect(pantryOf(d.care!).stock).toEqual({ strawberry: 3, apple: 1 });
  });
  it('불러온 값은 다듬는다: 모르는 먹이, 음수, 무료 먹이의 수량은 버린다', () => {
    expect(cleanPantry({ stock: { strawberry: 2.9, walnut: -1, acorn: 50, dragonfruit: 3, apple: 1e9 }, pouch: 'pizza', goalN: 2 })).toEqual({ stock: { strawberry: 2, apple: 99 }, goalN: 2 });
    expect(cleanPantry(null)).toBeUndefined();
  });
  it('백업을 합칠 때 수량을 더하지 않는다: 더 늦게 바뀐 쪽의 저장고를 쓴다', () => {
    const d = fresh();
    ensureCare(d, T0).changedAt = T0;
    d.care!.met = true; // 이 기기에서 실제로 돌본 적이 있다(돌본 적 없는 새 기기는 백업의 저장고를 그대로 받는다: test/restore.test.ts)
    pantryOf(d.care!).stock = { strawberry: 2 };
    mergeCare(d, { ...JSON.parse(JSON.stringify(d.care)), changedAt: T0 - 1000, pantry: { stock: { strawberry: 9 } } }, T0 + 10);
    expect(pantryOf(d.care!).stock).toEqual({ strawberry: 2 });
    mergeCare(d, { ...JSON.parse(JSON.stringify(d.care)), changedAt: T0 + 5, pantry: { stock: { strawberry: 1 }, pouch: 'apple' } }, T0 + 10);
    expect(pantryOf(d.care!)).toEqual({ stock: { strawberry: 1 }, pouch: 'apple' });
  });
  it('산책 도장: 학습일마다 하나, 세 날마다 호두 → 블루베리 → 당근 → 밤을 차례로 준다', () => {
    const d = fresh();
    const got: (string | undefined)[] = [];
    for (let i = 1; i <= 13; i++) {
      const day = '2026-06-' + String(i).padStart(2, '0');
      got.push(walkStamp(d, day, T0)?.id);
      expect(walkStamp(d, day, T0)).toBeUndefined(); // 같은 학습일에는 한 번만
    }
    expect(got.map((x) => x || '-').join(' ')).toBe('- - walnut - - blueberry - - carrot - - chestnut -');
    const p = pantryOf(d.care!);
    expect(p.stock).toEqual({ strawberry: 1, walnut: 1, blueberry: 1, carrot: 1, chestnut: 1 });
    expect(walkState(p)).toEqual({ stamps: 1, next: 'walnut' }); // 다섯 번째 바구니는 다시 호두
  });
  it('산책 도장은 목표 간식과 따로 돈다. 상한 99개에는 볼에 넣어 둔 것도 센다', () => {
    const d = fresh();
    expect(grantGoalSnack(d, '2026-06-10', T0)?.id).toBe('strawberry');
    walkStamp(d, '2026-06-10', T0);
    expect(walkState(pantryOf(d.care!))).toEqual({ stamps: 1, next: 'walnut' });
    const p = pantryOf(d.care!);
    p.stock.strawberry = 99;
    stash(d, 'strawberry', T0);
    expect(grantGoalSnack(d, '2026-06-12', T0)).toEqual({ id: 'apple', added: true });
    const full = grantGoalSnack(d, '2026-06-13', T0)!;
    expect(full).toEqual({ id: 'strawberry', added: false }); // 볼의 한 개까지 99라 더 담지 못한다
    expect(p.stock.strawberry).toBe(98);
    expect(snackLine(full, '오늘의 목표 선물로')).toBe('딸기가 99개라 더 담을 수 없어요.');
    expect(snackLine({ id: 'walnut', added: true }, '산책길에서')).toBe('산책길에서 호두 1개를 받았어요.');
  });
  it('산책 장면: 바구니가 열린 그때의 친구와 간식을 적어 두고, 담기는 수량을 바꾸지 않는다', () => {
    const d = fresh();
    walkStamp(d, '2026-06-01', T0, 'friend.cat');
    expect(pantryOf(d.care!).walkShow).toBeUndefined();
    walkStamp(d, '2026-06-02', T0, 'friend.cat');
    walkStamp(d, '2026-06-03', T0, 'friend.hedge');
    const p = pantryOf(d.care!);
    expect(p.walkShow).toEqual({ food: 'walnut', added: true, friend: 'friend.hedge' });
    expect(basketsOf(p)).toBe(1);
    const before = JSON.stringify(p.stock);
    expect(walkSeen(d, T0)).toBe(true);
    expect(walkSeen(d, T0)).toBe(false);
    expect(JSON.stringify(p.stock)).toBe(before);
    expect(p.walkShow).toBeUndefined();
  });
  it('이름 뒤의 조사는 받침에 맞춘다', () => {
    expect(snackLine({ id: 'chestnut', added: false }, '')).toBe('밤이 99개라 더 담을 수 없어요.');
    expect(snackLine({ id: 'walnut', added: false }, '')).toBe('호두가 99개라 더 담을 수 없어요.');
    expect([josa('작은 그림책', '과', '와'), josa('애착인형', '을', '를'), josa('당근', '은', '는'), josa('사과 조각', '이', '가')]).toEqual(['작은 그림책과', '애착인형을', '당근은', '사과 조각이']);
  });
});

