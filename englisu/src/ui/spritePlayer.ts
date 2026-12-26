/**
 * 스프라이트 재생기. 화면에 있는 모든 스프라이트를 requestAnimationFrame 하나로 돌린다.
 *
 * 프레임 번호 하나를 정한 뒤 그 번호로 ① 보여줄 그림 ② 자리 보정 ③ 머리 장식 좌표를
 * 같은 순간에 한꺼번에 바꾼다. (예전에는 그림 넘기기와 자리 보정이 서로 다른 CSS 애니메이션이라
 * 한 프레임씩 어긋나면 몸통과 발이 떨려 보였다.)
 *
 * 서브픽셀 떨림을 막기 위해 프레임 한 칸의 크기와 모든 이동량을 기기 픽셀에 맞춰 반올림한다.
 * 칸 크기가 147.6px 처럼 어중간하면 프레임마다 그림이 서로 다른 위치에서 보간되어 미세하게 흔들린다.
 *
 * 요소가 화면에서 사라지면 목록에서 빼고, 남은 것이 없으면 멈춘다.
 * 플러그인 화면이 숨겨지면 브라우저가 requestAnimationFrame 을 멈추므로 따로 할 일이 없다.
 */
export interface StripDef {
  frames: number;
  fps: number;
  loop: boolean;
  /** 끝까지 갔다가 되돌아오는 왕복 재생 */
  alternate?: boolean;
  /** 프레임별 자리 보정 [dx, dy] (원본 프레임 px 기준) */
  offset?: number[][];
  /** 프레임별 머리 기준점 [x%, y%, 기울기°] */
  anchors?: number[][];
  /** 원본 프레임 한 변의 px */
  size?: number;
  /** 반복하지 않는 동작을 몇 번 보여줄지(기본 2) */
  plays?: number;
  /** 동작 줄이기에서 보여줄 프레임(기본 0) */
  still?: number;
  /** 컷마다 보여줄 시간(ms). 있으면 fps 대신 쓴다 */
  durations?: number[];
  /** 정해진 순서로 넘긴다: [칸 번호, 유지할 틱 수]의 목록(1틱 = 1/30초). 있으면 fps · durations 대신 쓰고 끝없이 되풀이한다 */
  sequence?: [number, number][];
  /** 숨쉬기: [12초 동안의 횟수, 키가 늘어나는 비율, 폭이 줄어드는 비율]. 발치를 중심으로 움직인다 */
  breathe?: [number, number, number];
}

/** 반복하지 않는 동작을 몇 번 보여주고 멈출지 */
const PLAYS = 2;

/**
 * 지난 시간으로 프레임 번호를 정한다(순수 함수).
 * - 반복: 0,1,…,N-1,0,…
 * - 왕복: 0,1,…,N-1,N-2,…,1,0,1,… (양 끝 프레임을 두 번 보여주지 않는다)
 * - 반복 안 함: 두 번 보여준 뒤 마지막 프레임에서 멈춘다
 */
export function frameAt(def: Pick<StripDef, 'frames' | 'fps' | 'loop' | 'alternate' | 'plays' | 'durations' | 'sequence'>, elapsedMs: number): number {
  const n = def.frames;
  if (n <= 1) return 0;
  // 정해진 순서(칸 번호와 틱 수): 한 주기를 되풀이한다.
  if (def.sequence && def.sequence.length) {
    const total = def.sequence.reduce((a, [, k]) => a + k, 0);
    let rest = Math.floor((Math.max(0, elapsedMs) / 1000) * 30) % total;
    for (const [frame, ticks] of def.sequence) {
      if (rest < ticks) return Math.min(n - 1, frame);
      rest -= ticks;
    }
    return Math.min(n - 1, def.sequence[0][0]);
  }
  // 컷마다 시간이 다른 동작: 누적 시간으로 찾는다(반복하지 않으면 정해진 횟수 뒤 마지막 컷에서 멈춘다).
  if (def.durations && def.durations.length === n) {
    const total = def.durations.reduce((a, b) => a + b, 0);
    const t = Math.max(0, elapsedMs);
    if (!def.loop && t >= (def.plays || PLAYS) * total) return n - 1;
    let rest = t % total;
    for (let i = 0; i < n; i++) {
      if (rest < def.durations[i]) return i;
      rest -= def.durations[i];
    }
    return n - 1;
  }
  const step = Math.max(0, Math.floor((elapsedMs / 1000) * def.fps));
  const plays = def.plays || PLAYS;
  if (def.alternate) {
    const period = 2 * (n - 1);
    const k = def.loop ? step % period : Math.min(step, plays * period);
    const m = k % period;
    return m < n ? m : period - m;
  }
  if (def.loop) return step % n;
  return step >= plays * n ? n - 1 : step % n;
}

/** 값을 기기 픽셀 격자에 맞춘다 */
export const snap = (css: number, dpr: number): number => Math.round(css * dpr) / dpr;

export interface FrameStyle {
  /** 프레임 한 칸의 크기(CSS px, 기기 픽셀에 맞춤) */
  cell: number;
  backgroundSize: string;
  backgroundPosition: string;
  transform: string;
  crown?: { left: string; top: string; transform: string };
}

/** 프레임 번호 하나로 그림·보정·머리 장식의 값을 함께 계산한다(순수 함수). */
/** 숨쉬기의 지금 크기 [가로 배율, 세로 배율](순수 함수). 숨쉬기가 없으면 [1, 1] */
export function breathAt(def: Pick<StripDef, 'breathe'>, elapsedMs: number): [number, number] {
  if (!def.breathe) return [1, 1];
  const [times, up, narrow] = def.breathe;
  const k = (1 - Math.cos((Math.PI * 2 * times * Math.max(0, elapsedMs)) / 12000)) / 2;
  return [1 - narrow * k, 1 + up * k];
}

export function frameStyle(def: StripDef, frame: number, boxWidth: number, dpr: number): FrameStyle {
  const cell = Math.max(1 / dpr, snap(boxWidth, dpr));
  const size = def.size || 416;
  const [dx, dy] = def.offset?.[frame] || [0, 0];
  const tx = snap((dx / size) * cell, dpr);
  const ty = snap((dy / size) * cell, dpr);
  const a = def.anchors?.[frame];
  return {
    cell,
    backgroundSize: `${cell * def.frames}px ${cell}px`,
    backgroundPosition: `${-frame * cell}px 0px`,
    transform: tx || ty ? `translate(${tx}px,${ty}px)` : 'none',
    crown: a ? { left: `${a[0]}%`, top: `${a[1]}%`, transform: `translate(-50%,-90%) rotate(${a[2] || 0}deg)` } : undefined,
  };
}

interface Playing {
  el: HTMLElement;
  def: StripDef;
  crown?: HTMLElement | HTMLElement[] | null;
  start: number;
  frame: number;
  width: number;
  seen: boolean;
  /** 이미 시작된 동작을 이어서 그릴 때: 시작한 시각(Date.now) */
  since?: number;
}

const playing = new Set<Playing>();
let raf = 0;
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function apply(p: Playing, frame: number, elapsed = 0): void {
  const box = p.el.parentElement;
  const width = box ? box.getBoundingClientRect().width : 0;
  if (!width) return; // 아직 화면에 놓이지 않았다
  const st = frameStyle(p.def, frame, width, window.devicePixelRatio || 1);
  const s = p.el.style;
  // 같은 프레임 번호로 계산한 값을 한꺼번에 넣는다.
  s.width = s.height = `${st.cell}px`;
  s.backgroundSize = st.backgroundSize;
  s.backgroundPosition = st.backgroundPosition;
  // 숨쉬기는 자리 보정 뒤에 발치(392/416)를 중심으로 늘린다.
  const [bx, by] = still() ? [1, 1] : breathAt(p.def, elapsed);
  s.transformOrigin = p.def.breathe ? '50% 94.2%' : '';
  s.transform = bx === 1 && by === 1 ? st.transform : `${st.transform === 'none' ? '' : st.transform + ' '}scale(${bx.toFixed(4)},${by.toFixed(4)})`;
  if (p.crown && st.crown) {
    // 머리 기준점을 따라가는 요소들(왕관, 볼 얼룩 등)을 같은 프레임 번호로 함께 옮긴다.
    for (const f of Array.isArray(p.crown) ? p.crown : [p.crown]) {
      f.style.left = st.crown.left;
      f.style.top = st.crown.top;
      f.style.transform = st.crown.transform;
    }
  }
  p.el.dataset.frame = String(frame);
  p.frame = frame;
  p.width = width;
}

function tick(now: number): void {
  raf = 0;
  for (const p of playing) {
    if (!p.el.isConnected) {
      // 한 번이라도 화면에 붙었다가 떨어졌으면 끝난 것이다.
      if (p.seen) playing.delete(p);
      continue;
    }
    if ((p as Playing & { held?: boolean }).held) continue;
    if (!p.seen) {
      p.seen = true;
      // 화면을 다시 그려도 진행 중인 동작이 처음부터 되풀이되지 않게 한다.
      p.start = p.since ? now - Math.max(0, Date.now() - p.since) : now;
      p.frame = -1;
    }
    const frame = still() ? Math.min(p.def.frames - 1, p.def.still || 0) : frameAt(p.def, now - p.start);
    // 프레임이 바뀌었을 때만 손댄다. 크기가 달라졌으면(화면 회전 등) 같은 프레임이라도 다시 맞춘다.
    // 숨쉬는 동작은 칸이 그대로여도 크기가 조금씩 바뀌므로 매번 다시 맞춘다(동작 줄이기에서는 하지 않는다).
    if (frame !== p.frame || (p.def.breathe && !still()) || (p.el.parentElement && Math.abs(p.el.parentElement.getBoundingClientRect().width - p.width) > 0.01)) apply(p, frame, now - p.start);
  }
  if (playing.size) raf = requestAnimationFrame(tick);
}

/** 스프라이트 요소를 재생 목록에 올린다. 요소가 화면에서 사라지면 저절로 빠진다. */
export function play(el: HTMLElement, def: StripDef, crown?: HTMLElement | HTMLElement[] | null, since?: number): void {
  playing.add({ el, def, crown, start: 0, frame: -1, width: 0, seen: false, since });
  if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(tick);
}

/** 시험·점검용: 재생 중인 스프라이트 수와, 특정 프레임을 강제로 그리는 손잡이 */
export const debug = {
  count: () => playing.size,
  show(el: HTMLElement, frame: number): void {
    for (const p of playing) if (p.el === el) apply(p, frame);
  },
  pause(el: HTMLElement): void {
    for (const p of playing) if (p.el === el) (p as Playing & { held?: boolean }).held = true;
  },
  /** 멈춰 둔 스프라이트에 프레임 하나를 그린다 */
  force(el: HTMLElement, frame: number): void {
    for (const p of playing) if (p.el === el) apply(p, frame);
  },
};
