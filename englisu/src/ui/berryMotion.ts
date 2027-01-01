/**
 * 딸기 소풍 옷의 대기 동작(V6 승인본). 숨쉬기 · 눈 깜빡임 · 꼬리 살랑 · 가끔 모자 고쳐 쓰기.
 * 재생표(src/data/berry-v6.json)는 승인본 1,050칸(25fps · 42초)을 [칸 번호, 이어지는 칸 수]로 묶은 것이다(scripts/berry-sheet.py 가 만든다).
 * 칸 번호: 대기 i(0–8) · 꼬리 j(0–5) 이면 i*6+j, 모자 N(1–8) 이면 53+N(이때 꼬리는 2번에 둔다).
 * 그림은 두 겹이다: 뒤의 꼬리와 앞의 몸(대기 또는 모자). 매 칸 두 겹을 함께 바꾼다. 중간 보간 · 교차 페이드는 하지 않는다.
 * 자리와 크기는 승인 영상(960×640 방)의 값이고, 잉수 상자(왼쪽 위 283.2,144 · 한 변 393.6)를 기준으로 옮겨 적었다:
 * 상자가 방마다 오르내리거나 친구 곁으로 옮겨 앉아도 두 겹이 함께 따라간다.
 */
import timeline from '../data/berry-v6.json';

export const BERRY_FPS = 25;
export const BERRY_FRAME_MS = 1000 / BERRY_FPS;
const RUNS = timeline.runs as [number, number][];
export const BERRY_FRAMES = RUNS.reduce((a, [, n]) => a + n, 0);
export const BERRY_MS = BERRY_FRAMES * BERRY_FRAME_MS;
/** 동작 줄이기에서 머무는 한 컷: o02(대기 0 · 꼬리 2) */
export const BERRY_STILL = 2;

export interface BerryCell { /** 모자 동작의 칸(0–7). 대기 중이면 없다 */ hat?: number; /** 대기 칸(0–8) */ idle: number; /** 꼬리 칸(0–5) */ tail: number }

/** 칸 번호 → 어느 그림의 몇 번째 칸인지 */
export function berryCell(code: number): BerryCell {
  return code >= 54 ? { hat: code - 54, idle: 0, tail: 2 } : { idle: Math.floor(code / 6), tail: code % 6 };
}
/** 승인본의 표기(o34 · hat3)로 */
export const berryName = (code: number): string => (code >= 54 ? `hat${code - 53}` : `o${Math.floor(code / 6)}${code % 6}`);

/** 시작한 뒤 지난 시간 → 재생표의 몇 번째 칸인지(0–1049). 42초 뒤에는 처음으로 이어진다 */
export const berryFrame = (elapsedMs: number): number => Math.floor(Math.max(0, elapsedMs) / BERRY_FRAME_MS) % BERRY_FRAMES;

/** 재생표의 n번째 칸에 보여 줄 칸 번호 */
export function berryCode(frame: number): number {
  let rest = ((frame % BERRY_FRAMES) + BERRY_FRAMES) % BERRY_FRAMES;
  for (const [code, n] of RUNS) {
    if (rest < n) return code;
    rest -= n;
  }
  return BERRY_STILL;
}

/** 승인 영상의 px 값(960×640 방). 상자 기준으로 옮길 때 쓴다 */
export const BERRY_BOX = { x: 283.2, y: 144, size: 393.6 };
export const BERRY_IDLE = { x: 312, y: 162, size: 384, cells: 9 };
export const BERRY_HAT = { x: 282, y: 169, size: 388, cells: 8 };
export const BERRY_TAIL = { y: 250, w: 229, h: 275, cells: 6 };
/** 꼬리의 왼쪽 자리(승인본의 식) */
export const berryTailX = (j: number): number => Math.round(282 + (196 + j) * 0.956);

/**
 * 재생의 시작 시각을 기억한다. 화면을 다시 그릴 때(이전 그림이 아직 화면에 있을 때)는 이어서 재생하고,
 * 다른 동작 · 다른 옷 · 다른 화면에서 돌아왔을 때와 먹기 · 교감처럼 위에 다른 그림이 올라왔다 내려간 뒤에는 처음부터 다시 시작한다.
 */
export const berryRun: { at: number; box: HTMLElement | null; hold: boolean; /** 개발 화면의 시험용: 이 칸에 멈춰 둔다 */ pin?: number } = { at: 0, box: null, hold: false };
export function berryStart(box: HTMLElement, now: number): number {
  if (!berryRun.box || !berryRun.box.isConnected || berryRun.hold) berryRun.at = now;
  berryRun.hold = false;
  berryRun.box = box;
  return berryRun.at;
}

type Layers = { tail: HTMLElement; idle: HTMLElement; hat: HTMLElement };

/** 지금 칸을 두 겹에 한꺼번에 적용한다(크기와 자리는 기기 픽셀에 맞춘다: 칸 사이가 비쳐 보이지 않게) */
export function berryApply(els: Layers, code: number, boxWidth: number, dpr: number): void {
  const c = berryCell(code);
  const u = boxWidth / BERRY_BOX.size;
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  const put = (el: HTMLElement, x: number, y: number, w: number, h: number, cells: number, cell: number) => {
    const cw = Math.max(1 / dpr, snap(w * u));
    const ch = Math.max(1 / dpr, snap(h * u));
    const s = el.style;
    s.left = `${snap((x - BERRY_BOX.x) * u)}px`;
    s.top = `${snap((y - BERRY_BOX.y) * u)}px`;
    s.width = `${cw}px`;
    s.height = `${ch}px`;
    s.backgroundSize = `${cw * cells}px ${ch}px`;
    s.backgroundPosition = `${-cell * cw}px 0px`;
  };
  put(els.tail, berryTailX(c.tail), BERRY_TAIL.y, BERRY_TAIL.w, BERRY_TAIL.h, BERRY_TAIL.cells, c.tail);
  if (c.hat !== undefined) put(els.hat, BERRY_HAT.x, BERRY_HAT.y, BERRY_HAT.size, BERRY_HAT.size, BERRY_HAT.cells, c.hat);
  else put(els.idle, BERRY_IDLE.x, BERRY_IDLE.y, BERRY_IDLE.size, BERRY_IDLE.size, BERRY_IDLE.cells, c.idle);
  els.hat.classList.toggle('off', c.hat === undefined);
  els.idle.classList.toggle('off', c.hat !== undefined);
}

/** 처음 그릴 때의 자리와 칸(%로 깔아 둔다. 재생기가 곧 기기 픽셀에 맞춘 값으로 바꾼다) */
export function berryInitial(code: number): Record<keyof Layers, string> {
  const c = berryCell(code);
  const pc = (v: number) => `${((v / BERRY_BOX.size) * 100).toFixed(4)}%`;
  const css = (x: number, y: number, w: number, h: number, cells: number, cell: number) => `left:${pc(x - BERRY_BOX.x)};top:${pc(y - BERRY_BOX.y)};width:${pc(w)};height:${pc(h)};background-size:${cells * 100}% 100%;background-position:${cells > 1 ? ((cell / (cells - 1)) * 100).toFixed(4) : 0}% 0`;
  return {
    tail: css(berryTailX(c.tail), BERRY_TAIL.y, BERRY_TAIL.w, BERRY_TAIL.h, BERRY_TAIL.cells, c.tail),
    idle: css(BERRY_IDLE.x, BERRY_IDLE.y, BERRY_IDLE.size, BERRY_IDLE.size, BERRY_IDLE.cells, c.hat === undefined ? c.idle : 0),
    hat: css(BERRY_HAT.x, BERRY_HAT.y, BERRY_HAT.size, BERRY_HAT.size, BERRY_HAT.cells, c.hat ?? 0),
  };
}

/**
 * 두 겹을 재생표대로 넘긴다. 화면에서 빠지면 스스로 멈춘다(예약해 둔 것이 남지 않는다).
 * 먹기 · 교감 · 같이 먹기처럼 다른 그림이 위에 올라와 가려진 동안에는 넘기지 않고, 내려가면 처음부터 다시 시작한다.
 * 동작 줄이기에서는 한 컷(o02)에 머문다.
 */
export function playBerry(box: HTMLElement, els: Layers): void {
  let seen = false;
  let last = -1;
  let width = 0;
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = () => {
    if (box.isConnected) seen = true;
    else if (seen) return;
    const covered = box.classList.contains('snacking') || box.classList.contains('touching') || !!box.closest('.duet-on');
    if (covered) {
      if (berryRun.box === box) berryRun.hold = true;
      // 가려진 동안 첫 칸으로 돌려 둔다: 다시 드러나는 순간에 가려지기 전의 칸(모자 동작 등)이 한 번 비치지 않게.
      if (last !== -2) {
        const w = box.getBoundingClientRect().width;
        if (w) {
          last = -2;
          width = w;
          const first = calm ? BERRY_STILL : berryCode(0);
          berryApply(els, first, w, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
          box.dataset.berryFrame = '0';
          box.dataset.berryCell = berryName(first);
        }
      }
    } else {
      if (berryRun.hold && berryRun.box === box) {
        berryRun.hold = false;
        berryRun.at = Date.now();
      }
      const w = box.getBoundingClientRect().width;
      if (w) {
        const frame = calm ? 0 : berryRun.pin !== undefined ? berryRun.pin : berryFrame(Date.now() - berryRun.at);
        const code = calm ? BERRY_STILL : berryCode(frame);
        if (frame !== last || Math.abs(w - width) > 0.01) {
          last = frame;
          width = w;
          berryApply(els, code, w, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
          box.dataset.berryFrame = String(frame);
          box.dataset.berryCell = berryName(code);
        }
      }
    }
    if (!calm || !width) requestAnimationFrame(tick);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
}
