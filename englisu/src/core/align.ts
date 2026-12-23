/**
 * 길이 기반 순차 정렬(Gale–Church 방식). 번역문은 원문과 순서가 같고 길이가 비례한다는 점만 이용한다.
 * 뜻을 보는 것이 아니므로 결과는 '추정'이다. 화면에서는 사용자가 쌍을 보고 고른다.
 */
export interface Bead {
  a: number[];
  b: number[];
  /** 길이 비례에서 벗어난 정도(표준편차 단위). 작을수록 믿을 만하다. */
  delta: number;
}

const size = (s: string) => s.replace(/[\s"'\u201C\u201D\u2018\u2019.,!?\u2026*_-]/g, '').length;
const quoted = (s: string) => /^["\u201C\u300C]/.test(s.trim());

// 표준정규분포 누적값 근사
function phi(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

const MOVES: [number, number, number][] = [
  [1, 1, 0],
  [1, 2, 2.3],
  [2, 1, 2.3],
  [1, 3, 3.6],
  [3, 1, 3.6],
  [2, 2, 4.4],
  [1, 0, 4.6],
  [0, 1, 4.6],
];

export function alignByLength(a: string[], b: string[]): Bead[] {
  const la = a.map(size);
  const lb = b.map(size);
  const ta = la.reduce((x, y) => x + y, 0);
  const tb = lb.reduce((x, y) => x + y, 0);
  if (!ta || !tb) return [...a.map((_, i) => ({ a: [i], b: [], delta: 9 })), ...b.map((_, i) => ({ a: [], b: [i], delta: 9 }))];
  const c = tb / ta; // 두 언어의 평균 길이 비
  const sum = (l: number[], from: number, n: number) => {
    let s = 0;
    for (let k = 0; k < n; k++) s += l[from + k];
    return s;
  };
  const deltaOf = (x: number, y: number) => (y - x * c) / Math.sqrt(6.8 * Math.max(1, (x + y / c) / 2) * c);
  const n = a.length;
  const m = b.length;
  const W = m + 1;
  const cost = new Float64Array((n + 1) * W).fill(Infinity);
  const back = new Int8Array((n + 1) * W).fill(-1);
  cost[0] = 0;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const base = cost[i * W + j];
      if (base === Infinity) continue;
      MOVES.forEach(([da, db, prior], k) => {
        if (i + da > n || j + db > m) return;
        let step = prior;
        if (da && db) {
          const d = Math.abs(deltaOf(sum(la, i, da), sum(lb, j, db)));
          step += -Math.log(Math.max(1e-9, 2 * (1 - phi(d))));
          // 대사는 대사끼리, 지문은 지문끼리 이어지는 경우가 많다.
          if (da === 1 && db === 1 && quoted(a[i]) !== quoted(b[j])) step += 1.2;
        }
        const idx = (i + da) * W + (j + db);
        if (base + step < cost[idx]) {
          cost[idx] = base + step;
          back[idx] = k;
        }
      });
    }
  }
  const beads: Bead[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const k = back[i * W + j];
    if (k < 0) break;
    const [da, db] = MOVES[k];
    i -= da;
    j -= db;
    const ai = Array.from({ length: da }, (_, x) => i + x);
    const bi = Array.from({ length: db }, (_, x) => j + x);
    beads.push({ a: ai, b: bi, delta: da && db ? Math.abs(deltaOf(sum(la, i, da), sum(lb, j, db))) : 9 });
  }
  return beads.reverse();
}
