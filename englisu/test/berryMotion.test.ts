/** 딸기 소풍 V6 대기 동작: 재생표가 승인본과 같은지, 칸 · 자리 계산, 다시 시작하는 규칙 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BERRY_FRAMES, BERRY_MS, BERRY_STILL, berryCell, berryCode, berryFrame, berryInitial, berryName, berryRun, berryStart, berryTailX } from '../src/ui/berryMotion';

const approved = JSON.parse(readFileSync(new URL('../docs/berry-v6/timeline.json', import.meta.url), 'utf8')) as { fps: number; frames: string[] };

describe('딸기 V6 재생표', () => {
  it('1,050칸 전부가 승인본과 같다(25fps · 42초)', () => {
    expect(approved.fps).toBe(25);
    expect(BERRY_FRAMES).toBe(1050);
    expect(BERRY_MS).toBe(42000);
    const mine = Array.from({ length: BERRY_FRAMES }, (_, n) => berryName(berryCode(n)));
    expect(mine).toEqual(approved.frames);
  });
  it('모자 동작은 16초와 36초에 29칸씩 두 번뿐이고, 그동안 꼬리는 2번이다(연속 반복하지 않는다)', () => {
    const hat = Array.from({ length: BERRY_FRAMES }, (_, n) => n).filter((n) => berryCode(n) >= 54);
    expect(hat.length).toBe(58);
    expect([hat[0], hat[28], hat[29], hat[57]]).toEqual([400, 428, 900, 928]);
    expect(hat.every((n) => berryCell(berryCode(n)).tail === 2 && berryCell(berryCode(n)).hat! >= 0 && berryCell(berryCode(n)).hat! <= 7)).toBe(true);
    expect([berryName(berryCode(399)), berryName(berryCode(429))].every((k) => k.startsWith('o'))).toBe(true);
  });
  it('시간 → 칸: 40ms마다 넘어가고 42초 뒤 처음으로 이어진다', () => {
    expect([berryFrame(0), berryFrame(39), berryFrame(40), berryFrame(16000), berryFrame(41999), berryFrame(42000), berryFrame(42040), berryFrame(-5)]).toEqual([0, 0, 1, 400, 1049, 0, 1, 0]);
    expect(berryName(berryCode(1049 + 1))).toBe(approved.frames[0]);
  });
  it('칸 번호 풀이: o34 는 대기 3 · 꼬리 4, 모자 N 은 N−1번째 칸, 멈춘 컷은 o02', () => {
    expect(berryCell(3 * 6 + 4)).toEqual({ idle: 3, tail: 4 });
    expect(berryCell(54)).toEqual({ hat: 0, idle: 0, tail: 2 });
    expect(berryCell(61).hat).toBe(7);
    expect(berryName(BERRY_STILL)).toBe('o02');
  });
  it('꼬리의 자리는 승인본의 식 그대로다', () => {
    expect([0, 1, 2, 3, 4, 5].map(berryTailX)).toEqual([0, 1, 2, 3, 4, 5].map((j) => Math.round(282 + (196 + j) * 0.956)));
  });
  it('처음 깔아 두는 자리(%): 승인 영상의 px 을 잉수 상자 기준으로 옮긴 값이다', () => {
    const css = berryInitial(3 * 6 + 4);
    expect(css.idle).toContain(`left:${(((312 - 283.2) / 393.6) * 100).toFixed(4)}%`);
    expect(css.idle).toContain(`top:${(((162 - 144) / 393.6) * 100).toFixed(4)}%`);
    expect(css.idle).toContain(`width:${((384 / 393.6) * 100).toFixed(4)}%`);
    expect(css.idle).toContain('background-size:900% 100%');
    expect(css.idle).toContain(`background-position:${((3 / 8) * 100).toFixed(4)}% 0`);
    expect(css.tail).toContain('background-size:600% 100%');
    expect(css.tail).toContain(`background-position:${((4 / 5) * 100).toFixed(4)}% 0`);
    expect(css.hat).toContain(`width:${((388 / 393.6) * 100).toFixed(4)}%`);
  });
});

describe('딸기 V6 다시 시작하는 규칙', () => {
  const el = (connected: boolean) => ({ isConnected: connected }) as unknown as HTMLElement;
  it('이전 그림이 화면에 남아 있으면 이어서, 없으면(다른 동작 · 옷 · 화면에서 돌아옴) 처음부터', () => {
    berryRun.box = null; berryRun.hold = false; berryRun.at = 0;
    const a = el(true);
    expect(berryStart(a, 1000)).toBe(1000);
    expect(berryStart(el(true), 5000)).toBe(1000); // 다시 그림: 이어서
    berryRun.box = el(false);
    expect(berryStart(el(true), 9000)).toBe(9000); // 사라졌다가 돌아옴: 처음부터
  });
  it('먹기 · 교감으로 가려졌던 뒤에는 처음부터', () => {
    berryRun.box = el(true); berryRun.at = 1000; berryRun.hold = true;
    expect(berryStart(el(true), 7000)).toBe(7000);
    expect(berryRun.hold).toBe(false);
  });
});
