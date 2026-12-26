import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { basketAt, BASKET_FPS, BASKET_STEPS, BASKET_TICKS, HUNGRY_DROP } from '../src/ui/basketLoop';

const ms = (tick: number) => (tick / BASKET_FPS) * 1000 + 1;

describe('많이 배고픈 잉수의 반복 동작(승인 영상의 순서)', () => {
  it('승인된 프레임 순서 그대로다: 30fps, 620틱, 칸과 틱이 짝이 맞고, 칸 번호는 0~8', () => {
    const approved = JSON.parse(readFileSync('docs/care-rhythm/basket.json', 'utf8'));
    expect(BASKET_FPS).toBe(approved.fps);
    expect(BASKET_STEPS).toEqual(approved.steps);
    expect(BASKET_TICKS).toBe(620);
    expect(BASKET_STEPS.every((s) => s.frames.length === s.ticks.length && s.frames.every((f) => f >= 0 && f <= 8))).toBe(true);
    expect(HUNGRY_DROP).toBe(3);
  });
  it('틱마다 정해진 시트와 칸을 보여 준다(첫 단계는 바구니 흔들기, 이어서 눈 깜빡임과 고갯짓)', () => {
    expect(basketAt(0)).toEqual({ sheet: 'starving', frame: 0 });
    expect(basketAt(ms(8))).toEqual({ sheet: 'starving', frame: 0 });
    expect(basketAt(ms(9))).toEqual({ sheet: 'starving', frame: 1 });
    // 첫 단계는 69틱(9+5+5+4+4+4+5+9+15+9), 그다음은 hungry 시트
    expect(basketAt(ms(68))).toEqual({ sheet: 'starving', frame: 0 });
    expect(basketAt(ms(69))).toEqual({ sheet: 'hungry', frame: 0 });
    expect(basketAt(ms(69 + 13))).toEqual({ sheet: 'hungry', frame: 1 });
  });
  it('두 주기가 똑같이 되풀이된다', () => {
    const seq = (from: number) => Array.from({ length: BASKET_TICKS }, (_, i) => JSON.stringify(basketAt(ms(from + i))));
    expect(seq(BASKET_TICKS)).toEqual(seq(0));
    // 한 주기 안에서 두 시트가 모두 나온다
    expect(new Set(seq(0).map((x) => JSON.parse(x).sheet))).toEqual(new Set(['starving', 'hungry']));
  });
});
