import { wornOutfit } from '../../core/shop';
import { CONFIG } from '../../core/config';
import { CATEGORIES, CATEGORY_LABEL, namedFriend, itemOf, normalizeShop, owns, priceOf, purchaseAndEquip, quote, usable, visibleItems, type Look, type ShopCategory } from '../../core/shop';
import { dayShort, freeToday } from '../../core/season';
import { noteLook, syncBook } from '../../core/book';
import type { App } from '../app';
import { showUnlocks } from './book';
import { btn, h } from '../dom';
import { acornIcon, itemThumb, studyBanner } from '../mascot';
import { SHOP } from '../mascotAssets';

/** 탭에 쓰는 짧은 이름(좁은 화면에서 다섯 개가 한 줄에 들어가게). 읽어 주는 이름은 CATEGORY_LABEL 을 쓴다. */
const TAB_SHORT: Record<ShopCategory, string> = { theme: '서재', lamp: '조명', propL: '왼쪽 소품', propR: '오른쪽 소품', friend: '친구', effect: '이펙트' };

/** 저장된 상점 상태를 지금 카탈로그에 맞춰 다듬는다(없는·꺼진 아이템 장착 해제 등). */
export function syncShop(app: App): void {
  if (!SHOP) return;
  const data = app.store.data;
  const before = JSON.stringify(data.shop);
  // 계절 무료 기간은 열 때마다 오늘 날짜로 다시 계산한다(앱이 꺼진 사이 기간이 끝났어도 여기서 반영된다).
  data.shop = normalizeShop(data.shop, SHOP, CONFIG.shopFlags, freeToday(app.store.today()));
  if (JSON.stringify(data.shop) !== before && data.shop.season?.endedNotice) void app.save('core');
}

/**
 * 잉수 꾸미기 상점.
 * 고른 조합(pick)은 화면 안에서만 살아 있는 미리보기다. 구매를 확정하기 전에는
 * 도토리도 장착 상태도 바뀌지 않고, 나가면 그대로 버려진다.
 */
export function shop(app: App): HTMLElement {
  const data = app.store.data;
  const catalog = SHOP && { ...SHOP, items: SHOP.items.map(item => namedFriend(item, data.settings.friendNames)) };
  const frame = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header('도토리 상점', { back: true, acorns: true, right: null }), h('main.fade', kids));
  if (!catalog) return frame(h('div.empty', h('p', '이 빌드에는 꾸미기 자료가 들어 있지 않아요.')));
  syncShop(app);
  const flags = CONFIG.shopFlags;
  const st: { pick: Look; tab: ShopCategory; msg?: string; busy?: boolean; ownedOnly?: boolean } = (app.scratch.shop ??= { pick: { ...data.shop.equipped }, tab: 'friend' });
  if (app.scratch.shopPreselect) {
    // 홈의 초대장에서 들어왔다: 그 서재를 미리보기로 골라 둔다(장착은 바꾸지 않는다).
    const want = itemOf(catalog, app.scratch.shopPreselect);
    delete app.scratch.shopPreselect;
    if (want && want.category === 'theme') {
      st.pick = { ...st.pick, theme: want.id };
      st.tab = 'theme';
    }
  }
  // 오늘 무료로 열린 계절 아이템. 값은 그릴 때마다, 그리고 확정하는 순간에 다시 계산한다.
  const free = freeToday(app.store.today());
  const rerender = () => void app.render();
  const q = quote(data.shop, data.acorns.total, catalog, st.pick, { flags, free });
  // 비워 둔 자리(가격 0, 그림 없음)는 이름을 나열하지 않는다.
  const names = [...new Set(CATEGORIES.map((c) => itemOf(catalog, st.pick[c])).filter((i) => i && !/\.none$/.test(i.id)).map((i) => i!.name))];
  const cost = (n: number) => h('span.cost', acornIcon(), h('span', String(n)), h('span.sr', '알'));

  const buy = async (expectCost: number, keep?: string[]) => {
    // 연속으로 눌러도 한 번만 처리한다. 값은 확정하는 순간 다시 계산한다.
    if (st.busy) return;
    st.busy = true;
    try {
      // 확인하는 사이 자정이 지나 무료 기간이 끝났을 수 있다 → 오늘 날짜로 다시 계산하고, 값이 달라졌으면 멈춘다.
      const nowFree = freeToday(app.store.today());
      const r = purchaseAndEquip(data, catalog, st.pick, app.store.now(), { flags, free: nowFree, keep, expectCost, seasonKeys: Object.fromEntries([...nowFree].map(([id, s2]) => [id, s2.key])) });
      if (!r.ok) {
        st.msg = r.stale ? '그 사이 무료 기간이나 값이 바뀌었어요. 도토리는 쓰지 않았어요. 값을 다시 확인해 주세요.' : r.reason;
        return;
      }
      // 수첩: 그날 첫 카드 전의 조합 확정을 세고, 이번 확정으로 열린 업적을 한 창에 모은다.
      noteLook(data, app.store.today(), data.shop.equipped);
      const unlocked = syncBook(data, catalog, app.store.today());
      const saved = await app.save('core');
      // 확인 버튼을 연달아 눌러도 새 창의 버튼이 눌리지 않게 조금 뒤에 띄운다.
      if (unlocked.length) setTimeout(() => showUnlocks(app, unlocked), 500);
      st.pick = { ...data.shop.equipped };
      st.msg = r.cost ? `도토리 ${r.cost}알로 구매하고 적용했어요!${saved ? '' : ' (아직 저장되지 않았어요)'}` : '잉수의 서재에 적용했어요!';
    } finally {
      st.busy = false;
      rerender();
    }
  };
  const confirmBuy = async () => {
    if (st.busy) return;
    if (q.cost === 0) return buy(0);
    // 도토리를 쓰는 일은 한 번 더 확인한다. 확인하기 전에는 아무것도 차감하지 않는다.
    const ok = await app.confirm(
      `도토리 ${q.cost}알을 쓸까요?`,
      h(
        'div',
        h(
          'div.card.flat',
          // 무료 기간의 서재와 값을 내는 아이템을 나눠 보여준다.
          q.free.map((i) => h('div.kv', h('span', i.name), h('b', '무료'))),
          q.buy.map((i) => h('div.kv', h('span', i.name), h('b', cost(i.price)))),
          q.buy.filter((i) => i.lamp && itemOf(catalog, i.lamp)).map((i) => h('div.kv', h('span', `기본 조명 · ${itemOf(catalog, i.lamp!)!.name}`), h('b', '포함'))),
          q.free.length ? h('div.kv', h('span', '합계'), h('b', cost(q.cost))) : null,
          h('div.kv', h('span', '구매 뒤 남는 도토리'), h('b', cost(data.acorns.total - q.cost))),
        ),
        h('p.muted', '한 번 산 아이템은 계속 가지고, 언제든 무료로 다시 쓸 수 있어요.'),
      ),
      '구매하고 적용',
    );
    if (ok) await buy(q.cost);
  };
  // 무료 기간의 서재를 값을 내고 영구 소장한다(사용자가 따로 눌렀을 때만). 무료 장착을 유료로 자동 전환하지 않는다.
  const pickedTheme = itemOf(catalog, st.pick.theme);
  const keepable = pickedTheme && free.has(pickedTheme.id) && !owns(data.shop, pickedTheme) ? pickedTheme : undefined;
  const keepForever = async () => {
    if (st.busy || !keepable) return;
    const kq = quote(data.shop, data.acorns.total, catalog, st.pick, { flags, free, keep: [keepable.id] });
    if (kq.short > 0) {
      st.msg = `영구 소장에는 도토리가 ${kq.short}알 더 필요해요. 기간 안에는 무료로 쓸 수 있어요.`;
      return rerender();
    }
    const ok = await app.confirm(
      `‘${keepable.name}’을 영구 소장할까요?`,
      h(
        'div',
        h('div.card.flat', kq.buy.map((i) => h('div.kv', h('span', i.name), h('b', cost(i.price)))), h('div.kv', h('span', '구매 뒤 남는 도토리'), h('b', cost(data.acorns.total - kq.cost)))),
        h('p.muted', `지금은 ${dayShort(free.get(keepable.id)!.last)}까지 무료로 쓸 수 있어요. 영구 소장하면 기간이 끝나도 계속 쓸 수 있어요.`),
      ),
      '영구 소장',
    );
    if (ok) await buy(kq.cost, [keepable.id]);
  };

  const label = q.invalid ? '고를 수 없는 조합이에요' : q.same ? '지금 사용 중' : q.short ? `도토리 ${q.short}알 부족` : q.cost ? `구매 후 적용 · ${q.cost}알` : q.free.length ? '무료로 적용 · 0알' : '이대로 적용';
  const status = st.msg || (q.same ? '아이템을 눌러 잉수에게 어울리는 조합을 찾아봐요!' : `미리보기 · ${names.join(' + ')}`);

  // 조명 슬롯에서 보이는 실제 조명(기본 조명이면 지금 고른 서재의 것)
  const themeNow = itemOf(catalog, st.pick.theme);
  const decorHere = themeNow?.decor && st.tab === themeNow.decor.slot ? itemOf(catalog, themeNow.decor.item) : undefined;
  const decorGone = !!themeNow && !!data.shop.decorOff?.includes(themeNow.id);
  const list = visibleItems(catalog, st.tab, flags).filter((item) => !st.ownedOnly || usable(data.shop, item, free));
  const tabs = h(
    'div.seg.shop-tabs',
    { role: 'tablist' },
    CATEGORIES.map((c) => h('button' + (st.tab === c ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': String(st.tab === c), 'aria-label': CATEGORY_LABEL[c], onclick: () => ((st.tab = c), rerender()) }, TAB_SHORT[c])),
  );
  // 탭이 많아 가로로 밀어 본다. 고른 탭이 잘려 있지 않게 화면 안으로 옮긴다.
  setTimeout(() => {
    const on = tabs.querySelector('button.on') as HTMLElement | null;
    if (on && (on.offsetLeft < tabs.scrollLeft || on.offsetLeft + on.offsetWidth > tabs.scrollLeft + tabs.clientWidth)) tabs.scrollLeft = Math.max(0, on.offsetLeft - 24);
  }, 0);
  return frame(
    // 지금 입은 옷 그대로 미리 본다(옷장에서 갈아입고 돌아오면 그 옷으로 보인다). 고르던 꾸미기는 그대로다.
    studyBanner('idle', st.pick, { outfit: wornOutfit(data.shop), label: `미리보기: ${names.join(', ')}`, glow: data.shop.glow, decorOff: data.shop.decorOff }),
    tabs,
    h(
      'div.row.shop-tools',
      // 옷장 바로가기(고르던 꾸미기는 그대로 두고 다녀온다)
      h('button.chip', { type: 'button', id: 'shop-closet', onclick: () => (delete app.scratch.closet, app.go('closet')) }, '👕 옷장'),
      h(
        'button.chip' + (st.ownedOnly ? '.pri' : ''),
        { type: 'button', id: 'shop-owned', 'aria-pressed': String(!!st.ownedOnly), onclick: () => ((st.ownedOnly = !st.ownedOnly), rerender()) },
        (st.ownedOnly ? '✓ ' : '') + '보유한 것만',
      ),
      st.tab === 'lamp'
        ? h(
            'button.chip' + (data.shop.glow !== false ? '.pri' : ''),
            {
              type: 'button',
              id: 'shop-glow',
              'aria-pressed': String(data.shop.glow !== false),
              onclick: async () => {
                // 후광은 값이 없는 표시 설정이라 바로 저장한다(조명 기구는 그대로 두고 빛만 끈다).
                data.shop.glow = data.shop.glow === false;
                await app.save('core');
                rerender();
              },
            },
            data.shop.glow !== false ? '✓ 은은한 빛' : '은은한 빛 꺼짐',
          )
        : null,
      h('span.grow'),
      h('span.tiny', `${list.length}개`),
    ),
    decorHere
      ? h(
          'div.banner.info',
          { id: 'decor-note', style: 'margin:8px 0 0' },
          decorGone ? `${themeNow!.name}의 배경 ${decorHere.name}를 치워 두었어요.` : `${themeNow!.name}에서는 왼쪽이 비어 있으면 배경 ${decorHere.name}가 장식으로 놓여요(무료).`,
          h(
            'div',
            { style: 'margin-top:6px' },
            btn(
              decorGone ? '다시 놓기' : '장식 치우기',
              async () => {
                const off = new Set(data.shop.decorOff || []);
                decorGone ? off.delete(themeNow!.id) : off.add(themeNow!.id);
                data.shop.decorOff = [...off];
                await app.save('core');
                rerender();
              },
              'sm',
              { id: 'decor-toggle' },
            ),
          ),
        )
      : null,
    h(
      'div.shop-grid',
      list.map((item) => {
        const price = priceOf(data.shop, item, free);
        const season = free.get(item.id) || (item.with ? free.get(item.with) : undefined);
        const mine = owns(data.shop, item);
        const locked = !!item.unlock && !mine;
        const using = data.shop.equipped[st.tab] === item.id;
        // 서재를 사면 따라오는 조명인데 아직 그 서재가 없다
        const home = item.with && !mine && !season && item.price <= 0 ? itemOf(catalog, item.with) : undefined;
        // 상태: 미보유(값 또는 얻는 방법) · 보유 · 장착 중. 색 말고 글자로도 구분한다.
        const state = using ? '장착 중' : mine ? '보유' : season ? '기간 한정 무료' : '미보유';
        return h(
          'button.shop-item' + (st.pick[st.tab] === item.id ? '.on' : '') + (mine || season ? '' : '.lock'),
          {
            type: 'button',
            'aria-pressed': String(st.pick[st.tab] === item.id),
            'aria-label': `${item.name}, ${state}`,
            'data-item': item.id,
            'data-state': using ? 'using' : mine ? 'owned' : season ? 'free' : 'none',
            onclick: () => {
              st.pick = { ...st.pick, [st.tab]: item.id };
              st.msg = undefined;
              rerender();
            },
          },
          // 카드는 세 줄(그림 61px · 이름 · 가격/보유 20px)로 고정해, 가격 표시와 보유 표시가 섞여도 줄이 맞는다.
          itemThumb(item),
          h('span.name', item.name),
          locked
            ? h('span.cost.own', '🔒 기념장')
            : home
              ? h('span.cost.own.how', `${home.name} 구매 시`)
              : using
                ? h('span.cost.use', '장착 중')
                : price
                  ? cost(price)
                  : season && !mine
                    ? h('span.cost.free', `무료 · ${dayShort(season.last)}까지`)
                    : h('span.cost.own', item.mode || (mine && !(item.price > 0 || item.unlock || item.with)) ? '기본' : '보유'),
        );
      }),
    ),
    list.length ? null : h('p.muted.center', '이 칸에는 아직 가진 것이 없어요.'),
    h('p.muted.center.bal', { role: 'status', style: 'margin:4px 0 0' }, status),
    keepable ? h('div.center', { style: 'margin-top:8px' }, btn(h('span.cost', '영구 소장 · ', acornIcon(), `${keepable.price}알`), keepForever, 'sm', { id: 'shop-keep' })) : null,
    h(
      'div.actionbar',
      btn(
        '착용 중으로',
        () => {
          st.pick = { ...data.shop.equipped };
          st.msg = undefined;
          rerender();
        },
        '',
        { disabled: q.same },
      ),
      btn(label, confirmBuy, 'pri', { disabled: q.same || q.short > 0 || !!q.invalid, id: 'shop-buy' }),
    ),
  );
}
