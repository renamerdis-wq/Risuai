import { TRIO_BREATHE, TRIO_SEQUENCE, type TrioKey } from './trioMotion';
import { namedFriend } from '../core/shop';
import { h } from './dom';
import { DEFAULT_LOOK, itemOf, type Look, type ShopCatalog, type ShopItem } from '../core/shop';
import { BADGES, CAST_ART, POSES, SHOP, SPRITES, type SpriteDef } from './mascotAssets';
import { frameAt, play } from './spritePlayer';
import { playBasket, HUNGRY_DROP } from './basketLoop';
import { BERRY_STILL, berryCode, berryFrame, berryInitial, berryName, berryStart, playBerry } from './berryMotion';
import { DUST_SHEETS, dustAt, dustCell, dustStill, playDust, type DustRun } from './dustMotion';

export type Mood =
  | 'idle' | 'hungry' | 'reading' | 'thinking' | 'correct' | 'wrong' | 'reward' | 'complete' | 'sleep'
  // 돌봄의 장면. 움직이는 시트(assets/mascot) → 정지 포즈(assets/mascot/poses) → 아래의 기존 모션 순으로 찾는다.
  | 'drowsy' | 'starving' | 'tired' | 'deepSleep' | 'welcome' | 'dirty' | 'bite' | 'grin' | 'eat' | 'pat' | 'bath' | 'towel';

/** 스프라이트가 없는 상태는 가까운 상태로 대신한다. */
const FALLBACK: Record<Mood, Mood[]> = {
  idle: [], hungry: ['idle'], reading: ['thinking', 'idle'], thinking: ['reading', 'idle'], correct: ['reward', 'idle'],
  wrong: ['thinking', 'idle'], reward: ['correct', 'idle'], complete: ['reward', 'correct', 'idle'], sleep: ['idle'],
  drowsy: ['thinking', 'idle'], starving: ['hungry', 'idle'], tired: ['sleep', 'idle'], deepSleep: ['sleep', 'idle'], welcome: ['reward', 'idle'],
  dirty: ['hungry', 'idle'], bite: ['reward', 'idle'], grin: ['complete', 'idle'], eat: ['reward', 'idle'], pat: ['correct', 'idle'], bath: ['idle'], towel: ['complete', 'idle'],
};

/** 이 상태에 실제로 쓰이는 그림의 이름: 움직이는 스프라이트 → 정지 포즈 → 대신할 기존 모션 순으로 찾는다. */
export const spriteKey = (mood: Mood): string | undefined => [mood, ...FALLBACK[mood]].find((k) => SPRITES[k] || POSES[k]);
/** 꼬질이 세 동작을 이어 재생할 그림(대기 · 웃음 · 시무룩 시트)이 모두 있는지 */
export const dustReady = (): boolean => DUST_SHEETS.every((k) => !!SPRITES[k]);
/** 지금 그려지는 그림에 얼룩이 그려져 있는지(그렇다면 먼지 같은 임시 표시를 겹치지 않는다) */
export const drawnDirty = (mood: Mood): boolean => { const k = spriteKey(mood); return !!k && !!(SPRITES[k] ? SPRITES[k].dirty : POSES[k]?.dirty); };
const PROP: Partial<Record<Mood, string>> = { idle: '', hungry: '🧺', reading: '📖', thinking: '💭', correct: '✨', wrong: '❔', reward: '🌰', complete: '🌰', sleep: '💤', tired: '💤', deepSleep: '💤' };

const CROWN_SVG =
  '<svg viewBox="0 0 100 70"><defs><linearGradient id="egold"><stop stop-color="#c86a10"/><stop offset=".3" stop-color="#ffe890"/><stop offset=".55" stop-color="#ffb526"/><stop offset=".8" stop-color="#fff2a5"/><stop offset="1" stop-color="#ce7013"/></linearGradient></defs><g stroke="#c4701f" stroke-width="2" fill="url(#egold)"><path d="M17 56L9 17Q33 49 50 9Q65 46 91 17L83 56Q50 65 17 56"/><circle cx="9" cy="17" r="6"/><circle cx="50" cy="9" r="7"/><circle cx="91" cy="17" r="6"/><rect x="14" y="52" width="72" height="11" rx="5"/></g><path d="M50 28l9 11-9 11-9-11Z" fill="#ab67e9" stroke="#fff5c8" stroke-width="3"/></svg>';

/** 잉수. size 는 px. 0 이면 크기를 정하지 않는다(부모의 CSS 가 정함). */
export function mascot(mood: Mood, size = 72, opt: { crown?: boolean; crownWidth?: number; since?: number; outfit?: string; dust?: DustRun } = {}): HTMLElement {
  const key = spriteKey(mood);
  // 꼬질이 세 동작(대기 · 쓰다듬기 웃음 · 시무룩): 세 시트를 겹쳐 두고 지금 컷의 것 하나만 보인다. 얼룩은 그림에 들어 있다.
  if (opt.dust && (key === 'grin' || key === 'dirty') && DUST_SHEETS.every((k) => SPRITES[k])) {
    const box = h('div.mascot.' + mood, { style: size ? `width:${size}px;height:${size}px` : undefined, role: 'img', 'aria-label': '잉수', 'data-loop': 'dust' });
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = calm ? { frame: dustStill(opt.dust), mode: opt.dust.then } : dustAt(opt.dust, Date.now());
    const now = dustCell(at.frame);
    box.dataset.dustFrame = String(at.frame);
    box.dataset.dustMode = at.mode;
    const els = Object.fromEntries(DUST_SHEETS.map((k, i) => {
      const d = SPRITES[k];
      const cell = k === now.sheet ? now.cell : 0;
      return [k, h('div.sprite' + (i ? '.alt' : '') + (k === now.sheet ? '' : '.off'), { 'data-mood': k, style: `background-image:url(${d.uri});background-size:${d.frames * 100}% 100%;background-position:${cell ? ((cell / (d.frames - 1)) * 100).toFixed(4) + '%' : '0'} 0` })];
    })) as Record<(typeof DUST_SHEETS)[number], HTMLElement>;
    box.append(...DUST_SHEETS.map((k) => els[k]));
    playDust(els, { dustIdle: SPRITES.dustIdle, grin: SPRITES.grin, dirty: SPRITES.dirty }, opt.dust);
    return box;
  }
  // 옷: 평소 대기 동작에만 입힌다(먹기 · 목욕 · 잠 같은 전용 동작은 기존 그림을 쓰고, 끝나면 다시 옷으로 돌아온다).
  // 옷 시트는 대기 그림과 같은 416px 아홉 칸이다. 모자가 옷에 들어 있어 왕관은 얹지 않는다.
  if (key === 'idle' && opt.outfit && CAST_ART[opt.outfit]) {
    const box = h('div.mascot.' + mood, { style: size ? `width:${size}px;height:${size}px` : undefined, role: 'img', 'aria-label': '잉수', 'data-outfit': opt.outfit });
    // 꿀벌과 탐정은 승인된 9칸 동작을 정해진 순서로 넘긴다(꿀단지 들여다보기와 끌어안기 / 돋보기로 살피기와 수첩 읽기).
    if (opt.outfit === 'bee' || opt.outfit === 'detective') {
      box.appendChild(trioSprite(opt.outfit, opt.since));
      return box;
    }
    // 딸기 소풍(V6): 뒤의 꼬리와 앞의 몸(대기 · 모자) 두 겹을 42초 재생표대로 함께 넘긴다. 예전 전신 그림은 밑에 두지 않는다.
    if (opt.outfit === 'strawberry' && CAST_ART['strawberry.v6idle'] && CAST_ART['strawberry.v6tail'] && CAST_ART['strawberry.v6hat']) {
      const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const now = Date.now();
      const frame = calm ? 0 : berryFrame(now - berryStart(box, now));
      const code = calm ? BERRY_STILL : berryCode(frame);
      const css = berryInitial(code);
      const layer = (k: 'tail' | 'idle' | 'hat', off: boolean) => h('i.berry-' + k + (off ? '.off' : ''), { 'aria-hidden': 'true', style: `background-image:url(${CAST_ART['strawberry.v6' + k]});${css[k]}` });
      const els = { tail: layer('tail', false), idle: layer('idle', code >= 54), hat: layer('hat', code < 54) };
      box.dataset.loop = 'berry';
      box.dataset.berryFrame = String(frame);
      box.dataset.berryCell = berryName(code);
      box.appendChild(h('div.sprite.berry', { 'data-mood': 'idle', 'data-fx': 'berry' }, els.tail, els.idle, els.hat));
      playBerry(box, els);
      return box;
    }
    const def: SpriteDef = { ...SPRITES.idle, uri: CAST_ART[opt.outfit], frames: 9, fps: 5.6, loop: true, alternate: false, offset: Array.from({ length: 9 }, () => [0, 0]), anchors: undefined };
    const sprite = h('div.sprite', { 'data-mood': 'idle', style: `background-image:url(${def.uri});background-size:900% 100%;background-position:0 0` });
    box.appendChild(sprite);
    play(sprite, def, null, opt.since);
    return box;
  }
  // 옷을 입은 채 배고픈 모습(바구니 V6): 그 옷의 hungry · starving 두 장을 기본 잉수와 같은 순서로 재생한다.
  // 바구니와 손이 그림에 들어 있어 따로 덧그리지 않는다. hungry 만 3px 내린다(재생기가 한 번만 내린다. 옷 시트의 보정값은 0이다).
  if ((key === 'starving' || key === 'hungry') && opt.outfit && CAST_ART[opt.outfit + '.starving'] && CAST_ART[opt.outfit + '.hungry'] && SPRITES.starving && SPRITES.hungry) {
    const box = h('div.mascot.' + mood, { style: size ? `width:${size}px;height:${size}px` : undefined, role: 'img', 'aria-label': '잉수', 'data-outfit': opt.outfit });
    const zero = Array.from({ length: 9 }, () => [0, 0]);
    const def = (k: 'starving' | 'hungry'): SpriteDef => ({ ...SPRITES[k], uri: CAST_ART[opt.outfit + '.' + k], frames: 9, offset: zero, anchors: undefined });
    const el = (k: 'starving' | 'hungry', off: boolean) => h('div.sprite' + (off ? '.alt.off' : ''), { 'data-mood': key === 'starving' ? (off ? 'starving-alt' : 'starving') : 'hungry', 'data-art': opt.outfit + '.' + k, style: `background-image:url(${def(k).uri});background-size:900% 100%;background-position:0 0` });
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (key === 'hungry' || still) {
      // 빈 바구니 대기(또는 동작 줄이기): 한 장만 쓴다. 동작 줄이기에서는 첫 칸에 머문다.
      const k = key === 'starving' ? 'starving' : 'hungry';
      const sp = el(k, false);
      if (k === 'hungry') sp.style.transform = `translateY(${(HUNGRY_DROP / 416) * 100}%)`;
      box.appendChild(sp);
      if (!still) play(sp, { ...def('hungry'), offset: zero.map(([x, y]) => [x, y + HUNGRY_DROP]) }, null, opt.since);
      return box;
    }
    const a = el('starving', false);
    const b = el('hungry', true);
    box.dataset.loop = 'basket';
    box.append(a, b);
    playBasket({ starving: a, hungry: b }, { starving: def('starving'), hungry: def('hungry') }, {}, opt.since);
    return box;
  }
  const box = h('div.mascot.' + mood, { style: size ? `width:${size}px;height:${size}px` : undefined, role: 'img', 'aria-label': '잉수' });
  if (key && !SPRITES[key] && POSES[key]) {
    // 정지 포즈: 한 컷을 그대로 보여준다(프레임을 복제하지 않고 재생기도 거치지 않는다).
    // 방석에 닿는 점이 기존 그림과 같은 자리에 오도록 옮긴다. 머리 기준점이 없으므로 왕관·얼룩은 붙이지 않는다.
    const p = POSES[key];
    box.appendChild(h('div.sprite.still', { 'data-mood': key, style: `background-image:url(${p.uri});background-size:100% 100%;transform:translate(${p.shift[0]}%,${p.shift[1]}%)` }));
    return box;
  }
  // 많이 배고픈 잉수: 두 시트를 번갈아 쓰는 반복 동작(가끔 바구니를 흔들고 눈을 깜빡인다). 동작 줄이기에서는 기존 정지 그림을 쓴다.
  if (key === 'starving' && SPRITES.starving && SPRITES.hungry && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    const mk = (k: 'starving' | 'hungry') => {
      const d = SPRITES[k];
      const el = h('div.sprite' + (k === 'hungry' ? '.alt.off' : ''), { 'data-mood': k === 'starving' ? 'starving' : 'starving-alt', style: `background-image:url(${d.uri});background-size:${d.frames * 100}% 100%;background-position:0 0` });
      let crown: HTMLElement | null = null;
      if (opt.crown && d.anchors) {
        const [x, y, r = 0] = d.anchors[0];
        crown = h('i.crown', { html: CROWN_SVG, style: `width:${opt.crownWidth || 26}%;left:${x}%;top:${y}%;transform:translate(-50%,-90%) rotate(${r}deg)` });
        el.appendChild(crown);
      }
      return { el, crown };
    };
    const a = mk('starving');
    const b = mk('hungry');
    box.dataset.loop = 'basket';
    box.append(a.el, b.el);
    playBasket({ starving: a.el, hungry: b.el }, { starving: SPRITES.starving, hungry: SPRITES.hungry }, { starving: a.crown, hungry: b.crown }, opt.since);
    return box;
  }
  if (key) {
    const s = SPRITES[key];
    // 첫 프레임은 바로 보이게 %로 깔아 두고, 재생기가 기기 픽셀에 맞춘 값으로 바꿔 가며 넘긴다.
    // (이미 진행 중인 동작을 다시 그릴 때는 그 순간의 칸부터 깐다: 한 프레임 동안 첫 칸이 비치지 않게)
    const sprite = h('div.sprite', { 'data-mood': key, style: `background-image:url(${s.uri});background-size:${s.frames * 100}% 100%;background-position:${firstPos(s, opt.since)} 0` });
    // 머리 장식은 스프라이트의 자식이라 자리 보정과 함께 움직인다(이동량을 두 번 더하지 않는다).
    let crown: HTMLElement | null = null;
    if (opt.crown && s.anchors) {
      const [x, y, r = 0] = s.anchors[0];
      crown = h('i.crown', { html: CROWN_SVG, style: `width:${opt.crownWidth || 26}%;left:${x}%;top:${y}%;transform:translate(-50%,-90%) rotate(${r}deg)` });
      sprite.appendChild(crown);
    }
    // 기본 수면: 뒤척이고 꼬리를 덮는 동안 z 가 떠오른다(동작 줄이기에서는 멈춘 그림).
    if (s.fx === 'sleep') sprite.append(h('i.fx-z', { 'aria-hidden': 'true' }, 'z'), h('i.fx-z.b', { 'aria-hidden': 'true' }, 'z'));
    box.appendChild(sprite);
    play(sprite, s, crown, opt.since);
  } else {
    box.appendChild(h('span.face', { style: `font-size:${Math.round((size || 110) * 0.64)}px` }, '🐿️'));
    if (PROP[mood]) box.appendChild(h('span.prop', { style: `font-size:${Math.round((size || 110) * 0.3)}px` }, PROP[mood]));
  }
  return box;
}

/** 처음 깔아 둘 칸의 가로 위치(%). 진행 중인 동작이면 지금 칸, 아니면 첫 칸. 동작 줄이기에서는 정지 칸 */
function firstPos(def: SpriteDef, since?: number): string {
  if (def.frames <= 1) return '0';
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const k = reduced ? Math.min(def.frames - 1, def.still || 0) : since ? frameAt(def, Math.max(0, Date.now() - since)) : 0;
  return k ? `${((k / (def.frames - 1)) * 100).toFixed(4)}%` : '0';
}

/**
 * 꿀벌 · 탐정 옷의 대기 동작(오늘 · 방 · 옷장 · 상점 미리보기 · 사건 수첩이 함께 쓴다).
 * 정해진 순서로 칸을 넘기고 숨을 쉰다. 꿀단지를 끌어안는 동안과 돋보기로 살피는 동안 반짝임이 뜬다(동작 줄이기에서는 0번 자세로 멈춘다).
 */
export function trioSprite(k: Exclude<TrioKey, 'sleep'>, since?: number): HTMLElement {
  const uri = CAST_ART[k];
  const def: SpriteDef = { uri, frames: 9, fps: 5.6, loop: true, size: 416, sequence: TRIO_SEQUENCE[k], breathe: TRIO_BREATHE[k], still: 0 };
  const sprite = h(
    'div.sprite',
    { 'data-mood': 'idle', 'data-fx': k, style: `background-image:url(${uri});background-size:900% 100%;background-position:${firstPos(def, since)} 0` },
    k === 'bee' ? [h('i.fx-spark.a', { 'aria-hidden': 'true' }), h('i.fx-spark.b', { 'aria-hidden': 'true' })] : h('i.fx-spark', { 'aria-hidden': 'true' }),
  );
  play(sprite, def, null, since);
  return sprite;
}

/** 스프라이트 시트 한 장을 프레임 단위로 재생하는 조각(친구 등) */
function strip(item: ShopItem, cls: string, style: string): HTMLElement {
  const frames = item.frames || 1;
  const sprite = h('div.sprite', { style: `background-image:url(${item.uri});background-size:${frames * 100}% 100%;background-position:0 0` });
  play(sprite, { frames, fps: item.fps || 5, loop: true });
  return h('div.' + cls, { style }, sprite);
}

/** 친구별 눈 감은 칸(기존 시트에서 고른다). 고슴도치는 대기 첫 칸을 그대로 쓴다 */
const NAP_FRAME: Record<string, number> = { 'friend.hedge': 0, 'friend.lamb': 6, 'friend.bunny': 4, 'friend.cat': 4, 'friend.retriever': 4, 'friend.maltipoo': 3 };

let napShown = false;

/** 잠든 잉수 곁의 친구: 눈 감은 한 칸으로 멈추고, 발치를 중심으로 잉수 쪽으로 5° 기운다. 새근새근 숨 쉬고 z 가 떠오른다(동작 줄이기에서는 멈춘 그림). */
function napFriend(item: ShopItem, style: string): HTMLElement {
  const frames = item.frames || 9;
  const k = NAP_FRAME[item.id] || 0;
  const sprite = h('div.sprite', { style: `background-image:url(${item.uri});background-size:${frames * 100}% 100%;background-position:${(k / (frames - 1)) * 100}% 0` });
  // 기대는 움직임은 잠든 뒤 처음 그릴 때만 보여 준다(자는 동안 다시 그려도 되풀이하지 않는다).
  const enter = !napShown;
  napShown = true;
  return h('div.friend.nap' + (enter ? '.enter' : ''), { style, 'data-nap': item.id }, sprite, h('i.zz', { 'aria-hidden': 'true' }, 'z'), h('i.zz.b', { 'aria-hidden': 'true' }, 'z'));
}

/** 친구 자리에서 한 번 재생하는 동작. 움직이는 시트가 없으면 정지 포즈로 대신한다. */
function friendAct(name: string, style: string, since?: number): HTMLElement {
  const s = SPRITES[name];
  if (!s) {
    const p = POSES[name];
    return h('div.friend.posing', { 'data-pose': name, style }, h('div.sprite.still', { style: `background-image:url(${p.uri});background-size:100% 100%;transform:translate(${p.shift[0]}%,${p.shift[1]}%)` }));
  }
  const sprite = h('div.sprite', { style: `background-image:url(${s.uri});background-size:${s.frames * 100}% 100%;background-position:0 0` });
  play(sprite, s, null, since);
  return h('div.friend.posing', { 'data-pose': name, style }, sprite);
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

/**
 * 업적 배지. 받은 업적만 제 그림을 보여 주고, 아직 받지 못했거나 비밀인 업적은 공통 잠금 배지를 보여 준다.
 * 그림은 장식이라 화면 낭독기에는 읽히지 않는다(이름과 달성 여부는 옆의 글이 알려 준다).
 */
export function badgeIcon(id: string, got: boolean): HTMLElement | null {
  // 배지 그림이 없는 것(시즌 기념장, 환영 선물 등)은 그리지 않는다. 받은 것을 잠금으로 보여 주면 안 된다.
  const uri = got ? BADGES[id] : BADGES.locked;
  return uri ? h('img.ach-badge' + (got ? '' : '.locked'), { src: uri, alt: '', 'aria-hidden': 'true', draggable: 'false', 'data-badge': got && BADGES[id] ? id : 'locked' }) : null;
}

/** 가게 그림(상점 버튼용) */
export function shopIcon(): HTMLElement | null {
  const uri = SHOP?.ui?.shop;
  return uri ? h('img.shop-ic', { src: uri, alt: '', 'aria-hidden': 'true', draggable: 'false' }) : null;
}

/** 아이템의 작은 그림(상점 목록용). 스프라이트는 첫 프레임만 보여준다. */
export function itemThumb(item: ShopItem): HTMLElement {
  if ((item.category === 'prop' || item.category === 'lamp') && item.uri) return h('span.thumb.prop', { style: `background-image:url(${item.uri})` });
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

/** 서재 그림의 기준 크기. 배치값은 이 크기의 px 로 적혀 있고, 화면에는 %로 옮긴다. */
const W = 960;
const H = 640;
const px = (v: number) => `${(v / W) * 100}%`;
const py = (v: number) => `${(v / H) * 100}%`;
/** 배치값이 없는 서재(자료가 빠진 빌드)를 위한 기본값: 달빛 서재 */
const ROOM = { floor: 532, offsetY: 22, lampX: 96, left: [211, 92] as [number, number], right: [869, 92] as [number, number] };

/**
 * 바닥선 위에 놓는 상자 하나(조명·소품). 그림은 상자 안에서 비율을 지키며 아래 가운데에 맞춘다.
 * 상자의 폭과 높이가 정해져 있어서 어떤 그림을 넣어도 옆 자리를 침범하지 않는다.
 */
function boxLayer(cls: string, item: ShopItem, center: number, floor: number, width: number, height: number, attrs: Record<string, string> = {}): HTMLElement {
  return h('i.' + cls, { ...attrs, style: `left:${px(center - width / 2)};width:${px(width)};height:${py(height)};bottom:${py(H - floor)};background-image:url(${item.uri})` });
}

/** 장착한 조명: auto 는 지금 서재의 기본 조명, none 은 조명 빼기 */
export function lampOf(catalog: ShopCatalog, pick: Look): ShopItem | undefined {
  const chosen = itemOf(catalog, pick.lamp);
  if (!chosen || chosen.mode === 'none') return undefined;
  const item = chosen.mode === 'auto' ? itemOf(catalog, itemOf(catalog, pick.theme)?.lamp || '') : chosen;
  return item?.uri ? item : undefined;
}

export const activeLook = (look?: Partial<Look>): Look => ({ ...DEFAULT_LOOK, ...(SHOP?.defaults || {}), ...(look || {}) });

/**
 * 잉수의 서재: 배경, 이펙트, 그림자, 잉수, 꼬마 친구를 서로 다른 레이어로 겹친다.
 * 자리는 모두 배경 그림 기준 %라서 화면 크기가 달라져도 방석 위 위치가 유지된다.
 * 잉수와 친구는 각자 자기 속도로 움직인다.
 * 배경이 없으면(그림을 빼고 빌드한 경우) 잉수만 가운데에 보여준다.
 */
export function studyBanner(mood: Mood, look?: Partial<Look>, opt: { nap?: 'bed' | 'plain'; outfit?: string; label?: string; action?: HTMLElement | null; glow?: boolean; decorOff?: string[]; dirt?: number; bath?: number; say?: string; sayFrom?: 'friend'; dust?: DustRun; friendPose?: string; since?: number; friendSince?: number; gift?: 'roll' | 'rest'; friendNames?: Record<string, string>; giftDelay?: number; onGift?: () => void } = {}): HTMLElement {
  const catalog: ShopCatalog | null = SHOP;
  const pick = activeLook(look);
  const theme = catalog ? itemOf(catalog, pick.theme) || itemOf(catalog, catalog.defaults.theme) : undefined;
  if (!catalog || !theme?.uri) return h('div.study.plain', { role: 'img', 'aria-label': opt.label || '잉수' }, mascot(mood, 132));
  const L = catalog.layout;
  const R = theme.room || ROOM;
  const baseFriend = itemOf(catalog, pick.friend);
  const friend = baseFriend && namedFriend(baseFriend, opt.friendNames);
  const effect = itemOf(catalog, pick.effect)?.effect;
  const hasFriend = !!friend?.uri;
  const who = mascot(mood, 0, { crown: effect === 'crown', crownWidth: L.crown?.width, since: opt.since, outfit: opt.outfit, dust: opt.dust });
  // 서재마다 책상 높이가 다르다: 기존 서재를 기준으로 잉수·친구·그림자를 같은 만큼 올리거나 내린다.
  const lift = (((L.base?.petOffsetY ?? ROOM.offsetY) - R.offsetY) / H) * 100;
  const bottom = (L.mascot.bottomByMood?.[spriteKey(mood) || mood] ?? L.mascot.bottom) + lift;
  const bathing = opt.bath !== undefined;
  // 욕조와 먼지는 방석 자리(잉수의 가운데 아래)에 둔다. 조명·소품·친구의 자리는 건드리지 않는다.
  const seatBottom = L.mascot.bottom + lift;
  const propR = itemOf(catalog, pick.propR);
  let propL = itemOf(catalog, pick.propL);
  // 서재에 딸린 무료 장식(크리스마스 방의 배경 트리): 그 자리가 비어 있고 치우지 않았을 때만 보여준다.
  let decor = false;
  if (theme.decor?.slot === 'propL' && !propL?.uri && !opt.decorOff?.includes(theme.id)) {
    const d = itemOf(catalog, theme.decor.item);
    if (d?.uri) {
      propL = d;
      decor = true;
    }
  }
  const crowded = hasFriend && !!propR?.uri ? L.crowded : undefined;
  const friendLeft = crowded ? crowded.friendLeft : L.friend.left;
  const mascotLeft = crowded ? crowded.mascotLeft : hasFriend ? L.mascot.leftWithFriend ?? L.mascot.left : L.mascot.left;
  // 방석 자리(잉수의 가운데): 친구가 있어 잉수가 옆으로 옮겨 앉아도 욕조와 먼지가 따라간다.
  const seatLeft = mascotLeft + L.mascot.width * 0.5;
  // 나란히 낮잠: 잉수가 자는 동안(sleep 그림일 때만) 친구가 눈을 감고 잉수 쪽으로 살짝 기댄다.
  // 겹치지 않게 잉수를 왼쪽으로 6px(곁에 둔 것이 없는 기본 잠은 14px), 친구를 오른쪽으로 11px 옮긴다(960px 기준, 찌삐삐의 여백 검수값).
  const nap = !!opt.nap && hasFriend && spriteKey(mood) === 'sleep' && !opt.friendPose && friend!.id in NAP_FRAME;
  if (!nap && spriteKey(mood) !== 'sleep') napShown = false;
  const napLeft = nap ? ((opt.nap === 'plain' ? 14 : 6) / W) * 100 : 0;
  const napRight = nap ? (11 / W) * 100 : 0;
  who.setAttribute('style', `left:${mascotLeft - napLeft}%;width:${L.mascot.width}%;bottom:${bottom}%`);
  who.removeAttribute('role');
  const lamp = lampOf(catalog, pick);
  const lampW = L.lamp?.width ?? 106;
  const propH = L.prop?.maxHeight ?? 108;
  const halo = L.halo;
  return h(
    'div.study',
    { style: `--study-aspect:${theme.aspect || 1.5}`, 'data-theme-id': theme.id, 'data-friend': friend?.id, 'data-effect': effect || 'none', 'data-props': `${pick.propL}|${pick.propR}`, 'data-lamp': lamp?.id || 'none' },
    h(
      'div.stage',
      { role: 'img', 'aria-label': opt.label || `${theme.name}의 잉수` },
      // 배경·캐릭터·이펙트를 각각 따로 합성되는 레이어로 둔다(이펙트가 움직여도 배경이 다시 그려지지 않게).
      h('i.bg', { style: `background-image:url(${theme.uri})` }),
      // 겹치는 순서: 배경 → 후광 → 조명 → 소품 → 잉수와 친구 → 이펙트
      // 후광은 움직이지 않는 그라디언트 한 장이다(깜빡임·블렌드 모드 없음). 조명을 빼면 함께 사라진다.
      lamp && halo && opt.glow !== false ? h('i.halo', { style: `left:${px(R.lampX + halo.dx)};bottom:${py(H - R.floor - halo.dy)};width:${halo.width}%;height:${halo.height}%` }) : null,
      lamp ? boxLayer('lamp', lamp, R.lampX + (lamp.shift || 0), R.floor, lampW, lamp.height || 150, { 'data-lamp': lamp.id }) : null,
      propL?.uri ? boxLayer('prop.l' + (decor ? '.decor' : ''), propL, R.left[0], R.floor, R.left[1], propH, { 'data-prop': propL.id }) : null,
      propR?.uri ? boxLayer('prop.r', propR, R.right[0], R.floor, R.right[1], propH, { 'data-prop': propR.id }) : null,
      L.shadow ? h('i.floor', { style: `left:${L.shadow.left}%;width:${L.shadow.width}%;bottom:${L.shadow.bottom + lift}%;height:${L.shadow.height}%` }) : null,
      who,
      hasFriend
        ? opt.friendPose && (SPRITES[opt.friendPose] || POSES[opt.friendPose])
          ? // 친구의 돌봄 동작(고슴도치 친구가 도토리를 내미는 장면). 한 번 재생하고 빈손인 마지막 컷에서 멈춘다. 끝나면 원래 친구 그림으로 돌아간다.
            friendAct(opt.friendPose, `left:${friendLeft}%;width:${L.friend.width}%;bottom:${L.friend.bottom + lift}%`, opt.friendSince)
          : nap
            ? napFriend(friend!, `left:${friendLeft + napRight}%;width:${L.friend.width}%;bottom:${L.friend.bottom + lift}%`)
            : strip(friend!, 'friend', `left:${friendLeft}%;width:${L.friend.width}%;bottom:${L.friend.bottom + lift}%`)
        : null,
      // 고슴도치 친구가 건넨 도토리: 방석 오른쪽 가장자리에 놓인다. 누르면 잉수에게 먹인다(44px 이상).
      opt.gift && hasFriend
        ? h(
            'button.gift' + (opt.gift === 'roll' ? '.roll' : ''),
            { type: 'button', id: 'gift', 'aria-label': `도토리를 잉수에게 건네기 · 선물한 친구 ${friend?.name || '밤송이'}`, style: `left:${seatLeft + L.mascot.width * 0.3}%;bottom:${seatBottom - 1}%;--from:${friendLeft - (seatLeft + L.mascot.width * 0.3)};--delay:${Math.max(0, Math.round(opt.giftDelay || 0))}ms`, onclick: (e: Event) => (e.stopPropagation(), opt.onGift?.()) },
            acornIcon(),
          )
        : null,
      // 목욕 그림은 욕조와 잉수가 합쳐진 한 컷이다. 문지른 만큼 욕조 앞쪽에만 거품을 더 얹는다.
      bathing ? h('i.suds-row', { 'aria-hidden': 'true', style: `left:${seatLeft}%;bottom:${seatBottom}%` }, Array.from({ length: Math.min(3, opt.bath || 0) * 3 }, (_, i) => h('em.suds', { style: `left:${4 + ((i * 29) % 84)}%;bottom:${((i * 17) % 60)}%;width:${12 + (i % 3) * 5}%` }))) : null,
      // 쓸기를 받는 자리: 욕조와 잉수를 덮는 넉넉한 투명 영역(44px 이상). 이 위에서 시작한 쓸기만 인식한다.
      bathing ? h('i.tub-hit', { id: 'tub', 'aria-hidden': 'true', style: `left:${seatLeft}%;bottom:${seatBottom}%` }) : null,
      // 얼굴의 얼룩은 그려진 그림으로만 보여준다(기존 모션에 추측해서 붙이지 않는다). 그런 그림이 아닐 때는 방석 둘레의 먼지로 알린다.
      opt.dirt && !bathing && !drawnDirty(mood) && mood !== 'towel' ? h('i.dust', { 'aria-hidden': 'true', style: `left:${seatLeft}%;bottom:${seatBottom}%` }, h('b'), h('b'), h('b')) : null,
      // 이펙트는 목욕하는 동안 잠시 쉰다.
      bathing ? null : effectLayer(effect),
      // 말풍선은 말하는 쪽 위에 둔다(친구의 대사는 친구 쪽으로, 서재 밖으로 나가지 않게).
      opt.say ? h('div.care-say' + (opt.sayFrom === 'friend' && hasFriend ? '.from-friend' : ''), { role: 'status', style: `left:${opt.sayFrom === 'friend' && hasFriend ? Math.min(64, friendLeft + L.friend.width / 2 - 8) : seatLeft}%` }, opt.say) : null,
    ),
    opt.action || null,
  );
}
