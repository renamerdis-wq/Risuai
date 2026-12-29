import { describe, expect, it } from 'vitest';
import { AI_STALE_MS, blocksNew, discard, phaseAt, releaseStale, settleOnce, type AiJob } from '../src/core/aiJob';

/** (L35) 대기 작업: 가짜 시계로 경계 시각과 한 번만 처리하는지를 본다(실제 호출 없음) */
const job = (): AiJob<string[], string> => ({ id: 'r1', key: 'k', n: 9, owner: {}, startedAt: 0, state: 'waiting' });

describe('L35 안내 단계', () => {
  it.each([
    [0, 'start'], [59_000, 'start'], [59_999, 'start'], [60_000, 'slow'], [89_000, 'slow'], [89_999, 'slow'],
    [90_000, 'ask'], [91_000, 'ask'], [179_000, 'ask'], [179_999, 'ask'], [180_000, 'background'], [181_000, 'background'],
    [299_999, 'background'], [300_000, 'stale'], [900_000, 'stale'],
  ])('%i ms → %s', (ms, phase) => expect(phaseAt(ms)).toBe(phase));
});

describe('L35 한 번만 처리', () => {
  it.each([59_000, 89_000, 90_000, 91_000, 179_000, 180_000, 181_000, 301_000])('%i ms 에 도착한 정상 응답: 한 번만 받아들이고, 다시 와도 무시한다', (at) => {
    const j = job();
    expect(settleOnce(j, at, { result: ['a'] })).toBe(true);
    expect(j).toMatchObject({ state: 'done', settledAt: at, result: ['a'] });
    expect(settleOnce(j, at + 1, { result: ['b'] })).toBe(false);
    expect(settleOnce(j, at + 1, { failure: 'x' })).toBe(false);
    expect(j.result).toEqual(['a']);
    expect(blocksNew(j)).toBe(false);
  });
  it('기다리는 동안에는 새 요청을 막는다. 실패로 끝나면 풀린다', () => {
    const j = job();
    expect(blocksNew(j)).toBe(true);
    expect(settleOnce(j, 5000, { failure: '형식 오류' })).toBe(true);
    expect(j.state).toBe('failed');
    expect(blocksNew(j)).toBe(false);
    expect(blocksNew(undefined)).toBe(false);
  });
  it('결과를 받지 않기로 한 뒤 늦게 온 답은 처리하지 않는다(사용량만 갱신). 원 요청이 끝날 때까지는 새 요청을 막는다', () => {
    const j = job();
    expect(discard(j)).toBe(true);
    expect(blocksNew(j)).toBe(true);
    expect(settleOnce(j, 120_000, { result: ['late'] })).toBe(false);
    expect(j).toMatchObject({ state: 'discarded' });
    expect(j.result).toBeUndefined();
    expect(discard(j)).toBe(false);
  });
  it('300초 전에는 정리할 수 없고, 넘으면 잠금을 풀며, 그 뒤에 온 답은 처리하지 않는다', () => {
    const j = job();
    let released = 0;
    j.release = () => released++;
    expect(releaseStale(j, AI_STALE_MS - 1)).toBe(false);
    expect(j.state).toBe('waiting');
    expect(releaseStale(j, AI_STALE_MS)).toBe(true);
    expect([j.state, released]).toEqual(['released', 1]);
    expect(blocksNew(j)).toBe(false);
    expect(settleOnce(j, AI_STALE_MS + 5000, { result: ['late'] })).toBe(false);
    expect(releaseStale(j, AI_STALE_MS + 9000)).toBe(false);
    expect(released).toBe(1);
  });
  it('이미 도착한 결과는 받지 않기 · 정리로 지워지지 않는다', () => {
    const j = job();
    settleOnce(j, 100_000, { result: ['a'] });
    expect(discard(j)).toBe(false);
    expect(releaseStale(j, 400_000)).toBe(false);
    expect(j).toMatchObject({ state: 'done', result: ['a'] });
  });
});
