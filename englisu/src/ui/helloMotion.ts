/**
 * 첫인사 v2: 왼쪽 화면 밖에서 책상 끝에 앞발을 걸고 → 뛰어올라 → 방석에 내려앉아 → 인사한다.
 * 칸이 바뀌는 때와 이동 경로는 찌삐삐의 승인본(docs/meet/hello-v2/hello.js)의 값이다. 칸 사이에는 자리만 옮긴다(그림을 늘이거나 섞지 않는다).
 */
/** 칸이 시작하는 때(ms) */
export const HELLO_TIMES = [0, 200, 400, 600, 800, 1067, 1300, 1833, 2033];
/** [때(ms), x, y]: 440 × 293.33 장면에서 그림(장면 폭의 53%)의 왼쪽 위. 같은 때에 두 줄이 있으면 새 칸의 원점이 바뀐 것이다 */
export const HELLO_PATH: [number, number, number][] = [
  [0, -203, 218], [80, -158, 156], [150, -141, 138], [200, -139, 138], [200, -126, 119], [290, -125, 119], [360, -106, 106], [400, -83, 88], [400, -64, 53],
  [470, -30, 36], [520, -5, 39], [600, 37, 71], [600, 48, 66], [680, 62, 66], [800, 70, 66], [800, 103.4, 44], [2200, 103.4, 44],
];
export const HELLO_END = 2033;
/** 마지막 자세로 머무는 시간(그 뒤에 평소 모습으로 돌아간다) */
export const HELLO_HOLD = 1900;
export const HELLO_LINE = '안녕! 난 잉수야.';

export interface HelloPose {
  frame: number;
  /** 장면에 대한 % */
  left: number;
  top: number;
  /** 말풍선이 보이는지(8번째 칸부터) */
  say: boolean;
}
const lastIndex = <T,>(list: T[], ok: (x: T) => boolean) => {
  for (let i = list.length - 1; i >= 0; i--) if (ok(list[i])) return i;
  return 0;
};
export function helloPose(t: number): HelloPose {
  const frame = lastIndex(HELLO_TIMES, (a) => a <= t);
  const k = lastIndex(HELLO_PATH, (a) => a[0] <= t);
  const a = HELLO_PATH[k];
  const b = HELLO_PATH[k + 1] || a;
  const u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1)));
  return { frame, left: (a[1] + u * (b[1] - a[1])) / 4.4, top: (a[2] + u * (b[2] - a[2])) / 2.933333, say: frame >= 7 };
}
