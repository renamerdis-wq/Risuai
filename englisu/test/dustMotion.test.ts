/** (1.91.0) 꼬질이 세 동작의 연결: 대기 · 쓰다듬기 웃음 · 시무룩(재생표는 docs/dust-trio/trio.json 과 같다) */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DUST_BACK, DUST_ENTER, DUST_FEED, DUST_IDLE, DUST_PAT, DUST_SAD, DUST_BACK_MS, DUST_FEED_STEP_MS, dustAt, dustCell, dustFed, dustHungry, dustLoop, dustPat, dustStill, type DustRun } from '../src/ui/dustMotion';

const frames = (run: DustRun, until: number) => { const out: number[] = []; for (let t = 0; t < until; t += 5) { const f = dustAt(run, run.at + t).frame; if (out[out.length - 1] !== f) out.push(f); } return out; };
const total = (s: [number, number][]) => s.reduce((a, [, ms]) => a + ms, 0);

describe('꼬질이 세 동작', () => {
  it('재생표가 전달받은 것과 같다', () => {
    const j = JSON.parse(readFileSync('docs/dust-trio/trio.json', 'utf8'));
    expect({ idle: DUST_IDLE, pat: DUST_PAT, returnBeforePat: DUST_BACK, sad: DUST_SAD, enter: DUST_ENTER, feed: DUST_FEED, returnStepMs: DUST_BACK_MS, feedStepMs: DUST_FEED_STEP_MS }).toEqual({ idle: j.idle, pat: j.pat, returnBeforePat: j.returnBeforePat, sad: j.sad, enter: j.enter, feed: j.feed, returnStepMs: j.returnStepMs, feedStepMs: j.feedStepMs });
  });
  it('컷 번호는 세 시트로 나뉜다: 대기 0–8 · 웃음 9–17 · 시무룩 18–26', () => {
    expect([dustCell(0), dustCell(8), dustCell(9), dustCell(17), dustCell(18), dustCell(26)]).toEqual([{ sheet: 'dustIdle', cell: 0 }, { sheet: 'dustIdle', cell: 8 }, { sheet: 'grin', cell: 0 }, { sheet: 'grin', cell: 8 }, { sheet: 'dirty', cell: 0 }, { sheet: 'dirty', cell: 8 }]);
  });
  it('대기는 0번에서 시작해 되풀이하고, 웃음 컷(9–17)이나 시무룩 컷은 섞이지 않는다', () => {
    const run = dustLoop('idle', 1000);
    expect(dustAt(run, 1000)).toEqual({ frame: 0, mode: 'idle' });
    const seen = frames(run, total(DUST_IDLE) * 2);
    expect(seen.slice(0, 11)).toEqual(DUST_IDLE.map(([f]) => f));
    expect(Math.max(...seen)).toBeLessThan(9);
  });
  it('쓰다듬기: 지금 대기 컷에서 0번으로 돌아온 뒤 웃음을 한 번만 보이고 대기로 돌아온다', () => {
    const idle = dustLoop('idle', 0);
    // 대기 4번 컷(650+160+400+70 = 1280ms 뒤)에서 누른다 → 3 2 1 0 을 55ms씩 거친다
    const t = 1290;
    expect(dustAt(idle, t).frame).toBe(4);
    const pat = dustPat(idle, t);
    expect(pat.mode).toBe('pat');
    expect(pat.steps.slice(0, 4)).toEqual([[3, 55], [2, 55], [1, 55], [0, 55]]);
    const seen = frames(pat, total(pat.steps) + 400);
    expect(seen.slice(0, 5)).toEqual([3, 2, 1, 0, 8]);
    expect(seen.filter((f) => f === 17).length).toBe(1);
    // 끝나면 대기 0번부터
    expect(dustAt(pat, pat.at + total(pat.steps) + 1)).toEqual({ frame: 0, mode: 'idle' });
  });
  it('웃는 도중 다시 눌러도 겹치지 않는다(같은 재생이 이어진다). 시무룩일 때도 그대로다', () => {
    const pat = dustPat(dustLoop('idle', 0), 10);
    expect(dustPat(pat, 500)).toBe(pat);
    const sad = dustLoop('sad', 0);
    expect(dustPat(sad, 500)).toBe(sad);
    // 다 웃고 대기로 돌아온 뒤에는 다시 웃는다
    const again = dustPat(pat, pat.at + total(pat.steps) + 50);
    expect(again).not.toBe(pat);
    expect(again.mode).toBe('pat');
  });
  it('배고파지면: 0번으로 돌아온 뒤 진입 동작을 한 번, 그 뒤 시무룩을 되풀이한다. 이미 배고픈 채로 열면 바로 시무룩이다', () => {
    const idle = dustLoop('idle', 0);
    const enter = dustHungry(idle, 900); // 대기 2번 컷
    expect(enter.steps.slice(0, 2)).toEqual([[1, 55], [0, 55]]);
    expect(frames(enter, total(enter.steps)).slice(2, 6)).toEqual([1, 2, 3, 20]);
    expect(dustAt(enter, enter.at + total(enter.steps) + 1)).toEqual({ frame: 18, mode: 'sad' });
    expect(dustAt(dustLoop('sad', 0), 0)).toEqual({ frame: 18, mode: 'sad' });
    expect(dustHungry(enter, 2000)).toBe(enter);
  });
  it('허기가 풀리면: 지금 시무룩 컷에서 20번 쪽으로 한 칸씩 85ms, 20번부터 복귀를 한 번(20번은 겹치지 않음), 그 뒤 대기', () => {
    const sad = dustLoop('sad', 0);
    // 24번 컷(1450+245+210+195+170+180 = 2450ms 뒤)
    expect(dustAt(sad, 2460).frame).toBe(24);
    const fed = dustFed(sad, 2460);
    expect(fed.steps.slice(0, 4)).toEqual([[23, 85], [22, 85], [21, 85], [20, 120]]);
    expect(frames(fed, total(fed.steps)).filter((f) => f === 20).length).toBe(1);
    expect(dustAt(fed, fed.at + total(fed.steps) + 1)).toEqual({ frame: 0, mode: 'idle' });
    // 18번 컷에서는 19번을 거쳐 20번으로
    expect(dustFed(sad, 10).steps.slice(0, 2)).toEqual([[19, 85], [20, 120]]);
    // 20번 컷에서는 바로 복귀 동작
    expect(dustFed(sad, 1700).steps).toEqual(DUST_FEED);
  });
  it('진입 도중 아직 대기 컷일 때 먹이면 대기 자세로 바로 돌아온다', () => {
    const enter = dustHungry(dustLoop('idle', 0), 10);
    const fed = dustFed(enter, enter.at + 200); // 진입의 2번 컷
    expect(dustAt(enter, enter.at + 200).frame).toBe(2);
    expect(fed.steps).toEqual([[1, 55], [0, 55], [0, 220]]);
    expect(fed.then).toBe('idle');
  });
  it('동작 줄이기의 대표 컷: 대기 0번 · 시무룩 18번(쓰다듬기와 복귀는 대기, 진입은 시무룩)', () => {
    expect([dustStill(dustLoop('idle', 0)), dustStill(dustLoop('sad', 0)), dustStill(dustPat(dustLoop('idle', 0), 1)), dustStill(dustHungry(dustLoop('idle', 0), 1)), dustStill(dustFed(dustLoop('sad', 0), 1))]).toEqual([0, 18, 0, 18, 0]);
  });
});
