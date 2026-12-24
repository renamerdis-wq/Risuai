import { describe, expect, it } from 'vitest';
import motion from '../assets/mascot/motion.json';
import sprites from '../assets/mascot/manifest.json';
import { frameAt, frameStyle, type StripDef } from '../src/ui/spritePlayer';

const defs: Record<string, StripDef> = Object.fromEntries(
  // 돌봄 모션은 공통 접지점 하나로 모든 프레임을 같은 양만큼 옮긴다(빌드 스크립트와 같은 계산).
  Object.entries(sprites as Record<string, { frames: number; fps: number; loop: boolean; alternate?: boolean; contact?: number[] }>).map(([k, v]) => [k, { ...v, offset: v.contact ? Array.from({ length: v.frames }, () => [200 - v.contact![0], 396 - v.contact![1]]) : (motion.offset as any)[k], anchors: (motion.anchors as any)[k], size: motion.size }]),
);
const seq = (def: StripDef, n: number) => Array.from({ length: n }, (_, i) => frameAt(def, ((i + 0.5) / def.fps) * 1000));

describe('스프라이트 프레임 번호', () => {
  it('반복 동작은 0부터 끝까지 돌고 다시 0으로', () => {
    expect(seq(defs.idle, 11)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1]);
  });
  it('왕복 동작(생각)은 양 끝 프레임을 두 번 보여주지 않는다', () => {
    expect(seq(defs.thinking, 19)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 0, 1, 2]);
  });
  it('반복하지 않는 동작(정답·오답·보상)은 두 번 보여주고 마지막 프레임에서 멈춘다', () => {
    expect(seq(defs.correct, 22)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8, 8, 8]);
  });
  it('프레임이 바뀌는 순간은 fps 로만 정해진다(경계에서 한 칸씩)', () => {
    const d = defs.idle;
    const ms = 1000 / d.fps;
    expect(frameAt(d, ms - 0.01)).toBe(0);
    expect(frameAt(d, ms + 0.01)).toBe(1);
  });
});

describe('프레임 하나로 그림·자리 보정·왕관을 함께 계산한다', () => {
  const widths = [44, 100, 132, 147.6, 160.35, 194.75, 121.3333];
  const dprs = [1, 2, 2.625, 3];
  it('9종 모든 프레임에서 그림 위치·보정이 같은 프레임 번호를 쓴다', () => {
    for (const [name, def] of Object.entries(defs)) {
      for (let f = 0; f < def.frames; f++) {
        const st = frameStyle(def, f, 150, 2);
        expect(st.backgroundPosition, `${name} ${f}`).toBe(`${-f * st.cell}px 0px`);
        const [dx, dy] = def.offset![f];
        const m = st.transform.match(/translate\(([-\d.]+)px,([-\d.]+)px\)/);
        const got = m ? [Number(m[1]), Number(m[2])] : [0, 0];
        // 보정량은 원본 416px 기준 값을 표시 크기로 줄인 것(기기 픽셀 반올림 오차 이내)
        expect(Math.abs(got[0] - (dx / 416) * st.cell)).toBeLessThanOrEqual(0.25 + 1e-9);
        expect(Math.abs(got[1] - (dy / 416) * st.cell)).toBeLessThanOrEqual(0.25 + 1e-9);
        if (!def.anchors) {
          expect(st.crown, name).toBeUndefined(); // 머리 좌표가 없는 돌봄 모션에는 왕관을 붙이지 않는다
          continue;
        }
        const [x, y, r = 0] = def.anchors[f];
        expect(st.crown).toEqual({ left: `${x}%`, top: `${y}%`, transform: `translate(-50%,-90%) rotate(${r}deg)` });
      }
    }
  });
  it('점프·보상·목표 달성은 자리 보정이 없다(원래 움직임 유지)', () => {
    for (const name of ['correct', 'reward', 'complete']) for (let f = 0; f < 9; f++) expect(frameStyle(defs[name], f, 150, 3).transform).toBe('none');
  });
  it('서브픽셀: 칸 크기·그림 위치·보정이 모두 기기 픽셀의 정수배다', () => {
    const whole = (css: number, dpr: number) => Math.abs(css * dpr - Math.round(css * dpr)) < 1e-6;
    for (const def of Object.values(defs))
      for (const w of widths)
        for (const dpr of dprs)
          for (let f = 0; f < def.frames; f++) {
            const st = frameStyle(def, f, w, dpr);
            expect(whole(st.cell, dpr)).toBe(true);
            expect(whole(f * st.cell, dpr)).toBe(true);
            for (const v of (st.transform.match(/-?[\d.]+(?=px)/g) || []).map(Number)) expect(whole(v, dpr)).toBe(true);
            expect(Math.abs(st.cell - w)).toBeLessThanOrEqual(0.5 / dpr + 1e-9);
          }
  });
});

describe('돌봄 모션(v0.6.2)', () => {
  it('한 번만 재생하는 동작은 마지막 프레임에서 멈춘다', () => {
    const eat = { frames: 9, fps: 1000 / 155, loop: false, plays: 1 };
    expect([0, 160, 930, 1300, 1400, 5000].map((t) => frameAt(eat, t))).toEqual([0, 1, 6, 8, 8, 8]);
    // 값을 주지 않으면 기존처럼 두 번
    expect(frameAt({ frames: 9, fps: 10, loop: false }, 1000)).toBe(1);
  });
  it('공통 접지점으로 모든 프레임을 같은 양만큼 옮긴다(프레임마다 다시 맞추지 않는다)', () => {
    const def = { frames: 9, fps: 5, loop: true, size: 416, offset: Array.from({ length: 9 }, () => [-8, -4]) };
    const all = Array.from({ length: 9 }, (_, f) => frameStyle(def, f, 208, 2).transform);
    expect(new Set(all).size).toBe(1);
    expect(all[0]).toBe('translate(-4px,-2px)');
  });
  it('컷마다 시간이 다른 동작은 누적 시간으로 컷을 찾는다', () => {
    const pat = { frames: 9, fps: 5.88, loop: false, plays: 1, durations: [150, 135, 125, 150, 185, 480, 165, 140, 340] };
    expect([0, 149, 150, 560, 745, 1224, 1225, 1869, 1870, 9999].map((t) => frameAt(pat, t))).toEqual([0, 0, 1, 4, 5, 5, 6, 8, 8, 8]);
    const loop = { ...pat, loop: true, plays: undefined };
    expect(frameAt(loop, 1870)).toBe(0);
    expect(frameAt(loop, 1870 + 150)).toBe(1);
    // 길이가 맞지 않으면 무시하고 fps 로 돈다
    expect(frameAt({ frames: 9, fps: 10, loop: true, durations: [100, 100] }, 250)).toBe(2);
  });
});
