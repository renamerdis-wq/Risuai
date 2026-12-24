import { h } from './dom';
import { DEFAULT_LOOK, itemOf, type Look, type PropSpot, type ShopCatalog, type ShopItem } from '../core/shop';
import { SHOP, SPRITES } from './mascotAssets';
import { play } from './spritePlayer';

export type Mood = 'idle' | 'hungry' | 'reading' | 'thinking' | 'correct' | 'wrong' | 'reward' | 'complete' | 'sleep';

/** 스프라이트가 없는 상태는 가까운 상태로 대신한다. */
const FALLBACK: Record<Mood, Mood[]> = {
  idle: [], hungry: ['idle'], reading: ['thinking', 'idle'], thinking: ['reading', 'idle'], correct: ['reward', 'idle'],
  wrong: ['thinking', 'idle'], reward: ['correct', 'idle'], complete: ['reward', 'correct', 'idle'], sleep: ['idle'],
};
const PROP: Record<Mood, string> = { idle: '', hungry: '🧺', reading: '📖', thinking: '💭', correct: '✨', wrong: '❔', reward: '🌰', complete: '🌰', sleep: '💤' };

const CROWN_SVG =
  '<svg viewBox="0 0 100 70"><defs><linearGradient id="egold"><stop stop-color="#c86a10"/><stop offset=".3" stop-color="#ffe890"/><stop offset=".55" stop-color="#ffb526"/><stop offset=".8" stop-color="#fff2a5"/><stop offset="1" stop-color="#ce7013"/></linearGradient></defs><g stroke="#c4701f" stroke-width="2" fill="url(#egold)"><path d="M17 56L9 17Q33 49 50 9Q65 46 91 17L83 56Q50 65 17 56"/><circle cx="9" cy="17" r="6"/><circle cx="50" cy="9" r="7"/><circle cx="91" cy="17" r="6"/><rect x="14" y="52" width="72" height="11" rx="5"/></g><path d="M50 28l9 11-9 11-9-11Z" fill="#ab67e9" stroke="#fff5c8" stroke-width="3"/></svg>';

/** 잉수. size 는 px. 0 이면 크기를 정하지 않는다(부모의 CSS 가 정함). */
export function mascot(mood: Mood, size = 72, opt: { crown?: boolean; crownWidth?: number } = {}): HTMLElement {
  const key = [mood, ...FALLBACK[mood]].find((k) => SPRITES[k]);
  const box = h('div.mascot.' + mood, { style: size ? `width:${size}px;height:${size}px` : undefined, role: 'img', 'aria-label': '잉수' });
  if (key) {
    const s = SPRITES[key];
    // 첫 프레임은 바로 보이게 %로 깔아 두고, 재생기가 기기 픽셀에 맞춘 값으로 바꿔 가며 넘긴다.
    const sprite = h('div.sprite', { 'data-mood': key, style: `background-image:url(${s.uri});background-size:${s.frames * 100}% 100%;background-position:0 0` });
    // 머리 장식은 스프라이트의 자식이라 자리 보정과 함께 움직인다(이동량을 두 번 더하지 않는다).
    let crown: HTMLElement | null = null;
    if (opt.crown && s.anchors) {
      const [x, y, r = 0] = s.anchors[0];
      crown = h('i.crown', { html: CROWN_SVG, style: `width:${opt.crownWidth || 26}%;left:${x}%;top:${y}%;transform:translate(-50%,-90%) rotate(${r}deg)` });
      sprite.appendChild(crown);
    }
    box.appendChild(sprite);
    play(sprite, s, crown);
  } else {
    box.appendChild(h('span.face', { style: `font-size:${Math.round((size || 110) * 0.64)}px` }, '🐿️'));
    if (PROP[mood]) box.appendChild(h('span.prop', { style: `font-size:${Math.round((size || 110) * 0.3)}px` }, PROP[mood]));
  }
  return box;
}

/** 스프라이트 시트 한 장을 프레임 단위로 재생하는 조각(친구 등) */
function strip(item: ShopItem, cls: string, style: string): HTMLElement {
  const frames = item.frames || 1;
  const sprite = h('div.sprite', { style: `background-image:url(${item.uri});background-size:${frames * 100}% 100%;background-position:0 0` });
  play(sprite, { frames, fps: item.fps || 5, loop: true });
  return h('div.' + cls, { style }, sprite);
}

/**
 * 도토리 그림. 숫자 옆에 붙는 장식이라 화면 낭독기에는 읽히지 않게 한다(숫자와 '알'이 따로 읽힌다).
 * 그림 없이 빌드하면 예전 이모지로 대신한다.
 */
export function acornIcon(cls = ''): HTMLElement {
  const uri = SHOP?.ui?.acorn;
  if (!uri) return h('span.acorn-ic.emoji' + (cls ? '.' + cls : ''), { 'aria-hidden': 'true' }, '🌰');
  return h('img.acorn-ic' + (cls ? '.' + cls : ''), { src: uri, alt: '', 'aria-hidden': 'true', draggable: 'false' });
}

/** 가게 그림(상점 버튼용) */
export function shopIcon(): HTMLElement | null {
  const uri = SHOP?.ui?.shop;
  return uri ? h('img.shop-ic', { src: uri, alt: '', 'aria-hidden': 'true', draggable: 'false' }) : null;
}

/** 아이템의 작은 그림(상점 목록용). 스프라이트는 첫 프레임만 보여준다. */
export function itemThumb(item: ShopItem): HTMLElement {
  if (item.category === 'prop' && item.uri) return h('span.thumb.prop', { style: `background-image:url(${item.uri})` });
  if (item.category === 'theme' && item.uri) return h('span.thumb.room', { style: `background-image:url(${item.uri})` });
  if (item.category === 'friend' && item.uri) return h('span.thumb.pal', { style: `background-image:url(${item.uri});background-size:${(item.frames || 1) * 100}% 100%` });
  if (item.effect === 'crown') return h('span.thumb', { html: CROWN_SVG.replace(/egold/g, 'egold2') });
  if (item.effect === 'firefly') return h('span.thumb.night');
  if (item.effect === 'snow') return h('span.thumb.snowy', '❄');
  return h('span.thumb' + (item.effect === 'love' ? '.heart' : ''), item.icon || '–');
}

const HEART =
  '<svg viewBox="0 0 100 94"><path d="M50 88C-36 34 16 -20 50 16C84 -20 136 34 50 88Z" fill="currentColor" fill-opacity=".56" stroke="#ffdfef" stroke-width="3"/><path d="M16 32Q17 18 31 17" stroke="white" stroke-width="6" stroke-linecap="round" fill="none"/></svg>';

/** 이펙트 입자. 위치는 고정된 수열로 정해 매번 같은 모양이 나온다. 터치를 가로채지 않는다(pointer-events:none). */
function effectLayer(kind: string | undefined): HTMLElement | null {
  if (!kind || kind === 'crown') return null;
  const fx = h('div.fx', { 'aria-hidden': 'true' });
  if (kind === 'snow') {
    // 포근한 눈: 작은 눈송이를 낮은 밀도로 천천히 내린다. 블렌드 모드와 점멸은 쓰지 않는다.
    // 모션 최소화에서는 숨기지 않고 멈춘 채로 보여준다.
    fx.classList.add('still');
    for (let j = 0; j < 14; j++) fx.appendChild(h('em.snow', { style: `left:${4 + ((j * 23) % 92)}%;top:${6 + ((j * 37) % 70)}%;width:${(0.9 + (j % 3) * 0.35).toFixed(2)}%;--t:${(9 + (j % 5) * 1.7).toFixed(1)}s;--dx:${(j % 2 ? 1 : -1) * (6 + (j % 4) * 3)}px;animation-delay:-${(j * 1.9).toFixed(1)}s` }));
    return fx;
  }
  if (kind === 'firefly') {
    for (let j = 0; j < 15; j++) fx.appendChild(h('em.light', { style: `width:${2 + (j % 3)}px;height:${2 + (j % 3)}px;left:${j % 2 ? 70 + ((j * 7) % 24) : 6 + ((j * 5) % 22)}%;top:${26 + ((j * 17) % 60)}%;--t:${(3 + (j % 5) * 0.73).toFixed(2)}s;animation-delay:-${(j * 0.63).toFixed(2)}s` }));
    return fx;
  }
  const count = kind === 'sparkle' ? 31 : kind === 'love' ? 19 : kind === 'petal' ? 16 : 0;
  for (let j = 0; j < count; j++) {
    const type = kind === 'sparkle' ? (j % 3 ? 'orb' : 'glint') : kind === 'love' ? (j % 4 === 0 ? 'glint' : 'love') : 'petal';
    const blur = type === 'love' && j % 3 === 1;
    const glow = type === 'orb' || blur;
    const size = type === 'petal' ? 2 : glow ? 4 + ((j * 7) % 6) : 2.3 + ((j * 17) % 4);
    const x = (j % 2 ? 67 : 4) + ((j * 13) % 24);
    const y = 12 + ((j * 31) % 72);
    const e = h('em.' + type, {
      style: `left:${x}%;top:${y}%;width:${size}%;--alpha:${glow ? 0.44 : 0.9};--s:${(2.6 + ((j * 37) % 47) / 10).toFixed(1)}s;animation-delay:-${((j * 1.37) % 7.3).toFixed(2)}s;color:${['#ff90c0', '#ffc5e0', '#ff88a1', '#ffaaca'][j % 4]}${blur ? ';filter:blur(2.4px)' : ''}`,
    });
    if (type === 'love') e.innerHTML = HEART;
    fx.appendChild(e);
  }
  return fx;
}

/** 책상 위 소품 한 점. 자리는 방 너비 기준 %이고, 소품별 보정값이 있으면 그것을 쓴다. */
function propLayer(item: ShopItem | undefined, spot: PropSpot | undefined, side: 'l' | 'r'): HTMLElement | null {
  if (!item?.uri || !spot) return null;
  const s = { ...spot, ...(spot.byItem?.[item.id] || {}) };
  const pos = s.right !== undefined ? `right:${s.right}%` : `left:${s.left ?? 0}%`;
  return h('i.prop.' + side, { 'data-prop': item.id, style: `${pos};width:${s.width}%;bottom:${s.bottom}%;aspect-ratio:${item.w || 1}/${item.h || 1};background-image:url(${item.uri})` });
}

export const activeLook = (look?: Partial<Look>): Look => ({ ...DEFAULT_LOOK, ...(SHOP?.defaults || {}), ...(look || {}) });

/**
 * 잉수의 서재: 배경, 이펙트, 그림자, 잉수, 꼬마 친구를 서로 다른 레이어로 겹친다.
 * 자리는 모두 배경 그림 기준 %라서 화면 크기가 달라져도 방석 위 위치가 유지된다.
 * 잉수와 친구는 각자 자기 속도로 움직인다.
 * 배경이 없으면(그림을 빼고 빌드한 경우) 잉수만 가운데에 보여준다.
 */
export function studyBanner(mood: Mood, look?: Partial<Look>, opt: { label?: string; action?: HTMLElement | null } = {}): HTMLElement {
  const catalog: ShopCatalog | null = SHOP;
  const pick = activeLook(look);
  const theme = catalog ? itemOf(catalog, pick.theme) || itemOf(catalog, catalog.defaults.theme) : undefined;
  if (!catalog || !theme?.uri) return h('div.study.plain', { role: 'img', 'aria-label': opt.label || '잉수' }, mascot(mood, 132));
  const L = catalog.layout;
  const friend = itemOf(catalog, pick.friend);
  const effect = itemOf(catalog, pick.effect)?.effect;
  const hasFriend = !!friend?.uri;
  const who = mascot(mood, 0, { crown: effect === 'crown', crownWidth: L.crown?.width });
  const bottom = L.mascot.bottomByMood?.[mood] ?? L.mascot.bottom;
  const propR = itemOf(catalog, pick.propR);
  const crowded = hasFriend && !!propR?.uri ? L.crowded : undefined;
  who.setAttribute('style', `left:${crowded ? crowded.mascotLeft : hasFriend ? L.mascot.leftWithFriend ?? L.mascot.left : L.mascot.left}%;width:${L.mascot.width}%;bottom:${bottom}%`);
  who.removeAttribute('role');
  return h(
    'div.study',
    { style: `--study-aspect:${theme.aspect || 1.5}`, 'data-theme-id': theme.id, 'data-friend': friend?.id, 'data-effect': effect || 'none', 'data-props': `${pick.propL}|${pick.propR}` },
    h(
      'div.stage',
      { role: 'img', 'aria-label': opt.label || `${theme.name}의 잉수` },
      // 배경·캐릭터·이펙트를 각각 따로 합성되는 레이어로 둔다(이펙트가 움직여도 배경이 다시 그려지지 않게).
      h('i.bg', { style: `background-image:url(${theme.uri})` }),
      // 겹치는 순서: 배경 → 소품 → 잉수와 친구 → 이펙트
      propLayer(itemOf(catalog, pick.propL), L.propL, 'l'),
      propLayer(propR, L.propR, 'r'),
      L.shadow ? h('i.floor', { style: `left:${L.shadow.left}%;width:${L.shadow.width}%;bottom:${L.shadow.bottom}%;height:${L.shadow.height}%` }) : null,
      who,
      hasFriend ? strip(friend!, 'friend', `left:${crowded ? crowded.friendLeft : L.friend.left}%;width:${L.friend.width}%;bottom:${L.friend.bottom}%`) : null,
      effectLayer(effect),
    ),
    opt.action || null,
  );
}
