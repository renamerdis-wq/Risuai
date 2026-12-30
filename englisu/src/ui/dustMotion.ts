/**
 * 꼬질이 잉수의 세 동작 연결(대기 · 쓰다듬기 · 시무룩). 재생표는 쮠이 확인한 시안의 것이다.
 * 컷 번호는 세 시트를 이은 것이다: 대기 0–8(dustIdle) · 웃음 9–17(grin) · 시무룩 18–26(dirty). 값은 [컷, ms].
 * - 꼬질하기만 하면 대기를 되풀이한다. 쓰다듬으면 지금 대기 컷에서 0번으로 돌아온 뒤 웃음을 한 번만 보이고 대기로 돌아온다.
 * - 꼬질한 채 배고파지면 같은 복귀 뒤 진입 동작을 한 번 보이고 시무룩을 되풀이한다.
 * - 허기가 풀리면 지금 시무룩 컷에서 20번 쪽으로 한 칸씩 간 뒤 복귀 동작을 한 번 보이고 대기로 돌아온다.
 * 돌봄 수치와 상태 판정은 여기서 다루지 않는다(그림의 순서만 정한다).
 */
import { frameStyle, type StripDef } from './spritePlayer';

export type DustStep = [number, number];
export type DustLoop = 'idle' | 'sad';
export type DustMode = DustLoop | 'pat' | 'enter' | 'feed';
/** 한 번만 재생하는 구간(steps)과 그 뒤에 되풀이할 동작(then). at 은 시작한 시각(Date.now) */
export interface DustRun { mode: DustMode; steps: DustStep[]; then: DustLoop; at: number }

export const DUST_IDLE: DustStep[] = [[0, 650], [1, 160], [2, 400], [3, 70], [4, 110], [3, 70], [2, 200], [1, 140], [0, 140], [7, 160], [6, 140]];
export const DUST_PAT: DustStep[] = [[8, 70], [9, 80], [10, 150], [11, 115], [12, 100], [13, 95], [14, 90], [15, 90], [16, 90], [17, 250], [16, 90], [15, 85], [14, 90], [13, 100], [12, 110], [11, 135], [10, 165], [9, 80], [8, 70], [0, 320]];
export const DUST_SAD: DustStep[] = [[18, 1450], [19, 245], [20, 210], [21, 195], [22, 170], [23, 180], [24, 115], [25, 65], [26, 145], [25, 65], [24, 115], [23, 165], [22, 180], [21, 190], [20, 215], [19, 240]];
export const DUST_ENTER: DustStep[] = [[1, 130], [2, 130], [3, 85], [20, 160], [21, 190], [22, 190], [23, 180], [24, 120], [25, 75], [26, 155], [25, 85], [24, 125], [23, 180], [22, 180], [21, 190], [20, 210], [19, 235]];
export const DUST_FEED: DustStep[] = [[20, 120], [3, 80], [4, 110], [3, 75], [2, 140], [1, 140], [0, 300]];
/** 지금 대기 컷에서 0번으로 돌아오는 길(컷 0–7) */
export const DUST_BACK: number[][] = [[], [0], [1, 0], [2, 1, 0], [3, 2, 1, 0], [6, 0], [0], [0]];
export const DUST_BACK_MS = 55;
export const DUST_FEED_STEP_MS = 85;
const LOOP: Record<DustLoop, DustStep[]> = { idle: DUST_IDLE, sad: DUST_SAD };
const sum = (s: DustStep[]) => s.reduce((a, [, ms]) => a + ms, 0);

/** 되풀이 동작을 처음부터 */
export const dustLoop = (loop: DustLoop, now: number): DustRun => ({ mode: loop, steps: [], then: loop, at: now });

/** 지금 보여 줄 컷과, 실제로 하고 있는 동작(한 번 재생이 끝났으면 그 뒤의 되풀이) */
export function dustAt(run: DustRun, now: number): { frame: number; mode: DustMode } {
  let t = Math.max(0, now - run.at);
  for (const [frame, ms] of run.steps) {
    if (t < ms) return { frame, mode: run.mode };
    t -= ms;
  }
  const loop = LOOP[run.then];
  t %= sum(loop);
  for (const [frame, ms] of loop) {
    if (t < ms) return { frame, mode: run.then };
    t -= ms;
  }
  return { frame: loop[0][0], mode: run.then };
}

/** 동작 줄이기에서 보여 줄 대표 컷: 그 상태가 머무는 모습 */
export const dustStill = (run: DustRun): number => (run.then === 'sad' ? 18 : 0);

/** 지금 컷에서 대기 0번으로 돌아오는 구간(대기 컷이 아니면 바로 0번으로) */
const back = (frame: number): DustStep[] => (DUST_BACK[frame] || (frame === 0 ? [] : [0])).map((f) => [f, DUST_BACK_MS] as DustStep);

/** 쓰다듬기: 대기 중일 때만 웃음을 한 번 보인다. 반응 도중이거나 시무룩일 때는 그대로 둔다(겹치지 않는다) */
export function dustPat(run: DustRun, now: number): DustRun {
  const cur = dustAt(run, now);
  if (cur.mode !== 'idle') return run;
  return { mode: 'pat', steps: [...back(cur.frame), ...DUST_PAT], then: 'idle', at: now };
}

/** 꼬질한 채 배고파졌다: 대기 0번으로 돌아온 뒤 진입 동작을 한 번, 그 뒤 시무룩 */
export function dustHungry(run: DustRun, now: number): DustRun {
  const cur = dustAt(run, now);
  if (cur.mode === 'sad' || cur.mode === 'enter') return run;
  return { mode: 'enter', steps: [...back(cur.frame), ...DUST_ENTER], then: 'sad', at: now };
}

/** 허기가 풀렸다(여전히 꼬질하다): 시무룩 컷이면 20번 쪽으로 한 칸씩 간 뒤 복귀 동작, 아직 대기 컷이면 대기 자세로 바로 돌아온다 */
export function dustFed(run: DustRun, now: number): DustRun {
  const cur = dustAt(run, now);
  if (cur.mode !== 'sad' && cur.mode !== 'enter') return run;
  if (cur.frame < 18) return { mode: 'feed', steps: [...back(cur.frame), [0, 220]], then: 'idle', at: now };
  const path: DustStep[] = [];
  // 20번은 복귀 동작의 첫 컷이므로 여기서는 넣지 않는다(겹쳐 재생하지 않는다)
  for (let i = cur.frame; i !== 20; ) {
    i += Math.sign(20 - i);
    if (i !== 20) path.push([i, DUST_FEED_STEP_MS]);
  }
  return { mode: 'feed', steps: [...path, ...DUST_FEED], then: 'idle', at: now };
}

/** 컷 번호 → 시트 이름과 그 시트 안의 칸 */
export const DUST_SHEETS = ['dustIdle', 'grin', 'dirty'] as const;
export type DustSheet = (typeof DUST_SHEETS)[number];
export const dustCell = (frame: number): { sheet: DustSheet; cell: number } => ({ sheet: DUST_SHEETS[Math.floor(frame / 9)] || 'dustIdle', cell: frame % 9 });

/**
 * 세 시트의 스프라이트 요소 가운데 지금 컷의 것 하나만 보여 준다. 화면을 다시 그려도 run.at 이 같으면 이어서 재생한다.
 * 화면에서 빠지면 스스로 멈춘다. 동작 줄이기에서는 대표 컷에 머문다.
 */
export function playDust(els: Record<DustSheet, HTMLElement>, defs: Record<DustSheet, StripDef>, run: DustRun): void {
  let seen = false;
  let last = -1;
  let width = 0;
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = () => {
    const first = els.dustIdle;
    if (first.isConnected) seen = true;
    else if (seen) return;
    const box = first.parentElement;
    const w = box ? box.getBoundingClientRect().width : 0;
    if (w) {
      const cur = calm ? { frame: dustStill(run), mode: run.then as DustMode } : dustAt(run, Date.now());
      if (cur.frame !== last || Math.abs(w - width) > 0.01) {
        last = cur.frame;
        width = w;
        const { sheet, cell } = dustCell(cur.frame);
        const st = frameStyle(defs[sheet], cell, w, window.devicePixelRatio || 1);
        const s = els[sheet].style;
        s.width = s.height = `${st.cell}px`;
        s.backgroundSize = st.backgroundSize;
        s.backgroundPosition = st.backgroundPosition;
        s.transform = st.transform;
        for (const k of DUST_SHEETS) els[k].classList.toggle('off', k !== sheet);
        if (box) {
          box.dataset.dustFrame = String(cur.frame);
          box.dataset.dustMode = cur.mode;
        }
      }
    }
    if (!calm) requestAnimationFrame(tick);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
}
