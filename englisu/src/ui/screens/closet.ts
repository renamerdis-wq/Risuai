/**
 * 잉수의 옷장: 옷을 입어 보고, 무료 옷을 받고, 가진 옷을 갈아입힌다.
 * 옷은 오늘 화면과 잉수의 방의 평소 대기 모습에만 입힌다. 방 · 친구 · 화면 색 · 도토리 · 업적은 건드리지 않는다.
 * 꿀벌 배달부(도장 7개)와 꼬마 탐정(첫 사건 해결)은 조건을 채우면 여기서 무료로 받는다. 그 전에는 입어 보기만 한다.
 */
import { OUTFITS, claimOutfit, claimableOutfits, hasOutfit, outfitProgress, wearOutfit, wornOutfit } from '../../core/shop';
import type { App } from '../app';
import { btn, h } from '../dom';
import { studyBanner } from '../mascot';
import { CAST_ART, SPRITES } from '../mascotAssets';

export function closet(app: App): HTMLElement {
  const data = app.store.data;
  const shop = data.shop;
  const worn = wornOutfit(shop) || '';
  // 처음 한 번은 딸기 옷을 미리 보여 주고, 그 뒤로는 입고 있는 옷으로 연다.
  // 받을 옷이 있으면 그 옷부터 보여 준다(보기만 하고 나가면 아무것도 바뀌지 않는다).
  const ready = claimableOutfits(data);
  const st: { view: string; busy?: boolean } = (app.scratch.closet ||= { view: ready[0] || worn });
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
      // 평소 모습은 기본 대기 그림의 첫 칸(다른 옷과 같은 크기)
      h('i.closet-thumb', { style: `background-image:url("${id && CAST_ART[id] ? CAST_ART[id] : SPRITES.idle?.uri || ''}")` }),
      h('span.closet-name', name),
      h('span.closet-tag' + (worn === id ? '.worn' : ''), worn === id ? '입는 중' : tag),
    );

  let action: HTMLElement;
  let note = '';
  if (!item) {
    action = worn ? btn('평소 모습으로', () => commit(() => wearOutfit(shop, ''), '평소 모습으로 돌아왔어요.'), 'pri big', { id: 'closet-act' }) : btn('입는 중', () => undefined, 'big', { id: 'closet-act', disabled: true });
  } else if (!owned && !outfitProgress(data, view).ready) {
    // 아직 조건을 채우지 못한 옷: 입어 보기만. 어디까지 왔는지 알려 준다.
    const pr = outfitProgress(data, view);
    action = view === 'detective' ? btn('잉수 탐정단으로 가기', () => (delete app.scratch.closet, app.go('detective')), 'big', { id: 'closet-act' }) : btn('도장 7개를 모으면 열려요', () => undefined, 'big', { id: 'closet-act', disabled: true });
    note = item.need + (pr.goal > 1 ? ` 지금 ${pr.n} / ${pr.goal}` : '') + ' 지금은 입어 보기만 할 수 있어요.';
  } else if (!owned) {
    action = btn(view === 'strawberry' ? '무료로 받고 입기' : '받고 입기', () => commit(() => claimOutfit(shop, view, data), `‘${item.name}’ 옷을 받았어요. 오래오래 입을 수 있어요.`), 'pri big', { id: 'closet-act' });
    note = view === 'strawberry' ? '첫 선물이에요.' : '조건을 채웠어요! 도토리가 들지 않고, 한 번 받으면 계속 가져요.';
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
      h('div.closet-row', { id: 'closet-cards' }, card('', '평소 모습', '기본'), OUTFITS.map((o) => card(o.id, o.name, hasOutfit(shop, o.id) ? '보유' : outfitProgress(data, o.id).ready ? (o.id === 'strawberry' ? '첫 선물' : '받을 옷') : o.id === 'bee' ? `도장 ${outfitProgress(data, o.id).n}/7` : '첫 사건 해결'))),
      note ? h('p.muted', { id: 'closet-note', style: 'margin:10px 2px 0' }, note) : null,
      h('div.stack', { style: 'margin-top:14px' }, action),
    ),
  );
}
