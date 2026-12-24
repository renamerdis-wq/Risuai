import { describe, expect, it } from 'vitest';
import { act, ensureCare, giftEligible, greetOnce, mergeCare, poseOf, statusOf } from '../src/core/care';
import { scriptFor } from '../src/float/lines';
import { emptyData } from '../src/core/store';

const H = 3600000;
const T0 = Date.UTC(2026, 11, 24, 3, 0, 0);
const fresh = () => {
  const d = emptyData();
  d.acorns.migrated = true;
  ensureCare(d, T0);
  return d;
};
const st = (d: ReturnType<typeof fresh>, h: number) => statusOf(d.care!, T0 + h * H);
const one = (d: ReturnType<typeof fresh>, h: number) => { const s = st(d, h); return [s.hunger, s.dirt, s.tired, poseOf(s)].join('/'); };

describe('돌봄: 시간과 상태', () => {
  it('시계가 뒤로 가도 경과는 0 이고, 잘못된 미래 시각은 지금으로 고친다. 날짜·시간대와 무관하다', () => {
    const d = fresh();
    expect(one(d, -5)).toBe('0/0/0/normal');
    d.care!.lastFedAt = T0 + 999 * H;
    ensureCare(d, T0 + H);
    expect(d.care!.lastFedAt).toBe(T0 + H);
    expect(d.care!.lastBathAt).toBe(T0);
  });
});

describe('돌봄: 행동', () => {
  it('48시간 넘게 비운 뒤의 인사는 그 공백에 한 번만. 인사만으로는 기운이 돌아오지 않는다', () => {
    const d = fresh();
    expect(greetOnce(d.care!, T0 + 30 * H)).toBe(false);
    expect(greetOnce(d.care!, T0 + 73 * H)).toBe(true);
    expect(greetOnce(d.care!, T0 + 74 * H)).toBe(false);
    expect(one(d, 74)).toBe('2/2/3/curled');
    act(d, 'pat', T0 + 75 * H);
    expect(greetOnce(d.care!, T0 + 76 * H)).toBe(false);
    expect(greetOnce(d.care!, T0 + 75 * H + 49 * H)).toBe(true); // 다음 공백에는 다시 한 번
  });
  it('찌삐삐의 도토리: 고슴도치가 있고 식사·교류가 모두 48시간 넘었을 때만. 직접 재운 동안은 보류', () => {
    const d = fresh();
    const c = d.care!;
    expect(giftEligible(c, T0 + 47 * H, 'friend.hedge')).toBe(false);
    expect(giftEligible(c, T0 + 48 * H, 'friend.hedge')).toBe(true);
    expect(giftEligible(c, T0 + 80 * H, 'friend.cat')).toBe(false); // 다른 친구
    expect(giftEligible(c, T0 + 80 * H, 'friend.none')).toBe(false); // 친구 없음
    // 식사는 오래됐지만 어제 학습했다 → 교류 조건이 안 된다
    act(d, 'study', T0 + 60 * H);
    expect(giftEligible(c, T0 + 80 * H, 'friend.hedge')).toBe(false);
    const e = fresh();
    act(e, 'sleep', T0);
    expect(giftEligible(e.care!, T0 + 80 * H, 'friend.hedge')).toBe(false);
  });
  it('선물은 어느 경로로 먹이든 한 번만 처리하고 지운다. 쓰다듬기·재우기·학습으로는 남는다', () => {
    const d = fresh();
    d.acorns.total = 0;
    d.care!.pendingGift = true;
    const now = T0 + 80 * H;
    for (const a of ['pat', 'study', 'sleep', 'wake', 'bathe'] as const) act(d, a, now);
    expect(d.care!.pendingGift).toBe(true);
    act(d, 'feed', now);
    expect(d.care!.pendingGift).toBeUndefined();
    act(d, 'feed', now); // 선물과 먹이 버튼을 함께 눌러도 식사는 같은 한 번
    expect(d.care!.lastFedAt).toBe(now);
    expect(d.acorns.total).toBe(0); // 지급·지출 없음
    expect(d.book).toBeUndefined();
  });
});

describe('돌봄: 저장과 백업', () => {
  it('수동 잠과 선물은 더 최근에 돌봄을 바꾼 쪽의 것을 한 묶음으로 가져온다', () => {
    const a = fresh();
    act(a, 'sleep', T0 + 10 * H); // a: 10시간째에 재움
    const b = fresh();
    b.care!.pendingGift = true;
    act(b, 'pat', T0 + 20 * H); // b: 20시간째에 쓰다듬음(잠 아님, 선물 있음)
    mergeCare(a, JSON.parse(JSON.stringify(b.care)), T0 + 30 * H);
    expect([a.care!.manualSleep, a.care!.pendingGift, a.care!.changedAt]).toEqual([undefined, true, T0 + 20 * H]);
    const c = fresh();
    act(c, 'sleep', T0 + 25 * H);
    mergeCare(c, JSON.parse(JSON.stringify(b.care)), T0 + 30 * H); // 내 쪽이 더 최근 → 내 것을 유지
    expect([c.care!.manualSleep, c.care!.pendingGift]).toEqual([true, undefined]);
    // 1.2.0 의 이름(asleep)으로 저장된 값도 읽는다
    const old = fresh();
    (old.care as any).asleep = true;
    ensureCare(old, T0 + H);
    expect(old.care).toMatchObject({ manualSleep: true });
    expect('asleep' in old.care!).toBe(false);
  });
});

describe('돌봄: 플로팅 잉수', () => {
  const base = { today: '2026-06-10', hour: 14, studied: false, goalMet: false, week: false, winter: false, sidetracked: false, playful: false };
  it('작은 배너에서는 얼굴·자세와 첫 대사만 바꾼다. 심야가 먼저이고 자동 말풍선 한도는 그대로다', () => {
    const s = scriptFor({ ...base, care: { pose: 'tired', line: '왔어…?' } });
    expect([s.mood, s.lines[0], s.auto]).toEqual(['sleep', '왔어…?', true]);
    expect(scriptFor({ ...base, care: { pose: 'hungry', line: '나 배고파잉…' } }).mood).toBe('hungry');
    expect(scriptFor({ ...base, hour: 3, care: { pose: 'hungry', line: '나 배고파잉…' } }).lines[0]).toBe('난 먼저 잘게. 내일 또 만나자…');
    // 목표를 채운 날에는 자동 알림이 더 늘지 않는다
    expect(scriptFor({ ...base, goalMet: true, care: { pose: 'hungry2', line: '도토리 한 알만 줄래?' } }).auto).toBe(false);
    expect(scriptFor({ ...base, care: { pose: 'normal', line: '' } })).toEqual(scriptFor(base));
  });
});
