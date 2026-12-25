/**
 * 잉수의 옷장: 옷을 입어 보고, 무료 옷을 받고, 가진 옷을 갈아입힌다.
 * 옷은 오늘 화면과 잉수의 방의 평소 대기 모습에만 입힌다. 방 · 친구 · 화면 색 · 도토리 · 업적은 건드리지 않는다.
 * 꿀벌 배달부와 꼬마 탐정은 아직 받을 수 없고 입어 보기만 한다.
 */
import { OUTFITS, claimOutfit, hasOutfit, wearOutfit, wornOutfit } from '../../core/shop';
import type { App } from '../app';
import { btn, h } from '../dom';
import { studyBanner } from '../mascot';
import { CAST_ART } from '../mascotAssets';

export function closet(app: App): HTMLElement {
  const data = app.store.data;
  const shop = data.shop;
  const worn = wornOutfit(shop) || '';
  // 처음 한 번은 딸기 옷을 미리 보여 주고, 그 뒤로는 입고 있는 옷으로 연다.
  const st: { view: string; busy?: boolean } = (app.scratch.closet ||= { view: hasOutfit(shop, 'strawberry') ? worn : 'strawberry' });
  const rerender = () => void app.render();
  const view = st.view;
  const item = OUTFITS.find((o) => o.id === view);
  const owned = !!item && hasOutfit(shop, view);
  const leave = () => {
    delete app.scratch.closet; // 미리보기는 남기지 않는다
    app.back();
  };
  // 저장에 실패하면 직전 상태로 되돌려 다시 시도할 수 있게 한다. 두 번 눌러도 한 번만 처리한다.
  const commit = async (fn: () => boolean, done: string) => {
    if (st.busy) return;
    st.busy = true;
    const before = { outfits: shop.outfits ? [...shop.outfits] : undefined, outfit: shop.outfit };
    const ok = fn() && (await app.save('core'));
    st.busy = false;
    if (!ok) {
      shop.outfits = before.outfits;
      shop.outfit = before.outfit;
      app.toast('저장하지 못했어요. 다시 눌러 주세요.');
    } else app.toast(done);
    rerender();
  };

  const card = (id: string, name: string, tag: string) =>
    h(
      'button.closet-card' + (view === id ? '.on' : ''),
      { type: 'button', 'data-outfit': id || 'none', 'aria-pressed': String(view === id), onclick: () => ((st.view = id), rerender()) },
      id && CAST_ART[id] ? h('i.closet-thumb', { style: `background-image:url("${CAST_ART[id]}")` }) : h('i.closet-thumb.base', { 'aria-hidden': 'true' }, '🐿️'),
      h('span.closet-name', name),
      h('span.closet-tag' + (worn === id ? '.worn' : ''), worn === id ? '입는 중' : tag),
    );

  let action: HTMLElement;
  let note = '';
  if (!item) {
    action = worn ? btn('평소 모습으로', () => commit(() => wearOutfit(shop, ''), '평소 모습으로 돌아왔어요.'), 'pri big', { id: 'closet-act' }) : btn('입는 중', () => undefined, 'big', { id: 'closet-act', disabled: true });
  } else if (item.how === 'preview') {
    action = btn('입어 보기만 할 수 있어요', () => undefined, 'big', { id: 'closet-act', disabled: true });
    note = '아직 받을 수 없는 옷이에요. 나가면 원래 모습으로 돌아가요.';
  } else if (!owned) {
    action = btn('무료로 받고 입기', () => commit(() => claimOutfit(shop, view), `‘${item.name}’ 옷을 받았어요. 오래오래 입을 수 있어요.`), 'pri big', { id: 'closet-act' });
    note = '첫 선물이에요. 도토리가 들지 않고, 한 번 받으면 계속 가져요.';
  } else if (worn === view) {
    action = btn('입는 중', () => undefined, 'big', { id: 'closet-act', disabled: true });
  } else {
    action = btn('이 옷 입기', () => commit(() => wearOutfit(shop, view), `‘${item.name}’ 옷을 입었어요.`), 'pri big', { id: 'closet-act' });
  }

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    h('header.top', h('button.iconbtn', { type: 'button', onclick: leave, 'aria-label': '뒤로' }, '‹'), h('h1', h('span', '잉수의 옷장'))),
    h(
      'main.fade',
      // 지금 서재와 친구 그대로, 보고 있는 옷만 입혀 보여 준다.
      h('div', { id: 'closet-stage' }, studyBanner('idle', shop.equipped, { label: `옷장 미리보기: ${item ? item.name : '평소 모습'}`, glow: shop.glow, decorOff: shop.decorOff, outfit: view || undefined, friendNames: data.settings.friendNames })),
      h('p.muted', { style: 'margin:8px 2px 0' }, '옷은 오늘 화면과 잉수의 방의 평소 모습에 입혀요. 먹거나 씻거나 잘 때, 문제를 풀 때, 채팅 위의 작은 잉수는 원래 모습이에요.'),
      h('div.closet-row', { id: 'closet-cards' }, card('', '평소 모습', '기본'), OUTFITS.map((o) => card(o.id, o.name, o.how === 'preview' ? '미리보기' : hasOutfit(shop, o.id) ? '보유' : '첫 선물'))),
      note ? h('p.muted', { id: 'closet-note', style: 'margin:10px 2px 0' }, note) : null,
      h('div.stack', { style: 'margin-top:14px' }, action),
    ),
  );
}
