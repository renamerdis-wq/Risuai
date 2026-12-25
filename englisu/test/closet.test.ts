import { describe, expect, it } from 'vitest';
import { OUTFITS, claimOutfit, claimableOutfits, outfitProgress, cleanOutfits, emptyShop, hasOutfit, mergeShop, normalizeShop, wearOutfit, wornOutfit } from '../src/core/shop';
import { emptyData, exportBackup, inspectBackup } from '../src/core/store';

describe('옷장', () => {
  it('딸기 소풍은 무료로 한 번 받아 계속 가진다. 꿀벌과 탐정은 조건을 채우기 전에는 받을 수 없다', () => {
    expect(OUTFITS.map((o) => [o.id, o.how])).toEqual([['strawberry', 'free'], ['bee', 'earn'], ['detective', 'earn']]);
    const data = emptyData();
    const before = JSON.stringify([data.acorns, data.shop.owned, data.shop.equipped, data.shop.purchases, data.book]);
    expect(wornOutfit(data.shop)).toBeUndefined();
    expect(claimOutfit(data.shop, 'bee')).toBe(false);
    expect(claimOutfit(data.shop, 'bee', data)).toBe(false);
    expect(claimOutfit(data.shop, 'strawberry')).toBe(true);
    expect(claimOutfit(data.shop, 'strawberry')).toBe(true); // 두 번 눌러도 한 벌
    expect([data.shop.outfits, wornOutfit(data.shop)]).toEqual([['strawberry'], 'strawberry']);
    // 도토리 · 보유 꾸미기 · 장착 · 구매 기록 · 업적은 그대로
    expect(JSON.stringify([data.acorns, data.shop.owned, data.shop.equipped, data.shop.purchases, data.book])).toBe(before);
  });
  it('갈아입어도 보유는 그대로고, 갖지 않은 옷은 입을 수 없다', () => {
    const shop = emptyShop();
    expect(wearOutfit(shop, 'strawberry')).toBe(false);
    claimOutfit(shop, 'strawberry');
    expect(wearOutfit(shop, '')).toBe(true);
    expect([wornOutfit(shop), hasOutfit(shop, 'strawberry')]).toEqual([undefined, true]);
    expect(wearOutfit(shop, 'strawberry')).toBe(true);
    expect(wearOutfit(shop, 'detective')).toBe(false);
    expect(wornOutfit(shop)).toBe('strawberry');
  });
  it('모르는 옷 ID는 저장 자료에서 버리고, 입은 옷이 가진 옷이 아니면 평소 모습으로 본다', () => {
    expect(cleanOutfits(['strawberry', 'bee', 'nope', 3, 'strawberry'])).toEqual(['strawberry', 'bee']);
    expect(cleanOutfits(undefined)).toEqual([]);
    const shop = { ...emptyShop(), outfit: 'bee', outfits: [] };
    expect(wornOutfit(shop)).toBeUndefined();
  });
  it('상점 상태를 다시 정리해도(화면을 열 때마다 하는 일) 옷은 사라지지 않는다', () => {
    const shop = emptyShop();
    claimOutfit(shop, 'strawberry');
    const catalog = { version: 3, defaults: shop.equipped, layout: {} as any, items: [] } as any;
    let again = normalizeShop(shop, catalog);
    expect([again.outfits, again.outfit]).toEqual([['strawberry'], 'strawberry']);
    wearOutfit(again, '');
    again = normalizeShop(again, catalog);
    expect([again.outfits, again.outfit]).toEqual([['strawberry'], '']);
    expect(normalizeShop({ ...emptyShop(), outfits: ['nope'], outfit: 'nope' }, catalog).outfit).toBeUndefined();
  });
  it('꿀벌 옷: 서로 다른 날의 도장 일곱 개(예전 도장 포함). 여섯 개나 같은 날 중복으로는 받을 수 없고, 받은 뒤에는 기록이 줄어도 남는다', () => {
    const data = emptyData();
    data.acorns.goalDays = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-06'];
    expect(outfitProgress(data, 'bee')).toEqual({ n: 6, goal: 7, ready: false });
    expect(claimableOutfits(data)).toEqual(['strawberry']);
    expect(claimOutfit(data.shop, 'bee', data)).toBe(false);
    data.acorns.goalDays.push('2026-12-20'); // 연속이 아니어도 된다
    expect(outfitProgress(data, 'bee').ready).toBe(true);
    expect(claimableOutfits(data)).toEqual(['strawberry', 'bee']);
    const acorns = JSON.stringify(data.acorns);
    expect(claimOutfit(data.shop, 'bee', data)).toBe(true);
    expect(claimOutfit(data.shop, 'bee', data)).toBe(true);
    expect([data.shop.outfits, wornOutfit(data.shop), JSON.stringify(data.acorns) === acorns]).toEqual([['bee'], 'bee', true]);
    data.acorns.goalDays = [];
    expect([hasOutfit(data.shop, 'bee'), wearOutfit(data.shop, 'bee'), claimableOutfits(data)]).toEqual([true, true, ['strawberry']]);
  });
  it('탐정 옷: 사건 하나를 해결했거나 도토리 탐정 배지가 있으면(예전 해결 포함). 다시 풀거나 시즌이 늘어도 조건은 그대로', () => {
    const data = emptyData();
    expect(outfitProgress(data, 'detective').ready).toBe(false);
    data.detective = { solved: { 's1-03': '2026-12-10' }, pos: { 's1-03': 0 } }; // 다시 수사하는 중
    expect(outfitProgress(data, 'detective').ready).toBe(true);
    const badge = emptyData();
    badge.book = { got: { T01: '2026-12-10' }, n: { shop: 0, opens: {}, rpOpens: 0 } };
    expect(outfitProgress(badge, 'detective').ready).toBe(true);
    expect(claimOutfit(badge.shop, 'detective', badge)).toBe(true);
    expect(Object.keys(badge.book.got)).toEqual(['T01']); // 배지 보상을 다시 건드리지 않는다
    // 둘 다 받을 수 있으면 각각 표시된다
    data.acorns.goalDays = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    expect(claimableOutfits(data)).toEqual(['strawberry', 'bee', 'detective']);
  });
  it('백업에 들어가고 복원된다. 합칠 때 옷은 합집합, 입은 옷은 지금 기기에서 고른 적이 없을 때만 따른다', () => {
    const a = emptyData();
    claimOutfit(a.shop, 'strawberry');
    const seen = inspectBackup(exportBackup(a, '2026-12-25T00:00:00.000Z'), emptyData());
    expect(seen.ok).toBe(true);
    const shop = seen.file!.data.shop!;
    expect([shop.outfits, shop.outfit]).toEqual([['strawberry'], 'strawberry']);
    const fresh = emptyShop();
    mergeShop(fresh, shop);
    expect([fresh.outfits, wornOutfit(fresh)]).toEqual([['strawberry'], 'strawberry']);
    const chose = emptyShop();
    chose.outfit = ''; // 이 기기에서 평소 모습을 골랐다
    mergeShop(chose, shop);
    expect([chose.outfits, wornOutfit(chose)]).toEqual([['strawberry'], undefined]);
  });
});
