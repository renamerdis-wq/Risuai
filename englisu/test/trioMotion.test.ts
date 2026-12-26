import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { breathAt, frameAt } from '../src/ui/spritePlayer';
import { TRIO_BREATHE, TRIO_FPS, TRIO_SEQUENCE, TRIO_TICKS, type TrioKey } from '../src/ui/trioMotion';

const approved = JSON.parse(readFileSync('docs/care-rhythm/trio/timing.json', 'utf8'));
const KEYS: TrioKey[] = ['bee', 'detective', 'sleep'];
const def = (k: TrioKey) => ({ frames: 9, fps: 5, loop: true, sequence: TRIO_SEQUENCE[k], breathe: TRIO_BREATHE[k] });
const at = (k: TrioKey, tick: number) => frameAt(def(k), (tick / 30) * 1000 + 1);

describe('9칸 동작 3종(꿀벌 · 탐정 · 수면): 승인된 재생 순서', () => {
  it('승인 파일과 같은 순서다: 30fps, 한 주기 360틱(12초), 칸 번호 0~8', () => {
    expect(TRIO_FPS).toBe(approved.fps);
    expect(TRIO_SEQUENCE).toEqual(approved.sequence);
    for (const k of KEYS) {
      expect(TRIO_SEQUENCE[k].reduce((a, [, n]) => a + n, 0), k).toBe(TRIO_TICKS);
      expect(TRIO_SEQUENCE[k].every(([f, n]) => f >= 0 && f <= 8 && n > 0), k).toBe(true);
    }
  });
  it('틱마다 정해진 칸을 보여 준다(균등하게 넘기지 않는다)', () => {
    for (const k of KEYS) {
      let tick = 0;
      for (const [frame, ticks] of TRIO_SEQUENCE[k]) {
        expect(at(k, tick), `${k} @${tick}`).toBe(frame);
        expect(at(k, tick + ticks - 1), `${k} @${tick + ticks - 1}`).toBe(frame);
        tick += ticks;
      }
    }
    // 꿀벌: 0번에서 43틱 머문 뒤 1번은 8틱뿐이다
    expect([at('bee', 42), at('bee', 43), at('bee', 50), at('bee', 51)]).toEqual([0, 1, 1, 2]);
  });
  it('두 주기가 똑같이 되풀이된다. 탐정의 윙크(4번 칸)와 꿀벌의 끌어안기(8번 칸)는 주기마다 한 번뿐이다', () => {
    for (const k of KEYS) {
      const one = Array.from({ length: TRIO_TICKS }, (_, i) => at(k, i));
      const two = Array.from({ length: TRIO_TICKS }, (_, i) => at(k, TRIO_TICKS + i));
      expect(two, k).toEqual(one);
    }
    const runs = (k: TrioKey, frame: number) => TRIO_SEQUENCE[k].filter(([f]) => f === frame).length;
    expect([runs('detective', 4), runs('bee', 8)]).toEqual([1, 1]);
  });
  it('숨쉬기: 발치를 중심으로 키가 조금 늘고 폭이 조금 준다. 12초에 옷은 5번, 잠은 4번, 주기의 처음과 끝이 이어진다', () => {
    for (const k of KEYS) {
      const [times, up, narrow] = TRIO_BREATHE[k];
      expect(breathAt(def(k), 0)).toEqual([1, 1]);
      const [x, y] = breathAt(def(k), 12000 / times / 2); // 한 번 들이쉰 꼭대기
      expect(y).toBeCloseTo(1 + up, 6);
      expect(x).toBeCloseTo(1 - narrow, 6);
      const [x2, y2] = breathAt(def(k), 12000);
      expect([x2, y2].map((v) => Number(v.toFixed(6)))).toEqual([1, 1]);
    }
    expect(TRIO_BREATHE.bee[0]).toBe(5);
    expect(TRIO_BREATHE.sleep[0]).toBe(4);
    expect(breathAt({}, 500)).toEqual([1, 1]);
  });
});
