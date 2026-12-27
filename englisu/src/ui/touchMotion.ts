/**
 * 의상 교감 동작(딸기 소풍 v3: 볼 콕 · 꼬옥 안기 · 머리 쓱쓱 · 꼬리 톡)의 순서와 판정.
 * 순서 · 시간 · 대사 · 크기 보정은 찌삐삐의 승인본(docs/meet/strawberry/app/motion.js)의 값이다.
 * 시간으로 칸을 구하므로 화면이 다시 그려져도 이어서 재생할 수 있다.
 */
export type TouchKind = 'poke' | 'pat' | 'hug' | 'tail';

export type TouchSet = 'base' | 'bee' | 'strawberry' | 'detective';
type Seq = Record<TouchKind, [number, number][]>;
type Lines = Record<TouchKind, Record<number, string>>;

/** [칸, 밀리초] · 딸기 소풍(꿀벌도 안기를 빼고 같다) */
export const TOUCH_SEQ: Seq = {
  poke: [[1, 135], [2, 100], [3, 225], [4, 270], [5, 170], [6, 345], [7, 135], [8, 250]],
  tail: [[1, 100], [0, 80], [1, 110], [2, 180], [3, 220], [4, 160], [5, 680], [4, 170], [6, 245], [7, 400], [8, 260]],
  hug: [[0, 240], [1, 310], [2, 490], [3, 180], [4, 220], [5, 1200], [6, 420], [1, 250], [7, 240], [8, 260]],
  pat: [[1, 130], [2, 140], [3, 100], [4, 95], [5, 300], [4, 95], [3, 100], [2, 110], [6, 95], [7, 100], [8, 340], [7, 110], [6, 110], [2, 260], [1, 140]],
};
/** 그 칸이 처음 나올 때의 한마디 */
export const TOUCH_LINES: Lines = {
  poke: { 1: '응?', 3: '앗, 간지러워!', 5: '딸기처럼 빨개졌어!' },
  tail: { 2: '응?!', 5: '꼬리에 뭐가 닿았는데…', 6: '너였구나!' },
  hug: { 0: '바구니는 잠깐 여기 두고…', 2: '이리 와!', 5: '꼬오옥…', 6: '따뜻해…' },
  pat: { 1: '으응…', 2: '헤헤, 좋아…' },
};
/**
 * 옷마다의 순서 · 대사 · 대기 그림과 이어지게 하는 자리 맞춤(fit).
 * - 순서와 대사: 딸기 · 꿀벌은 각 motion.js, 기본은 docs/meet/touch 의 시안 네 장(볼 콕 · 안기 · 꼬리 톡)의 값.
 *   기본의 쓰다듬기 순서는 따로 주어지지 않아 의상과 같은 순서를 쓴다(칸의 뜻이 같다).
 * - fit: 교감 시트와 앱의 대기 시트가 겹치도록 옮기는 값(416 기준 px). 찌삐삐의 안내(기본은 대기를 16px 왼쪽으로 = 교감을 16px 오른쪽으로,
 *   꿀벌은 교감이 약 10px 오른쪽)와 두 시트의 첫 칸을 겹쳐 잰 값(기본 +14, 꿀벌 −14, 딸기 −12)을 함께 보고 정했다.
 *   딸기는 교감 그림이 대기 그림보다 약 3% 작아(키 363 대 375) 발밑을 기준으로 1.03배 키운다.
 */
export const TOUCH_SETS: Record<TouchSet, { seq: Seq; lines: Lines; followMs: number; followLine: string; fit: { dx: number; dy: number; scale: number }; still?: Partial<Record<TouchKind, number>> }> = {
  strawberry: { seq: TOUCH_SEQ, lines: TOUCH_LINES, followMs: 68, followLine: '손이 포근해…', fit: { dx: -12, dy: 3, scale: 1.03 } },
  bee: {
    seq: { ...TOUCH_SEQ, hug: [[0, 240], [1, 310], [2, 490], [3, 180], [4, 220], [5, 1200], [6, 420], [7, 240], [8, 260]] },
    lines: { ...TOUCH_LINES, poke: { 1: '응?', 3: '앗, 간지러워!', 5: '헤헤, 한 번 더!' }, hug: { 0: '꿀단지는 잠깐 여기 두고…', 2: '이리 와!', 5: '꼬오옥…', 6: '따뜻해…' } },
    followMs: 68,
    followLine: '손이 포근해…',
    fit: { dx: -12, dy: 0, scale: 1 },
  },
  // 꼬마 탐정 v4(docs/meet/detective/app/motion.js): 볼 콕은 0~8을 한 번씩. 시트가 앱의 탐정 대기와 이미 겹쳐서(첫 칸을 겹쳐 재면 1~4px 차이) 자리 맞춤이 없다.
  detective: {
    seq: {
      poke: [[0, 75], [1, 145], [2, 110], [3, 95], [4, 240], [5, 255], [6, 220], [7, 100], [8, 310]],
      tail: [[1, 150], [2, 180], [3, 220], [4, 160], [5, 680], [4, 115], [3, 100], [6, 315], [7, 400], [8, 260]],
      hug: [[0, 240], [1, 310], [2, 490], [3, 180], [4, 220], [5, 1200], [6, 420], [7, 240], [8, 260]],
      pat: TOUCH_SEQ.pat,
    },
    lines: { poke: { 1: '응?', 4: '으읍!', 6: '볼에 지문 남았어!' }, tail: { 2: '응?!', 5: '꼬리를 톡 친 범인은…', 6: '찾았다, 너지!' }, hug: { 0: '수사는 잠깐 쉬고…', 2: '이리 와!', 5: '꼬오옥…', 6: '따뜻해…' }, pat: TOUCH_LINES.pat },
    followMs: 68,
    followLine: '손이 포근해…',
    fit: { dx: 0, dy: 0, scale: 1 },
    still: { poke: 5 },
  },
  base: {
    seq: {
      poke: [[1, 115], [2, 85], [3, 190], [4, 205], [5, 155], [6, 275], [7, 125], [8, 180]],
      tail: [[1, 95], [0, 70], [1, 90], [2, 165], [3, 200], [4, 140], [5, 690], [4, 145], [6, 215], [7, 485], [8, 340]],
      hug: [[1, 150], [2, 430], [3, 160], [4, 190], [5, 1200], [6, 370], [7, 200], [8, 240]],
      pat: TOUCH_SEQ.pat,
    },
    lines: { poke: { 1: '응?!', 4: '히힛, 간지러워!' }, tail: { 2: '응?!', 5: '…누가 톡 했지?', 6: '너였구나!' }, hug: { 2: '이리 와!', 5: '꼬오옥…', 7: '헤헤, 따뜻하다!' }, pat: { 1: '으응… 좋아…', 2: '헤헤… 손이 따뜻해!' } },
    followMs: 52,
    followLine: '으응… 좋아…',
    fit: { dx: 16, dy: 0, scale: 1 },
  },
};
/** 동작 줄이기: 대표 칸 하나를 잠깐 보여 준다 */
export const TOUCH_STILL: Record<TouchKind, number> = { pat: 2, poke: 4, hug: 5, tail: 5 };
export const STILL_MS = 1450;
export const HUG_PRESS_MS = 600;
/** 쓱쓱: 손 위치(-3..3)에 따른 칸, 한 칸 옮기는 간격 */
export const FOLLOW_FRAMES = [5, 4, 3, 2, 6, 7, 8];

export interface TouchState {
  /** 어느 옷의 동작인지 */
  set: TouchSet;
  kind: TouchKind;
  /** 시작한 때(ms) */
  at: number;
  /** 안기: 아직 누르고 있는지, 손을 뗀 때 */
  held?: boolean;
  releasedAt?: number;
  /** 손을 따라가는 쓱쓱 */
  follow?: { pos: number; target: number; stepAt: number; down: boolean; upAt?: number; /** 마지막으로 손이 움직인 때 */ moveAt?: number };
  /** 동작 줄이기 */
  still?: boolean;
  /** 마지막으로 말한 칸(같은 대사를 되풀이하지 않게) */
  said?: string;
}

export interface TouchFrame {
  frame: number;
  done: boolean;
  /** 지금 칸의 대사(있으면) */
  line?: string;
}

/** 지금 보여 줄 칸. now 는 ms */
export function touchFrame(st: TouchState, now: number): TouchFrame {
  const el = now - st.at;
  const set = TOUCH_SETS[st.set];
  const lineAt = (k: TouchKind, upTo: number) => { let out: string | undefined; for (const [f] of set.seq[k]) { if (set.lines[k][f]) out = set.lines[k][f]; if (f === upTo) break; } return out; };
  const stillFrame = set.still?.[st.kind] ?? TOUCH_STILL[st.kind];
  if (st.still) return { frame: stillFrame, done: el >= STILL_MS, line: lineAt(st.kind, stillFrame) };
  if (st.follow) {
    const f = st.follow;
    if (el < 115) return { frame: 1, done: false, line: set.followLine };
    if (!f.down && f.pos === 0 && f.upAt !== undefined) {
      const back = now - f.upAt;
      // 가운데로 돌아온 뒤 잠깐 머물고(2번) 눈을 뜨며(1번) 끝난다
      return back < 200 ? { frame: 2, done: false } : back < 330 ? { frame: 1, done: false } : { frame: 1, done: true };
    }
    return { frame: FOLLOW_FRAMES[f.pos + 3], done: false };
  }
  const seq = set.seq[st.kind];
  let t = 0;
  for (let i = 0; i < seq.length; i++) {
    let [frame, ms] = seq[i];
    // 안기의 5번 칸: 최소 1.2초, 누르고 있는 동안은 계속
    if (st.kind === 'hug' && frame === 5) {
      const start = st.at + t;
      const end = st.held ? Infinity : Math.max(start + ms, st.releasedAt ?? 0);
      if (now < end) return { frame, done: false, line: set.lines.hug[5] };
      ms = end - start;
    }
    if (el < t + ms) return { frame, done: false, line: set.lines[st.kind][frame] };
    t += ms;
  }
  return { frame: 0, done: true };
}

/** 쓱쓱: 시간이 흐른 만큼 손 쪽으로 한 칸씩 다가간다 */
export function followStep(st: TouchState, now: number): void {
  const f = st.follow;
  if (!f) return;
  const ms = TOUCH_SETS[st.set].followMs;
  while (now - f.stepAt >= ms) {
    f.stepAt += ms;
    const aim = f.down ? f.target : 0;
    f.pos += Math.sign(aim - f.pos);
    if (!f.down && f.pos === 0 && f.upAt === undefined) f.upAt = f.stepAt;
  }
}
export const followTarget = (x: number) => Math.round(Math.max(-3, Math.min(3, (x - 0.47) * 10)));

/** 톡 누른 자리(그림 상자 안의 비율 0..1)로 동작을 고른다: 오른쪽 꼬리 · 화면 왼쪽 볼 · 나머지는 쓰다듬기 */
export function zoneOf(x: number, y: number): TouchKind {
  if (x > 0.735 && y > 0.2 && y < 0.82) return 'tail';
  if (x < 0.43 && y > 0.31 && y < 0.58) return 'poke';
  return 'pat';
}
/** 쓱쓱을 시작할 수 있는 자리(머리 쪽) */
export const canFollow = (x: number, y: number) => y <= 0.54 && x <= 0.77;

/**
 * 그릴 때의 크기 · 자리(416 기준의 px: 왼쪽 위 이동과 배율).
 * 딸기 소풍만 승인본의 칸별 보정이 있다: 볼 콕 0.955배(발밑을 칸마다 392에), 안기 0.965배(x 198 기준, 발밑 392).
 * 그 위에 옷마다의 자리 맞춤(fit)을 발밑(198, 392) 기준으로 한 번 더한다. 시트에는 들어 있지 않으므로 그릴 때 한 번만 적용한다.
 */
export function touchDraw(set: TouchSet, kind: TouchKind, frame: number): { dx: number; dy: number; scale: number } {
  let scale = 1;
  let dx = 0;
  let dy = 0;
  if (set === 'strawberry') {
    scale = kind === 'poke' ? 0.955 : kind === 'hug' ? 0.965 : 1;
    const floor = kind === 'poke' ? [392, 392, 392, 390, 391, 391, 393, 393, 393][frame] : kind === 'hug' && frame >= 3 ? 391 : 392;
    dx = 198 * (1 - scale);
    dy = 392 - floor * scale;
  }
  const fit = TOUCH_SETS[set].fit;
  // 발밑 기준으로 키운 뒤 옮긴다: p' = (p·scale + d − anchor)·fit.scale + anchor + fit.d
  return { dx: (dx - 198) * fit.scale + 198 + fit.dx, dy: (dy - 392) * fit.scale + 392 + fit.dy, scale: scale * fit.scale };
}
