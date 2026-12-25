import { namedFriend } from "../src/core/shop";
import { bondLevel } from "../src/core/care";
import { describe, expect, it } from 'vitest';
import manifest from '../assets/shop/manifest.json';
import motion from '../assets/mascot/motion.json';
import sprites from '../assets/mascot/manifest.json';
import { awardStudy } from '../src/core/acorns';
import { CATEGORIES, DEFAULT_LOOK, kindOf, mergeShop, emptyShop, normalizeShop, owns, priceOf, purchaseAndEquip, quote, visibleItems, type Look, type ShopCatalog } from '../src/core/shop';
import { emptyData, exportBackup, inspectBackup, MemoryKV, mergeBackup, PREFIX, Store } from '../src/core/store';

const catalog = manifest as unknown as ShopCatalog;
const look = (over: Partial<Look> = {}): Look => ({ ...DEFAULT_LOOK, ...over });
const rich = (n: number) => {
  const d = emptyData();
  d.acorns.total = n;
  return d;
};

describe('꾸미기 상점 카탈로그', () => {
  it('아이템마다 고유 ID·가격·이름·활성화 여부가 있고, 카테고리 기본값은 무료다', () => {
    const ids = catalog.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of catalog.items) {
      expect(['theme', 'lamp', 'prop', 'friend', 'effect']).toContain(i.category);
      expect(i.id.startsWith(i.category + '.')).toBe(true);
      expect(typeof i.name === 'string' && i.name.length > 0).toBe(true);
      expect(Number.isInteger(i.price) && i.price >= 0).toBe(true);
      expect(typeof i.enabled).toBe('boolean');
    }
    for (const c of CATEGORIES) expect(catalog.items.find((i) => i.id === catalog.defaults[c])).toMatchObject({ category: kindOf(c), price: 0, enabled: true });
    expect(catalog.defaults).toEqual(DEFAULT_LOOK);
  });
  it('요청한 아이템이 모두 있고, 도토리 왕은 자료는 남기되 기본으로 꺼져 있다', () => {
    const names = (c: any) => visibleItems(catalog, c).map((i) => i.name);
    expect(names('theme')).toEqual(['달빛 서재', '벚꽃 서재', '햇살 도서관', '단풍 호숫가', '크리스마스 이브', '매화 사랑방', '수국 빗소리', '장미 저택', '연못에 뜬 달', '마법사의 다락방', '산호빛 서재', '비 오는 한강', '딸기 피크닉']);
    const props = ['비우기', '보랏빛 홍차', '딸기 케이크', '도토리 바구니', '탁상시계', '데이지 화분', '스노우볼', '꼬마 트리', '색동 복주머니', '매화 백자', '삼색 경단', '행운 고양이', '장미 찻잔', '비밀 일기', '비취 다관', '연꽃등', '초승달 물약', '은하 수정구', '진주조개', '황동 잠수모', '한강 라면', '바나나우유'];
    expect(names('propL')).toEqual(props);
    expect(names('propR')).toEqual(props);
    expect(names('friend')).toEqual(['친구 없음', '모찌', '밤송이', '몽실이', '까망이', '누렁이', '솜솜이']);
    expect(names('effect')).toEqual(['효과 없음', '반짝반짝', '사랑둥이', '꽃비', '반딧불이', '포근한 눈']);
    expect(catalog.items.find((i) => i.id === 'effect.crown')).toMatchObject({ enabled: false });
    expect(visibleItems(catalog, 'effect', { 'effect.crown': true }).map((i) => i.id)).toContain('effect.crown');
  });
  it('자리 보정 자료가 실제 스프라이트 9종의 프레임 수와 맞는다', () => {
    for (const [name, def] of Object.entries(sprites as Record<string, { frames: number; contact?: number[] }>)) {
      // 돌봄 모션(v0.6.2)은 공통 접지점 하나로 놓는다. 머리 좌표가 없어 왕관·얼룩을 붙이지 않는다.
      if (def.contact) {
        expect((motion.anchors as any)[name], name).toBeUndefined();
        continue;
      }
      expect((motion.offset as any)[name], name).toHaveLength(def.frames);
      expect((motion.anchors as any)[name], name).toHaveLength(def.frames);
    }
    // 점프·목표 달성·보상은 원래 동작을 유지한다(보정 없음)
    for (const keep of ['correct', 'complete', 'reward']) expect((motion.offset as any)[keep].every(([x, y]: number[]) => x === 0 && y === 0)).toBe(true);
    expect(Math.max(...motion.offset.wrong.map(([x]) => Math.abs(x)))).toBe(15);
    expect(Math.max(...motion.offset.reading.map(([x]) => Math.abs(x)))).toBe(10);
    expect(Math.max(...motion.offset.idle.map(([x]) => Math.abs(x)))).toBe(8);
  });
});

describe('구매와 장착', () => {
  it('미리보기(값 계산)는 아무것도 바꾸지 않는다', () => {
    const d = rich(100);
    const before = JSON.stringify(d);
    const q = quote(d.shop, d.acorns.total, catalog, look({ friend: 'friend.lamb', effect: 'effect.love' }));
    expect(q).toMatchObject({ cost: 90, same: false, short: 0 });
    expect(q.buy.map((i) => i.id)).toEqual(['friend.lamb', 'effect.love']);
    expect(JSON.stringify(d)).toBe(before);
  });
  it('구매를 확정하면 한 번만 차감하고, 소유·장착·구매 기록을 남긴다', () => {
    const d = rich(100);
    const pick = look({ friend: 'friend.lamb', effect: 'effect.love' });
    expect(purchaseAndEquip(d, catalog, pick, 't1')).toEqual({ ok: true, cost: 90, bought: ['friend.lamb', 'effect.love'] });
    expect(d.acorns.total).toBe(10);
    expect(d.shop.equipped).toEqual(pick);
    expect(d.shop.purchases).toEqual([{ at: 't1', items: ['friend.lamb', 'effect.love'], cost: 90 }]);
    // 연속 터치로 같은 요청이 다시 와도 더 차감하지 않는다
    for (let i = 0; i < 5; i++) expect(purchaseAndEquip(d, catalog, pick, 't2')).toMatchObject({ ok: true, cost: 0 });
    expect(d.acorns.total).toBe(10);
    expect(d.shop.owned).toEqual(['friend.lamb', 'effect.love']);
    expect(d.shop.purchases).toHaveLength(1);
  });
  it('잔액이 모자라면 아무것도 바꾸지 않는다(일부만 사지도 않는다)', () => {
    const d = rich(70);
    const before = JSON.stringify(d);
    const r = purchaseAndEquip(d, catalog, look({ friend: 'friend.lamb', effect: 'effect.love' }), 't');
    expect(r).toEqual({ ok: false, reason: '도토리가 20알 모자라요.' });
    expect(JSON.stringify(d)).toBe(before);
  });
  it('이미 가진 아이템과 기본 아이템은 무료로 다시 쓴다', () => {
    const d = rich(60);
    purchaseAndEquip(d, catalog, look({ friend: 'friend.bunny' }), 't1');
    expect(d.acorns.total).toBe(0);
    expect(purchaseAndEquip(d, catalog, look({ friend: 'friend.hedge', effect: 'effect.sparkle' }), 't2')).toMatchObject({ ok: true, cost: 0 });
    expect(purchaseAndEquip(d, catalog, look({ friend: 'friend.bunny' }), 't3')).toMatchObject({ ok: true, cost: 0 });
    expect(d.acorns.total).toBe(0);
    expect(d.shop.equipped.friend).toBe('friend.bunny');
    expect(priceOf(d.shop, catalog.items.find((i) => i.id === 'friend.bunny')!)).toBe(0);
  });
  it('카테고리마다 하나씩 동시에 장착한다', () => {
    const d = rich(500);
    const pick = look({ theme: 'theme.spring', friend: 'friend.cat', effect: 'effect.firefly' });
    expect(purchaseAndEquip(d, catalog, pick, 't')).toMatchObject({ ok: true, cost: 120 + 80 + 60 });
    expect(d.shop.equipped).toEqual(pick);
  });
  it('꺼진 아이템·없는 아이템·카테고리가 맞지 않는 아이템은 살 수 없다', () => {
    const d = rich(500);
    const before = JSON.stringify(d);
    for (const bad of [look({ effect: 'effect.crown' }), look({ effect: 'effect.nope' }), look({ effect: 'friend.cat' })]) expect(purchaseAndEquip(d, catalog, bad, 't').ok).toBe(false);
    expect(JSON.stringify(d)).toBe(before);
    // 기능 플래그로 켜면 살 수 있다
    expect(purchaseAndEquip(d, catalog, look({ effect: 'effect.crown' }), 't', { 'effect.crown': true })).toMatchObject({ ok: true, cost: 80 });
  });
  it('학습으로 받은 도토리와 이어진다(체험용 지급 없음)', () => {
    const d = emptyData();
    expect(d.acorns.total).toBe(0);
    expect(quote(d.shop, d.acorns.total, catalog, look({ effect: 'effect.love' })).short).toBe(30);
    for (let i = 0; i < 30; i++) awardStudy(d, '2026-12-23');
    expect(purchaseAndEquip(d, catalog, look({ effect: 'effect.love' }), 't')).toMatchObject({ ok: true, cost: 30 });
    expect(d.acorns.total).toBe(0);
  });
});

describe('저장·백업·기존 사용자', () => {
  it('구매 기록·보유·장착 상태가 재실행 뒤에도 남는다', async () => {
    const kv = { device: new MemoryKV(), save: new MemoryKV() };
    const st = new Store(kv);
    await st.init();
    st.data.acorns.total = 200;
    purchaseAndEquip(st.data, catalog, look({ theme: 'theme.spring', friend: 'friend.lamb' }), 't1');
    await st.chooseStorage('device');
    const next = new Store(kv);
    await next.init();
    expect(next.data.acorns.total).toBe(20);
    expect(next.data.shop).toEqual(st.data.shop);
  });
  it('상점이 없던 버전의 자료: 학습 자료와 도토리는 그대로, 상점은 기본 상태로 시작한다', async () => {
    const kv = { device: new MemoryKV(), save: new MemoryKV() };
    await kv.device.set('englisu:where', 'device');
    await kv.device.set(PREFIX + 'core', JSON.stringify({ formatVersion: 1, sentences: [{ id: 's', en: 'He left.', link: 'none', work: 'A', savedAt: 'x' }], cards: [], baselines: [], acorns: { total: 42, bonuses: ['diag-first'], migrated: true } }));
    await kv.device.set(PREFIX + 'settings', JSON.stringify({ settings: { studyTheme: 'treehouse', dailyNew: 4 } }));
    const st = new Store(kv);
    await st.init();
    expect(st.data.sentences).toHaveLength(1);
    expect(st.data.acorns.total).toBe(42);
    expect(st.data.settings.dailyNew).toBe(4);
    expect(normalizeShop(st.data.shop, catalog)).toEqual(emptyShop());
  });
  it('카탈로그에서 사라지거나 꺼진 아이템을 장착하고 있으면 기본값으로 돌리되, 소유 기록은 지우지 않는다', () => {
    const s = normalizeShop({ owned: ['effect.crown', 'effect.butterfly', 'friend.cat', 'friend.cat'], equipped: { theme: 'theme.gone', friend: 'friend.cat', effect: 'effect.crown' } as any, purchases: [] }, catalog);
    // 소품 자리가 없던 이전 저장은 양쪽 비움으로 시작한다
    expect(s.equipped).toEqual({ theme: 'theme.moon', lamp: 'lamp.auto', propL: 'prop.none', propR: 'prop.none', friend: 'friend.cat', effect: 'effect.none' });
    expect(s.owned).toEqual(['effect.crown', 'effect.butterfly', 'friend.cat']);
    // 가지지 않은 유료 아이템을 장착한 상태(손상된 자료)는 받아들이지 않는다
    expect(normalizeShop({ owned: [], equipped: look({ theme: 'theme.spring' }), purchases: [] }, catalog).equipped.theme).toBe('theme.moon');
    expect(owns(s, catalog.items.find((i) => i.id === 'friend.hedge')!)).toBe(true);
  });
  it('백업·복원에 포함되고, 두 번 복원해도 도토리나 구매 기록이 늘지 않는다', () => {
    const d = rich(200);
    purchaseAndEquip(d, catalog, look({ friend: 'friend.cat', effect: 'effect.petal' }), 't1');
    const text = exportBackup(d, 'x');
    const target = emptyData();
    target.acorns.migrated = true;
    const r = inspectBackup(text, target);
    expect(r.ok).toBe(true);
    mergeBackup(target, r.file!);
    mergeBackup(target, r.file!);
    expect(target.acorns.total).toBe(70);
    expect(target.shop.owned.sort()).toEqual(['effect.petal', 'friend.cat']);
    expect(target.shop.purchases).toHaveLength(1);
    expect(target.shop.equipped).toEqual(look({ friend: 'friend.cat', effect: 'effect.petal' }));
    // 복원한 기기에서 다시 사려 해도 값이 0이다
    expect(quote(target.shop, target.acorns.total, catalog, look({ friend: 'friend.cat' })).cost).toBe(0);
  });
  it('상점 자료가 없는 이전 백업도 복원된다', () => {
    const file = JSON.parse(exportBackup(rich(5), 'x'));
    delete file.data.shop;
    const target = emptyData();
    target.acorns.migrated = true;
    const r = inspectBackup(JSON.stringify(file), target);
    expect(r.ok).toBe(true);
    mergeBackup(target, r.file!);
    expect(target.shop).toEqual(emptyShop());
  });
});

describe('0.7.0 소품과 신규 서재', () => {
  const tea = catalog.items.find((i) => i.id === 'prop.tea')!;
  it('같은 소품을 양쪽에 놓아도 한 번만 사고, 한 번 산 소품은 양쪽에서 무료다', () => {
    const d = rich(100);
    const q = quote(d.shop, 100, catalog, look({ propL: 'prop.tea', propR: 'prop.tea' }));
    expect(q.buy.map((i) => i.id)).toEqual(['prop.tea']);
    expect(q.cost).toBe(tea.price);
    expect(purchaseAndEquip(d, catalog, look({ propL: 'prop.tea', propR: 'prop.tea' }), 't1')).toMatchObject({ ok: true, cost: tea.price });
    expect(d.acorns.total).toBe(100 - tea.price);
    expect(d.shop.owned).toEqual(['prop.tea']);
    // 왼쪽만 비우고 오른쪽은 그대로: 무료
    expect(purchaseAndEquip(d, catalog, look({ propL: 'prop.none', propR: 'prop.tea' }), 't2')).toMatchObject({ ok: true, cost: 0 });
    expect(d.shop.equipped).toMatchObject({ propL: 'prop.none', propR: 'prop.tea' });
    // 반대쪽으로 옮겨도 무료
    expect(quote(d.shop, d.acorns.total, catalog, look({ propL: 'prop.tea', propR: 'prop.none' })).cost).toBe(0);
    expect(d.acorns.total).toBe(100 - tea.price);
  });
  it('좌우는 따로 장착·해제하고, 소품이 아닌 아이템을 소품 자리에 놓을 수 없다', () => {
    const d = rich(200);
    purchaseAndEquip(d, catalog, look({ propL: 'prop.clock', propR: 'prop.cake' }), 't');
    expect(d.shop.equipped).toMatchObject({ propL: 'prop.clock', propR: 'prop.cake' });
    expect(quote(d.shop, 200, catalog, look({ propL: 'friend.hedge' })).invalid).toBeTruthy();
    expect(normalizeShop({ ...d.shop, equipped: { ...d.shop.equipped, propR: 'theme.spring' } }, catalog).equipped.propR).toBe('prop.none');
  });
  it('잔액이 모자라면 아무것도 바뀌지 않는다', () => {
    const d = rich(10);
    const r = purchaseAndEquip(d, catalog, look({ theme: 'theme.xmas', propL: 'prop.tree' }), 't');
    expect(r.ok).toBe(false);
    expect(d.acorns.total).toBe(10);
    expect(d.shop).toEqual(emptyShop());
  });
  it('0.6.x 의 저장(소품 자리 없음)을 읽어도 소유·장착·잔액이 그대로다', async () => {
    const kv = new MemoryKV();
    const old = emptyData();
    old.acorns = { total: 77, bonuses: ['diag-first'], migrated: true };
    old.shop = { owned: ['theme.spring', 'friend.cat', 'effect.love'], equipped: { theme: 'theme.spring', friend: 'friend.cat', effect: 'effect.love' } as any, purchases: [{ at: 'a', items: ['theme.spring'], cost: 120 }] };
    await kv.set(PREFIX + 'core', JSON.stringify({ formatVersion: old.formatVersion, sentences: [], cards: [], baselines: [], acorns: old.acorns, shop: old.shop }));
    await kv.set('englisu:where', 'device');
    const st = new Store({ device: kv, save: new MemoryKV() });
    await st.init();
    const s = normalizeShop(st.data.shop, catalog);
    expect(st.data.acorns.total).toBe(77);
    expect(s.owned).toEqual(['theme.spring', 'friend.cat', 'effect.love']);
    expect(s.equipped).toEqual({ theme: 'theme.spring', lamp: 'lamp.auto', propL: 'prop.none', propR: 'prop.none', friend: 'friend.cat', effect: 'effect.love' });
    expect(s.purchases).toHaveLength(1);
  });
  it('백업을 합칠 때 이전 형식의 장착 상태에 소품 자리를 채운다', () => {
    const cur = emptyShop();
    mergeShop(cur, { owned: ['friend.cat'], equipped: { theme: 'theme.moon', friend: 'friend.cat', effect: 'effect.none' } as any, purchases: [] });
    expect(cur.equipped).toEqual({ theme: 'theme.moon', lamp: 'lamp.auto', propL: 'prop.none', propR: 'prop.none', friend: 'friend.cat', effect: 'effect.none' });
  });
  it('서재마다 조명·왼쪽 소품·잉수·친구·오른쪽 소품의 자리가 겹치지 않는다(960×640 기준)', () => {
    const L = catalog.layout;
    const themes = catalog.items.filter((i) => i.category === 'theme');
    const lamps = catalog.items.filter((i) => i.category === 'lamp' && i.asset);
    expect(themes).toHaveLength(13); // 딸기 피크닉 포함
    expect(lamps).toHaveLength(12);
    for (const t of themes) {
      const R = t.room!;
      expect(catalog.items.find((i) => i.id === t.lamp)?.category).toBe('lamp');
      // 어떤 조명을 어느 서재에 놓아도: 조명 상자의 오른쪽 끝 < 왼쪽 소품 상자의 왼쪽 끝
      const leftBox = [R.left[0] - R.left[1] / 2, R.left[0] + R.left[1] / 2];
      for (const lamp of lamps) {
        const lampRight = R.lampX + (lamp.shift || 0) + L.lamp!.width / 2;
        expect(lampRight, `${t.id}+${lamp.id}`).toBeLessThanOrEqual(leftBox[0] + 1);
        expect(R.lampX + (lamp.shift || 0) - L.lamp!.width / 2).toBeGreaterThanOrEqual(0);
        expect(R.floor - lamp.height!).toBeGreaterThan(0);
      }
      // 왼쪽 소품 상자 < 잉수의 몸(그림 상자 안쪽 20%부터) · 친구가 있을 때의 오른쪽 소품
      const mascotBody = ((L.crowded!.mascotLeft + L.mascot.width * 0.2) / 100) * 960;
      expect(leftBox[1]).toBeLessThanOrEqual(mascotBody);
      const friendRight = ((L.crowded!.friendLeft + L.friend.width) / 100) * 960;
      expect(R.right[0] - R.right[1] / 2, t.id).toBeGreaterThanOrEqual(friendRight - 4);
      expect(R.right[0] + R.right[1] / 2).toBeLessThanOrEqual(960);
      expect(R.floor).toBeGreaterThan(450);
    }
  });
});

describe('1.1.0 조명 슬롯과 세계 서재', () => {
  const lamp = (id: string) => catalog.items.find((i) => i.id === id)!;
  it('신규 서재 7종은 120알, 기존 서재의 값과 ID 는 그대로다', () => {
    const price = Object.fromEntries(catalog.items.filter((i) => i.category === 'theme').map((i) => [i.id, i.price]));
    expect(price).toEqual({ 'theme.moon': 0, 'theme.spring': 120, 'theme.day': 120, 'theme.fall': 120, 'theme.xmas': 150, 'theme.hanok': 120, 'theme.ajisai': 120, 'theme.rose': 120, 'theme.lotus': 120, 'theme.astral': 120, 'theme.coral': 120, 'theme.seoul': 120, 'theme.picnic': 120 });
    expect(catalog.items.filter((i) => i.id === 'prop.tree')).toHaveLength(1); // 트리는 중복 등록하지 않는다
  });
  it('기존 서재 보유자는 그 조명을 따로 옮길 것 없이 가진다. 달빛 서재의 조명은 누구나 가진다', () => {
    const d = rich(0);
    d.shop.owned = ['theme.spring', 'theme.xmas'];
    expect(owns(d.shop, lamp('lamp.moon'))).toBe(true);
    expect(owns(d.shop, lamp('lamp.spring'))).toBe(true);
    expect(owns(d.shop, lamp('lamp.xmas'))).toBe(true);
    expect(owns(d.shop, lamp('lamp.day'))).toBe(false);
    expect(d.shop.owned).toEqual(['theme.spring', 'theme.xmas']); // 보유 목록을 바꾸지 않는다
  });
  it('보유한 조명은 다른 서재에서도 쓰고, 조명 빼기·기본 조명으로 되돌리기는 무료다', () => {
    const d = rich(0);
    d.shop.owned = ['theme.spring'];
    for (const l of ['lamp.spring', 'lamp.none', 'lamp.auto', 'lamp.moon']) {
      expect(purchaseAndEquip(d, catalog, look({ theme: 'theme.moon', lamp: l }), 'x')).toMatchObject({ ok: true, cost: 0 });
      expect(d.shop.equipped.lamp).toBe(l);
    }
    expect(d.acorns.total).toBe(0);
  });
  it('가지지 않은 서재의 조명은 쓸 수 없지만, 같은 조합에서 그 서재를 사면 함께 열린다(조명 값은 없음)', () => {
    const d = rich(120);
    const q = quote(d.shop, 120, catalog, look({ lamp: 'lamp.rose' }));
    expect(q.invalid).toMatch(/장미 저택/);
    expect(purchaseAndEquip(d, catalog, look({ lamp: 'lamp.rose' }), 'x').ok).toBe(false);
    const both = quote(d.shop, 120, catalog, look({ theme: 'theme.rose', lamp: 'lamp.rose' }));
    expect([both.invalid, both.cost, both.buy.map((i) => i.id)]).toEqual([undefined, 120, ['theme.rose']]);
    expect(purchaseAndEquip(d, catalog, look({ theme: 'theme.rose', lamp: 'lamp.rose' }), 'x')).toMatchObject({ ok: true, cost: 120 });
    expect(d.shop.owned).toEqual(['theme.rose']);
    expect(owns(d.shop, lamp('lamp.rose'))).toBe(true);
    // 산 뒤에는 달빛 서재에서도 장미등을 쓴다
    expect(purchaseAndEquip(d, catalog, look({ theme: 'theme.moon', lamp: 'lamp.rose' }), 'x')).toMatchObject({ ok: true, cost: 0 });
  });
  it('조명은 좌우 소품과 독립이다: 조명을 바꿔도 소품이 그대로고, 소품을 바꿔도 조명이 그대로다', () => {
    const d = rich(100);
    purchaseAndEquip(d, catalog, look({ lamp: 'lamp.none', propL: 'prop.tea', propR: 'prop.cake' }), 'x');
    purchaseAndEquip(d, catalog, { ...d.shop.equipped, lamp: 'lamp.moon' }, 'x');
    expect(d.shop.equipped).toMatchObject({ lamp: 'lamp.moon', propL: 'prop.tea', propR: 'prop.cake' });
    purchaseAndEquip(d, catalog, { ...d.shop.equipped, propL: 'prop.none' }, 'x');
    expect(d.shop.equipped).toMatchObject({ lamp: 'lamp.moon', propL: 'prop.none', propR: 'prop.cake' });
  });
  it('조명 단독 판매(추후): 값이 붙은 조명은 서재 없이도 살 수 있다', () => {
    const special: ShopCatalog = { ...catalog, items: catalog.items.map((i) => (i.id === 'lamp.rose' ? { ...i, price: 40 } : i)) };
    const d = rich(50);
    const q = quote(d.shop, 50, special, look({ lamp: 'lamp.rose' }));
    expect([q.invalid, q.cost]).toEqual([undefined, 40]);
    purchaseAndEquip(d, special, look({ lamp: 'lamp.rose' }), 'x');
    expect(d.shop.owned).toEqual(['lamp.rose']);
    expect(d.acorns.total).toBe(10);
  });
  it('1.0.0 의 저장(조명 자리 없음)은 기본 조명으로 읽고, 가지지 않은 조명 ID 는 기본으로 되돌린다', () => {
    const old = { owned: ['theme.spring', 'prop.tea'], equipped: { theme: 'theme.spring', propL: 'prop.tea', propR: 'prop.none', friend: 'friend.hedge', effect: 'effect.none' } as any, purchases: [{ at: 'a', items: ['theme.spring'], cost: 120 }] };
    const s = normalizeShop(old, catalog);
    expect(s.equipped).toEqual({ theme: 'theme.spring', lamp: 'lamp.auto', propL: 'prop.tea', propR: 'prop.none', friend: 'friend.hedge', effect: 'effect.none' });
    expect(s.owned).toEqual(['theme.spring', 'prop.tea']);
    expect(s.purchases).toHaveLength(1);
    expect(normalizeShop({ ...old, equipped: { ...s.equipped, lamp: 'lamp.coral' } }, catalog).equipped.lamp).toBe('lamp.auto');
    expect(normalizeShop({ ...old, equipped: { ...s.equipped, lamp: 'lamp.spring' } }, catalog).equipped.lamp).toBe('lamp.spring');
    // 후광 끄기와 치운 장식은 그대로 읽는다
    expect(normalizeShop({ ...old, glow: false, decorOff: ['theme.xmas'] }, catalog)).toMatchObject({ glow: false, decorOff: ['theme.xmas'] });
  });
});

it('친구 별명은 보유, 구매 기록, 가격과 장착 ID를 바꾸지 않는다', () => {
  const d = rich(200);
  const pick = look({ friend: 'friend.lamb' });
  purchaseAndEquip(d, catalog, pick, 't1');
  const before = JSON.stringify(d.shop);
  const items = catalog.items.map(i => namedFriend(i, { 'friend.lamb': ' 클로쨩 ' }));
  expect(items.find(i => i.id === pick.friend)?.name).toBe('클로쨩');
  expect(quote(d.shop, d.acorns.total, { ...catalog, items }, pick).buy).toEqual([]);
  expect(JSON.stringify(d.shop)).toBe(before);
  expect(catalog.items.find(i => i.id === pick.friend)?.name).toBe('몽실이');
});
it('친밀도 5단계는 직접 설정한 호칭만 사용한다', () => {
  expect(bondLevel(700, ' 하늘 ').name).toBe('하늘 바라기');
  expect(bondLevel(700, ' ').name).toBe('세상에서 제일 친한 사이');
  expect(bondLevel(699, '하늘')).toEqual(bondLevel(699));
  expect(bondLevel(1200, '하늘').name).toBe('평생 가족');
});
