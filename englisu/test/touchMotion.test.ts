import { describe, expect, it } from 'vitest';
import { canFollow, followStep, followTarget, touchDraw, touchFrame, TOUCH_SEQ, TOUCH_SETS, zoneOf, type TouchState } from '../src/ui/touchMotion';

const run = (st: TouchState, until: number, step = 10) => {
  const out: number[] = [];
  for (let t = st.at; t <= until; t += step) {
    const f = touchFrame(st, t);
    if (f.done) break;
    if (out[out.length - 1] !== f.frame) out.push(f.frame);
  }
  return out;
};
const total = (k: keyof typeof TOUCH_SEQ) => TOUCH_SEQ[k].reduce((a, [, ms]) => a + ms, 0);

describe('딸기 소풍 교감: 순서와 판정', () => {
  it('볼 콕 · 꼬리 톡 · 쓰다듬기는 정해진 칸 순서대로 한 번 재생하고 끝난다', () => {
    for (const k of ['poke', 'tail', 'pat'] as const) {
      const st: TouchState = { set: 'strawberry', kind: k, at: 1000 };
      expect(run(st, 1000 + total(k) + 500), k).toEqual(TOUCH_SEQ[k].map((x) => x[0]));
      expect(touchFrame(st, 1000 + total(k) - 1).done).toBe(false);
      expect(touchFrame(st, 1000 + total(k)).done).toBe(true);
    }
  });
  it('안기: 5번 칸에서 최소 1.2초, 누르고 있는 동안은 계속 머문다', () => {
    const before = 240 + 310 + 490 + 180 + 220;
    const held: TouchState = { set: 'strawberry', kind: 'hug', at: 0, held: true };
    expect(touchFrame(held, before + 10).frame).toBe(5);
    expect(touchFrame(held, before + 60000)).toMatchObject({ frame: 5, done: false, line: '꼬오옥…' });
    // 일찍 놓아도 1.2초는 채운다
    const early: TouchState = { set: 'strawberry', kind: 'hug', at: 0, held: false, releasedAt: before + 100 };
    expect(touchFrame(early, before + 1199).frame).toBe(5);
    expect(touchFrame(early, before + 1201).frame).toBe(6);
    expect(touchFrame(early, total('hug') - 1).done).toBe(false);
    expect(touchFrame(early, total('hug')).done).toBe(true);
    // 오래 누르다 놓으면 놓은 때부터 이어진다
    const late: TouchState = { set: 'strawberry', kind: 'hug', at: 0, held: false, releasedAt: before + 5000 };
    expect(touchFrame(late, before + 4999).frame).toBe(5);
    expect(touchFrame(late, before + 5001).frame).toBe(6);
    expect(touchFrame(late, before + 5000 + 420 + 250 + 240 + 259).done).toBe(false);
    expect(touchFrame(late, before + 5000 + 420 + 250 + 240 + 260).done).toBe(true);
  });
  it('쓱쓱: 손을 따라 한 칸씩 다가가고, 놓으면 가운데로 돌아와 눈을 뜨고 끝난다', () => {
    const st: TouchState = { set: 'strawberry', kind: 'pat', at: 0, follow: { pos: 0, target: 3, stepAt: 115, down: true } };
    expect(touchFrame(st, 50).frame).toBe(1);
    followStep(st, 115 + 68 * 3);
    expect(st.follow!.pos).toBe(3);
    expect(touchFrame(st, 400).frame).toBe(8);
    st.follow!.target = -3;
    followStep(st, 115 + 68 * 9);
    expect(st.follow!.pos).toBe(-3);
    expect(touchFrame(st, 800).frame).toBe(5);
    st.follow!.down = false;
    followStep(st, 115 + 68 * 12);
    expect(st.follow!.pos).toBe(0);
    const up = st.follow!.upAt!;
    expect(touchFrame(st, up + 100)).toMatchObject({ frame: 2, done: false });
    expect(touchFrame(st, up + 250)).toMatchObject({ frame: 1, done: false });
    expect(touchFrame(st, up + 340).done).toBe(true);
    expect([followTarget(0), followTarget(0.47), followTarget(1), followTarget(0.62)]).toEqual([-3, 0, 3, 2]);
  });
  it('누른 자리: 오른쪽 꼬리 · 화면 왼쪽 볼 · 나머지는 쓰다듬기(반대쪽 볼도)', () => {
    expect(zoneOf(0.85, 0.5)).toBe('tail');
    expect(zoneOf(0.3, 0.45)).toBe('poke');
    expect(zoneOf(0.6, 0.45)).toBe('pat');
    expect(zoneOf(0.5, 0.2)).toBe('pat');
    expect(zoneOf(0.85, 0.9)).toBe('pat');
    expect(canFollow(0.5, 0.3) && !canFollow(0.5, 0.7) && !canFollow(0.9, 0.3)).toBe(true);
  });
  it('크기 보정(딸기): 볼 콕 0.955배 · 안기 0.965배로 줄인 뒤, 대기 그림에 맞춰 발밑 기준 1.03배 · 왼쪽 12 · 아래 3', () => {
    const fit = TOUCH_SETS.strawberry.fit;
    for (let i = 0; i < 9; i++) {
      const floor = [392, 392, 392, 390, 391, 391, 393, 393, 393][i];
      const p = touchDraw('strawberry', 'poke', i);
      expect(p.scale).toBeCloseTo(0.955 * 1.03, 9);
      // 원본의 발밑(198, floor)이 화면에서 (198 + fit.dx, 392 + fit.dy)에 온다
      expect(p.dy + floor * p.scale).toBeCloseTo(392 + fit.dy, 6);
      expect(p.dx + 198 * p.scale).toBeCloseTo(198 + fit.dx, 6);
      const hg = touchDraw('strawberry', 'hug', i);
      expect(hg.scale).toBeCloseTo(0.965 * 1.03, 9);
      expect(hg.dy + (i >= 3 ? 391 : 392) * hg.scale).toBeCloseTo(392 + fit.dy, 6);
      const pt = touchDraw('strawberry', 'pat', i);
      expect(pt.scale).toBeCloseTo(1.03, 9);
      expect(pt.dy + 392 * pt.scale).toBeCloseTo(392 + fit.dy, 6);
    }
  });
  it('기본 · 꿀벌: 딸기 전용 축소는 쓰지 않고 자리만 맞춘다(기본은 오른쪽 16, 꿀벌은 왼쪽 12)', () => {
    for (const k of ['poke', 'hug', 'pat', 'tail'] as const)
      for (let i = 0; i < 9; i++) {
        expect(touchDraw('base', k, i)).toEqual({ dx: 16, dy: 0, scale: 1 });
        expect(touchDraw('bee', k, i)).toEqual({ dx: -12, dy: 0, scale: 1 });
      }
  });
  it('옷마다의 순서와 대사: 꿀벌의 안기는 아홉 단계, 기본의 볼 콕은 시안의 시간', () => {
    expect(TOUCH_SETS.bee.seq.hug.map((x) => x[0])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(TOUCH_SETS.base.seq.poke.map((x) => x[1])).toEqual([115, 85, 190, 205, 155, 275, 125, 180]);
    expect(TOUCH_SETS.base.seq.hug.map((x) => x[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(touchFrame({ set: 'bee', kind: 'hug', at: 0, held: true }, 10).line).toBe('꿀단지는 잠깐 여기 두고…');
    expect(touchFrame({ set: 'base', kind: 'tail', at: 0 }, 95 + 70 + 90 + 165 + 200 + 140 + 10).line).toBe('…누가 톡 했지?');
    expect(touchFrame({ set: 'bee', kind: 'poke', at: 0, still: true }, 10)).toMatchObject({ frame: 4, line: '앗, 간지러워!' });
  });
  it('꼬마 탐정 v4: 볼 콕은 0~8을 한 번씩, 크기 · 자리 보정 없음, 동작 줄이기의 볼 콕 대표 칸은 5번', () => {
    expect(TOUCH_SETS.detective.seq.poke.map((x) => x[0])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(run({ set: 'detective', kind: 'poke', at: 0 }, 3000)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const k of ['poke', 'hug', 'pat', 'tail'] as const) for (let i = 0; i < 9; i++) expect(touchDraw('detective', k, i)).toEqual({ dx: 0, dy: 0, scale: 1 });
    expect(touchFrame({ set: 'detective', kind: 'poke', at: 0, still: true }, 10)).toMatchObject({ frame: 5, line: '으읍!' });
    expect(touchFrame({ set: 'detective', kind: 'tail', at: 0 }, 150 + 180 + 220 + 160 + 10).line).toBe('꼬리를 톡 친 범인은…');
  });
  it('동작 줄이기: 대표 칸 하나만 1.45초', () => {
    const st: TouchState = { set: 'strawberry', kind: 'hug', at: 0, still: true };
    expect(touchFrame(st, 10)).toMatchObject({ frame: 5, done: false });
    expect(touchFrame(st, 1449).done).toBe(false);
    expect(touchFrame(st, 1450).done).toBe(true);
  });
});
