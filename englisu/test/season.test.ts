import { describe, expect, it } from 'vitest';
import manifest from '../assets/shop/manifest.json';
import { awardStudy } from '../src/core/acorns';
import { grant, isRpSentence, snowProgress, winterCardDone, winterVisit, winterYears } from '../src/core/rewards';
import { activeSeasons, freeToday } from '../src/core/season';
import { DEFAULT_LOOK, emptyShop, mergeShop, normalizeShop, owns, purchaseAndEquip, quote, usable, type Look, type ShopCatalog } from '../src/core/shop';
import { emptyData, exportBackup, inspectBackup, mergeBackup } from '../src/core/store';
import type { Sentence } from '../src/core/types';

const catalog = manifest as unknown as ShopCatalog;
const look = (over: Partial<Look> = {}): Look => ({ ...DEFAULT_LOOK, ...over });
const rich = (n: number) => {
  const d = emptyData();
  d.acorns.total = n;
  d.acorns.migrated = true;
  return d;
};
const xmas = catalog.items.find((i) => i.id === 'theme.xmas')!;
const free = (d: string) => freeToday(d);
const keys = (d: string) => Object.fromEntries([...free(d)].map(([id, s]) => [id, s.key]));
const equip = (data: ReturnType<typeof rich>, pick: Look, day: string, extra = {}) => purchaseAndEquip(data, catalog, pick, day, { free: free(day), seasonKeys: keys(day), ...extra });
const RP: Sentence = { id: 's1', en: 'It hit me.', link: 'none', work: 'A', savedAt: 'x', src: 'chat' };

describe('계절 달력', () => {
  it('12/17 유료 → 12/18 무료 → 12/25 · 12/31 · 1/1 무료 → 1/2 종료. 1월 1일도 시작 연도의 겨울이다', () => {
    const on = (d: string) => activeSeasons(d).map((s) => s.key).join();
    expect(on('2026-12-17')).toBe('');
    expect(on('2026-12-18')).toBe('winter-2026');
    expect(on('2026-12-25')).toBe('winter-2026');
    expect(on('2026-12-31')).toBe('winter-2026');
    expect(on('2027-01-01')).toBe('winter-2026');
    expect(on('2027-01-02')).toBe('');
    expect(on('2027-12-18')).toBe('winter-2027');
    expect(activeSeasons('2027-01-01')[0]).toMatchObject({ first: '2026-12-18', last: '2027-01-01', item: 'theme.xmas' });
  });
  it('다른 계절도 양 끝 날짜를 포함하고, 달력의 아이템은 실제 상점에 있다', () => {
    for (const [d, key] of [['2027-03-25', 'spring-2027'], ['2027-04-10', 'spring-2027'], ['2027-07-15', 'summer-2027'], ['2027-07-31', 'summer-2027'], ['2027-10-20', 'fall-2027'], ['2027-11-05', 'fall-2027']]) expect(activeSeasons(d)[0]?.key).toBe(key);
    for (const d of ['2027-03-24', '2027-04-11', '2027-08-01', '2027-11-06']) expect(activeSeasons(d)).toEqual([]);
    for (const d of ['2027-03-25', '2027-07-15', '2027-10-20', '2026-12-18']) for (const id of free(d).keys()) expect(catalog.items.find((i) => i.id === id)?.category).toBe('theme');
    expect(xmas.price).toBe(150);
  });
});

describe('무료 이용과 영구 구매의 구분', () => {
  it('잔액 0알로 겨울 서재를 무료 장착한다. 보유 목록과 구매 기록은 그대로다', () => {
    const d = rich(0);
    const q = quote(d.shop, 0, catalog, look({ theme: 'theme.xmas' }), { free: free('2026-12-24') });
    expect(q).toMatchObject({ cost: 0, short: 0 });
    expect(q.free.map((i) => i.id)).toEqual(['theme.xmas']);
    expect(equip(d, look({ theme: 'theme.xmas' }), '2026-12-24')).toMatchObject({ ok: true, cost: 0, bought: [] });
    expect(d.shop.equipped.theme).toBe('theme.xmas');
    expect(d.shop.owned).toEqual([]);
    expect(d.shop.purchases).toEqual([]);
    expect(owns(d.shop, xmas)).toBe(false);
    expect(usable(d.shop, xmas, free('2026-12-24'))).toBe(true);
    expect(d.shop.season?.revert).toEqual({ item: 'theme.xmas', to: 'theme.moon', key: 'winter-2026' });
  });
  it('무료 서재와 15알 홍차를 함께 고르면 15알만 차감한다', () => {
    const d = rich(20);
    const pick = look({ theme: 'theme.xmas', propL: 'prop.tea' });
    const q = quote(d.shop, 20, catalog, pick, { free: free('2026-12-24') });
    expect([q.free.map((i) => i.id), q.buy.map((i) => i.id), q.cost]).toEqual([['theme.xmas'], ['prop.tea'], 15]);
    equip(d, pick, '2026-12-24');
    expect(d.acorns.total).toBe(5);
    expect(d.shop.owned).toEqual(['prop.tea']);
  });
  it('기간 밖에서는 원래 값이고, 무료 장착이 유료 구매로 자동 전환되지 않는다(확인 중 자정이 지나면 멈춘다)', () => {
    const d = rich(500);
    expect(quote(d.shop, 500, catalog, look({ theme: 'theme.xmas' }), { free: free('2026-12-17') }).cost).toBe(150);
    // 1월 1일에 0알로 확인했는데 확정은 1월 2일 00:00 이후
    const seen = quote(d.shop, 500, catalog, look({ theme: 'theme.xmas' }), { free: free('2027-01-01') }).cost;
    const r = equip(d, look({ theme: 'theme.xmas' }), '2027-01-02', { expectCost: seen });
    expect(r).toMatchObject({ ok: false, stale: true });
    expect(d.acorns.total).toBe(500);
    expect(d.shop).toEqual(emptyShop());
  });
  it('영구 소장은 따로 고를 때만 150알을 내고, 그 뒤에는 기간이 끝나도 장착을 유지한다', () => {
    const d = rich(200);
    equip(d, look({ theme: 'theme.xmas' }), '2026-12-24');
    expect(equip(d, look({ theme: 'theme.xmas' }), '2026-12-24', { keep: ['theme.xmas'], expectCost: 150 })).toMatchObject({ ok: true, cost: 150 });
    expect(d.acorns.total).toBe(50);
    expect(d.shop.season?.revert).toBeUndefined();
    const after = normalizeShop(d.shop, catalog, {}, free('2027-01-02'));
    expect(after.equipped.theme).toBe('theme.xmas');
    expect(after.season?.endedNotice).toBeUndefined();
    // 다시 사려 해도 값이 없다
    expect(quote(after, 50, catalog, look({ theme: 'theme.xmas' }), { free: free('2027-06-01'), keep: ['theme.xmas'] }).cost).toBe(0);
  });
  it('종료 시 이전 영구 서재로 돌아가고 소품·친구는 그대로다. 안내는 한 번만', () => {
    const d = rich(200);
    equip(d, look({ theme: 'theme.spring', propL: 'prop.tea', friend: 'friend.hedge' }), '2026-12-01', { free: free('2026-12-01') });
    expect(d.acorns.total).toBe(200 - 120 - 15);
    equip(d, look({ theme: 'theme.xmas', propL: 'prop.tea', friend: 'friend.hedge' }), '2026-12-24');
    expect(d.shop.season?.revert?.to).toBe('theme.spring');
    // 무료 이용 중 소품만 바꿔도 복귀할 서재를 덮어쓰지 않는다
    equip(d, look({ theme: 'theme.xmas', propL: 'prop.none', propR: 'prop.tea', friend: 'friend.hedge' }), '2026-12-26');
    expect(d.shop.season?.revert?.to).toBe('theme.spring');
    expect(normalizeShop(d.shop, catalog, {}, free('2027-01-01')).equipped.theme).toBe('theme.xmas');
    // 앱이 꺼진 채 해를 넘겨도 다음 실행에서 적용된다
    const after = normalizeShop(d.shop, catalog, {}, free('2027-03-01'));
    expect(after.equipped).toEqual({ theme: 'theme.spring', lamp: 'lamp.auto', propL: 'prop.none', propR: 'prop.tea', friend: 'friend.hedge', effect: 'effect.none' });
    expect(after.season?.endedNotice).toEqual({ name: '크리스마스 이브', to: '벚꽃 서재' });
    expect(after.season?.revert).toBeUndefined();
    delete after.season!.endedNotice;
    expect(normalizeShop(after, catalog, {}, free('2027-03-02')).season?.endedNotice).toBeUndefined();
  });
  it('이전 영구 서재가 없으면 달빛 서재로, 이미 다른 방으로 옮겼다면 덮어쓰지 않는다', () => {
    const d = rich(0);
    equip(d, look({ theme: 'theme.xmas' }), '2026-12-24');
    expect(normalizeShop(d.shop, catalog, {}, free('2027-01-02')).equipped.theme).toBe('theme.moon');
    equip(d, look({ theme: 'theme.moon' }), '2026-12-28');
    expect(d.shop.season?.revert).toBeUndefined();
    const after = normalizeShop(d.shop, catalog, {}, free('2027-01-02'));
    expect(after.equipped.theme).toBe('theme.moon');
    expect(after.season?.endedNotice).toBeUndefined();
  });
  it('백업을 복원하면 임시 이용권은 복원한 날짜로 다시 판정한다', () => {
    const d = rich(0);
    equip(d, look({ theme: 'theme.xmas' }), '2026-12-24');
    const cur = emptyShop();
    mergeShop(cur, JSON.parse(JSON.stringify(d.shop)));
    expect(normalizeShop(cur, catalog, {}, free('2026-12-30')).equipped.theme).toBe('theme.xmas');
    expect(normalizeShop(cur, catalog, {}, free('2027-02-01')).equipped.theme).toBe('theme.moon');
  });
  it('포근한 눈은 값을 내고 살 수 없고, 받기 전에는 잠겨 있다', () => {
    const d = rich(999);
    const snow = catalog.items.find((i) => i.id === 'effect.snow')!;
    expect(owns(d.shop, snow)).toBe(false);
    expect(quote(d.shop, 999, catalog, look({ effect: 'effect.snow' }), { free: free('2026-12-24') }).invalid).toBeTruthy();
    expect(normalizeShop({ ...d.shop, equipped: look({ effect: 'effect.snow' }) }, catalog).equipped.effect).toBe('effect.none');
  });
});

describe('겨울 기념장', () => {
  it('겨울 첫 방문: 미보유자 +10알, 기존 소유자 +30알. 여러 번 열어도 그대로', () => {
    const a = rich(0);
    expect(winterVisit(a, catalog, '2026-12-24').map((u) => u.id)).toEqual(['W01']);
    expect(winterVisit(a, catalog, '2026-12-24')).toEqual([]);
    expect(winterVisit(a, catalog, '2026-12-25')).toEqual([]);
    expect(a.acorns.total).toBe(10);
    const b = rich(0);
    b.shop.owned.push('theme.xmas');
    expect(winterVisit(b, catalog, '2026-12-24').map((u) => u.id)).toEqual(['W01', 'gift']);
    expect(b.acorns.total).toBe(30);
    // 방문 뒤에 산 사람에게는 소급하지 않는다
    a.shop.owned.push('theme.xmas');
    expect(winterVisit(a, catalog, '2026-12-26')).toEqual([]);
    expect(a.acorns.total).toBe(10);
    // 겨울이 아니면 없다
    expect(winterVisit(rich(0), catalog, '2026-12-17')).toEqual([]);
  });
  it('1월 1일은 같은 겨울 키를 쓰고, 다음 12월 18일에는 새 키를 쓴다', () => {
    const d = rich(0);
    winterVisit(d, catalog, '2026-12-24');
    expect(winterVisit(d, catalog, '2027-01-01')).toEqual([]);
    expect(winterVisit(d, catalog, '2027-12-18').map((u) => u.key)).toEqual(['winter-2027:W01']);
    expect(d.acorns.total).toBe(20);
    expect(winterYears(d).W01).toEqual([2026, 2027]);
  });
  it('12/25 · 1/1 한 장 완료는 20알씩 한 번, 12/31 RP 카드는 칭호(도토리 없음)', () => {
    const d = rich(0);
    expect(winterCardDone(d, catalog, '2026-12-24', RP)).toEqual([]);
    expect(winterCardDone(d, catalog, '2026-12-25', RP).map((u) => [u.id, u.acorns])).toEqual([['W02', 20]]);
    expect(winterCardDone(d, catalog, '2026-12-25', RP)).toEqual([]);
    expect(winterCardDone(d, catalog, '2026-12-31', { ...RP, src: 'paste' })).toEqual([]);
    expect(winterCardDone(d, catalog, '2026-12-31', { ...RP, sample: true })).toEqual([]);
    expect(winterCardDone(d, catalog, '2026-12-31', RP).map((u) => [u.id, u.acorns])).toEqual([['W04', 0]]);
    expect(winterCardDone(d, catalog, '2027-01-01', RP).map((u) => [u.id, u.acorns])).toEqual([['W05', 20]]);
    expect(d.acorns.total).toBe(40);
    expect(isRpSentence({ ...RP, src: undefined })).toBe(true); // 출처 기록 이전의 문장
  });
  it('겨울 서재를 쓰며 10장을 풀면 포근한 눈이 영구 해금된다. 다음 겨울에는 연도만 늘고 효과는 하나다', () => {
    const d = rich(0);
    for (let i = 0; i < 12; i++) winterCardDone(d, catalog, '2026-12-26', RP); // 겨울 서재를 쓰지 않으면 세지 않는다
    expect(snowProgress(d, '2026-12-26')).toMatchObject({ done: 0, got: false });
    equip(d, look({ theme: 'theme.xmas' }), '2026-12-26');
    let got: string[] = [];
    for (let i = 0; i < 10; i++) got = winterCardDone(d, catalog, '2026-12-27', RP).map((u) => u.id);
    expect(got).toEqual(['W03']);
    expect(d.shop.owned).toEqual(['effect.snow']);
    expect(normalizeShop({ ...d.shop, equipped: { ...d.shop.equipped, effect: 'effect.snow' } }, catalog, {}, free('2027-06-01')).equipped.effect).toBe('effect.snow');
    for (let i = 0; i < 5; i++) winterCardDone(d, catalog, '2026-12-28', RP);
    equip(d, look({ theme: 'theme.xmas', effect: 'effect.snow' }), '2027-12-20');
    for (let i = 0; i < 10; i++) winterCardDone(d, catalog, '2027-12-20', RP);
    expect(d.shop.owned.filter((x) => x === 'effect.snow')).toHaveLength(1);
    expect(winterYears(d).W03).toEqual([2026, 2027]);
  });
  it('같은 키는 다시 주지 않고, 백업을 여러 번 합쳐도 금액이 늘지 않는다', () => {
    const d = rich(0);
    expect(grant(d, 'winter-2026:W02', 20)).toBe(20);
    expect(grant(d, 'winter-2026:W02', 20)).toBeUndefined();
    awardStudy(d, '2026-12-25');
    const file = inspectBackup(exportBackup(d, 'x'), emptyData()).file!;
    const target = rich(0);
    mergeBackup(target, file);
    mergeBackup(target, file);
    expect(target.acorns.total).toBe(21);
    expect(grant(target, 'winter-2026:W02', 20)).toBeUndefined();
    expect(target.acorns.total).toBe(21);
  });
});

describe('계절 무료 기간의 조명', () => {
  const xlamp = catalog.items.find((i) => i.id === 'lamp.xmas')!;
  it('크리스마스 무료 기간에는 리본등도 함께 쓰고(다른 서재에서도), 값을 내지 않으며 보유 목록에 넣지 않는다', () => {
    const d = rich(0);
    expect(usable(d.shop, xlamp, free('2026-12-24'))).toBe(true);
    expect(usable(d.shop, xlamp, free('2026-12-10'))).toBe(false);
    const q = quote(d.shop, 0, catalog, look({ theme: 'theme.moon', lamp: 'lamp.xmas' }), { free: free('2026-12-24') });
    expect([q.invalid, q.cost]).toEqual([undefined, 0]);
    equip(d, look({ theme: 'theme.moon', lamp: 'lamp.xmas' }), '2026-12-24');
    expect(d.shop.equipped.lamp).toBe('lamp.xmas');
    expect(d.shop.owned).toEqual([]);
    expect(owns(d.shop, xlamp)).toBe(false);
  });
  it('기간이 끝나면 실제 구매 여부에 따른다: 미보유면 기본 조명으로, 영구 구매했으면 그대로', () => {
    const a = rich(0);
    equip(a, look({ theme: 'theme.moon', lamp: 'lamp.xmas', propL: 'prop.none' }), '2026-12-24');
    const after = normalizeShop(a.shop, catalog, {}, free('2027-01-02'));
    expect(after.equipped).toMatchObject({ theme: 'theme.moon', lamp: 'lamp.auto' });
    const b = rich(150);
    equip(b, look({ theme: 'theme.xmas', lamp: 'lamp.xmas' }), '2026-12-24', { keep: ['theme.xmas'], expectCost: 150 });
    expect(owns(b.shop, xlamp)).toBe(true);
    expect(normalizeShop(b.shop, catalog, {}, free('2027-03-01')).equipped).toMatchObject({ theme: 'theme.xmas', lamp: 'lamp.xmas' });
    // 무료 서재 + 그 서재의 조명을 쓰다가 기간이 끝나면 서재와 조명이 함께 원래대로
    const c = rich(0);
    equip(c, look({ theme: 'theme.xmas', lamp: 'lamp.xmas' }), '2026-12-24');
    expect(normalizeShop(c.shop, catalog, {}, free('2027-01-02')).equipped).toMatchObject({ theme: 'theme.moon', lamp: 'lamp.auto' });
  });
});
