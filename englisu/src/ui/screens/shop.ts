import { CONFIG } from '../../core/config';
import { CATEGORIES, CATEGORY_LABEL, itemOf, normalizeShop, owns, priceOf, purchaseAndEquip, quote, visibleItems, type Look, type ShopCategory } from '../../core/shop';
import type { App } from '../app';
import { btn, h } from '../dom';
import { acornIcon, itemThumb, studyBanner } from '../mascot';
import { SHOP } from '../mascotAssets';

/** 탭에 쓰는 짧은 이름(좁은 화면에서 다섯 개가 한 줄에 들어가게). 읽어 주는 이름은 CATEGORY_LABEL 을 쓴다. */
const TAB_SHORT: Record<ShopCategory, string> = { theme: '서재', propL: '왼쪽 소품', propR: '오른쪽 소품', friend: '친구', effect: '이펙트' };

/** 저장된 상점 상태를 지금 카탈로그에 맞춰 다듬는다(없는·꺼진 아이템 장착 해제 등). */
export function syncShop(app: App): void {
  if (SHOP) app.store.data.shop = normalizeShop(app.store.data.shop, SHOP, CONFIG.shopFlags);
}

/**
 * 잉수 꾸미기 상점.
 * 고른 조합(pick)은 화면 안에서만 살아 있는 미리보기다. 구매를 확정하기 전에는
 * 도토리도 장착 상태도 바뀌지 않고, 나가면 그대로 버려진다.
 */
export function shop(app: App): HTMLElement {
  const data = app.store.data;
  const catalog = SHOP;
  const frame = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header('도토리 상점', { back: true, acorns: true, right: null }), h('main.fade', kids));
  if (!catalog) return frame(h('div.empty', h('p', '이 빌드에는 꾸미기 자료가 들어 있지 않아요.')));
  syncShop(app);
  const flags = CONFIG.shopFlags;
  const st: { pick: Look; tab: ShopCategory; msg?: string; busy?: boolean } = (app.scratch.shop ??= { pick: { ...data.shop.equipped }, tab: 'friend' });
  const rerender = () => void app.render();
  const q = quote(data.shop, data.acorns.total, catalog, st.pick, flags);
  // 비워 둔 자리(가격 0, 그림 없음)는 이름을 나열하지 않는다.
  const names = [...new Set(CATEGORIES.map((c) => itemOf(catalog, st.pick[c])).filter((i) => i && !/\.none$/.test(i.id)).map((i) => i!.name))];
  const cost = (n: number) => h('span.cost', acornIcon(), h('span', String(n)), h('span.sr', '알'));

  const buy = async () => {
    // 연속으로 눌러도 한 번만 처리한다. 값은 확정하는 순간 다시 계산한다.
    if (st.busy) return;
    st.busy = true;
    try {
      const r = purchaseAndEquip(data, catalog, st.pick, app.store.now(), flags);
      if (!r.ok) {
        st.msg = r.reason;
        return;
      }
      const saved = await app.save('core');
      st.pick = { ...data.shop.equipped };
      st.msg = r.cost ? `도토리 ${r.cost}알로 구매하고 적용했어요!${saved ? '' : ' (아직 저장되지 않았어요)'}` : '잉수의 서재에 적용했어요!';
    } finally {
      st.busy = false;
      rerender();
    }
  };
  const confirmBuy = async () => {
    if (st.busy) return;
    if (q.cost === 0) return buy();
    // 도토리를 쓰는 일은 한 번 더 확인한다. 확인하기 전에는 아무것도 차감하지 않는다.
    const ok = await app.confirm(
      `도토리 ${q.cost}알을 쓸까요?`,
      h('div', h('div.card.flat', q.buy.map((i) => h('div.kv', h('span', i.name), h('b', cost(i.price)))), h('div.kv', h('span', '구매 뒤 남는 도토리'), h('b', cost(data.acorns.total - q.cost)))), h('p.muted', '한 번 산 아이템은 계속 가지고, 언제든 무료로 다시 쓸 수 있어요.')),
      '구매하고 적용',
    );
    if (ok) await buy();
  };

  const label = q.invalid ? '고를 수 없는 조합이에요' : q.same ? '지금 사용 중' : q.short ? `도토리 ${q.short}알 부족` : q.cost ? `구매 후 적용 · ${q.cost}알` : '이대로 적용';
  const status = st.msg || (q.same ? '아이템을 눌러 잉수에게 어울리는 조합을 찾아봐요!' : `미리보기 · ${names.join(' + ')}`);

  return frame(
    studyBanner('idle', st.pick, { label: `미리보기: ${names.join(', ')}` }),
    h(
      'div.seg.shop-tabs',
      { role: 'tablist' },
      CATEGORIES.map((c) => h('button' + (st.tab === c ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': String(st.tab === c), 'aria-label': CATEGORY_LABEL[c], onclick: () => ((st.tab = c), rerender()) }, TAB_SHORT[c])),
    ),
    h(
      'div.shop-grid',
      visibleItems(catalog, st.tab, flags).map((item) => {
        const price = priceOf(data.shop, item);
        const using = data.shop.equipped[st.tab] === item.id;
        return h(
          'button.shop-item' + (st.pick[st.tab] === item.id ? '.on' : ''),
          {
            type: 'button',
            'aria-pressed': String(st.pick[st.tab] === item.id),
            'data-item': item.id,
            onclick: () => {
              st.pick = { ...st.pick, [st.tab]: item.id };
              st.msg = undefined;
              rerender();
            },
          },
          // 카드는 세 줄(그림 61px · 이름 · 가격/보유 20px)로 고정해, 가격 표시와 보유 표시가 섞여도 줄이 맞는다.
          itemThumb(item),
          h('span.name', item.name),
          price ? cost(price) : using ? h('span.cost.use', '사용 중') : h('span.cost.own', owns(data.shop, item) && item.price > 0 ? '보유' : '기본'),
        );
      }),
    ),
    h('p.muted.center.bal', { role: 'status', style: 'margin:4px 0 0' }, status),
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
