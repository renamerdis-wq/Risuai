/**
 * 많이 배고픈 잉수의 반복 동작(쮠 승인 영상의 프레임 순서). 기존 두 시트(starving · hungry)를 번갈아 쓴다:
 * 가끔 바구니를 흔들고, 틈틈이 눈을 깜빡이며 고개를 움직인다. 1틱은 1/30초, 전체 620틱을 되풀이한다.
 * hungry 시트는 원본 416px 기준으로 3px 아래에 그려 발을 맞춘다.
 * 동작 줄이기에서는 쓰지 않는다(부르는 쪽이 기존 정지 그림을 쓴다). 화면에서 빠지면 스스로 멈춘다.
 */
import { frameStyle, type StripDef } from './spritePlayer';

export const BASKET_FPS = 30;
export const BASKET_STEPS: { sheet: 'starving' | 'hungry'; frames: number[]; ticks: number[] }[] = [{"sheet":"starving","frames":[0,1,2,3,4,5,6,7,8,0],"ticks":[9,5,5,4,4,4,5,9,15,9]},{"sheet":"hungry","frames":[0,1,2,3,4,5,4,3,1,0],"ticks":[13,5,4,7,13,8,14,9,10,14]},{"sheet":"starving","frames":[0,8,0],"ticks":[12,14,12]},{"sheet":"hungry","frames":[0,1,3,4,3,2,1,0],"ticks":[14,11,12,14,5,4,7,11]},{"sheet":"starving","frames":[0,1,2,3,4,5,6,7,8,0],"ticks":[9,5,5,4,4,4,5,9,15,9]},{"sheet":"hungry","frames":[0,1,2,3,4,5,4,3,1,0],"ticks":[13,5,4,7,13,8,14,9,10,14]},{"sheet":"starving","frames":[0,8,0],"ticks":[12,14,12]},{"sheet":"hungry","frames":[0,1,3,4,3,2,1,0],"ticks":[14,11,12,14,5,4,7,11]},{"sheet":"hungry","frames":[1,3,4,3,1,0],"ticks":[8,10,9,12,10,7]}];
/** 펼친 순서: [시트, 칸, 이 칸이 끝나는 틱] */
const LINE: [('starving' | 'hungry'), number, number][] = [];
let total = 0;
for (const s of BASKET_STEPS) for (let i = 0; i < s.frames.length; i++) LINE.push([s.sheet, s.frames[i], (total += s.ticks[i])]);
export const BASKET_TICKS = total;
/** hungry 시트를 아래로 내리는 양(원본 416px 기준) */
export const HUNGRY_DROP = 3;

/** 지난 시간(ms)에 보여 줄 시트와 칸(순수 함수) */
export function basketAt(elapsedMs: number): { sheet: 'starving' | 'hungry'; frame: number } {
  const tick = Math.floor((Math.max(0, elapsedMs) / 1000) * BASKET_FPS) % BASKET_TICKS;
  for (const [sheet, frame, end] of LINE) if (tick < end) return { sheet, frame };
  return { sheet: LINE[0][0], frame: LINE[0][1] };
}

/**
 * 두 시트의 스프라이트 요소를 번갈아 보여 준다. crowns 는 시트마다 머리 기준점을 따라가는 요소들이다.
 * since 는 동작이 시작된 시각(Date.now): 화면을 다시 그려도 처음부터 되풀이하지 않는다.
 */
export function playBasket(els: Record<'starving' | 'hungry', HTMLElement>, defs: Record<'starving' | 'hungry', StripDef>, crowns: Partial<Record<'starving' | 'hungry', HTMLElement | null>> = {}, since = Date.now()): void {
  let seen = false;
  let last = '';
  let width = 0;
  const tick = () => {
    const a = els.starving;
    if (a.isConnected) seen = true;
    else if (seen) return;
    const box = a.parentElement;
    const w = box ? box.getBoundingClientRect().width : 0;
    if (w) {
      const cur = basketAt(Date.now() - since);
      const key = cur.sheet + ':' + cur.frame;
      if (key !== last || Math.abs(w - width) > 0.01) {
        last = key;
        width = w;
        const def = cur.sheet === 'hungry' ? { ...defs.hungry, offset: (defs.hungry.offset || Array.from({ length: defs.hungry.frames }, () => [0, 0])).map(([x, y]) => [x, y + HUNGRY_DROP]) } : defs.starving;
        const st = frameStyle(def, cur.frame, w, window.devicePixelRatio || 1);
        const el = els[cur.sheet];
        const s = el.style;
        s.width = s.height = `${st.cell}px`;
        s.backgroundSize = st.backgroundSize;
        s.backgroundPosition = st.backgroundPosition;
        s.transform = st.transform;
        const crown = crowns[cur.sheet];
        if (crown && st.crown) ((crown.style.left = st.crown.left), (crown.style.top = st.crown.top), (crown.style.transform = st.crown.transform));
        // 같은 순간에 한 시트만 보인다
        els.starving.classList.toggle('off', cur.sheet !== 'starving');
        els.hungry.classList.toggle('off', cur.sheet !== 'hungry');
        a.dataset.sheet = cur.sheet;
        a.dataset.frame = String(cur.frame);
        a.dataset.t = String(Math.round(Date.now() - since));
      }
    }
    requestAnimationFrame(tick);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
}
