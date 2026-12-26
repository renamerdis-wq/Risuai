import { describe, expect, it } from 'vitest';
import { helloPose, HELLO_PATH, HELLO_TIMES } from '../src/ui/helloMotion';

describe('첫인사 v2: 칸과 자리', () => {
  it('정해진 때에 칸이 바뀌고, 8번째 칸부터 말풍선이 보인다', () => {
    expect(HELLO_TIMES.map((t) => helloPose(t).frame)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(HELLO_TIMES.map((t) => helloPose(t - 1).frame).slice(1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect([helloPose(1832).say, helloPose(1833).say, helloPose(5000).say]).toEqual([false, true, true]);
  });
  it('왼쪽 화면 밖에서 시작해 방석 자리에서 멈춘다(끝난 뒤에도 그 자리)', () => {
    const a = helloPose(0);
    expect(a.left).toBeCloseTo(-203 / 4.4, 5);
    expect(a.left + 53).toBeLessThan(8); // 처음에는 거의 다 화면 밖
    const end = helloPose(2200);
    expect([end.left, end.top]).toEqual([103.4 / 4.4, 44 / 2.933333]);
    expect(helloPose(99999)).toEqual({ ...end, frame: 8 });
    // 가운데(폭 53%): 왼쪽 23.5% → 양옆 여백이 같다
    expect(end.left + 53 / 2).toBeCloseTo(50, 0);
  });
  it('칸 사이에는 자리만 옮기고, 같은 때의 두 줄에서는 새 칸의 원점으로 바뀐다', () => {
    expect(helloPose(199.9).left).toBeCloseTo(-139 / 4.4, 1);
    expect(helloPose(200).left).toBeCloseTo(-126 / 4.4, 5);
    const mid = helloPose(435);
    expect(mid.left).toBeCloseTo((-64 + 0.5 * (-30 + 64)) / 4.4, 5);
    expect(HELLO_PATH.every((p, i) => i === 0 || p[0] >= HELLO_PATH[i - 1][0])).toBe(true);
  });
});
