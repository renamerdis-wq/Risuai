import { describe, expect, it } from 'vitest';
import { act, ensureCare, giftEligible, greetOnce, lineOf, mergeCare, needsOf, nextChangeIn, poseOf, statusOf, wantsOf } from '../src/core/care';
import { scriptFor } from '../src/float/lines';
import { emptyData, exportBackup, inspectBackup, mergeBackup } from '../src/core/store';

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
  it('첫 활성화 때 세 시각을 지금으로 두고, 업데이트 전의 공백은 소급하지 않는다', () => {
    const d = emptyData();
    expect(d.care).toBeUndefined();
    ensureCare(d, T0);
    expect(d.care).toEqual({ schemaVersion: 1, lastFedAt: T0, lastBathAt: T0, lastInteractionAt: T0 });
    expect(one(d as any, 0)).toBe('0/0/0/normal');
  });
  it('0 → 12 → 24 → 48 → 72시간: 각 경계 직전과 정각에 바뀐다', () => {
    const d = fresh();
    const eps = 1 / 3600; // 1초
    expect(one(d, 12 - eps)).toBe('0/0/0/normal');
    expect(one(d, 12)).toBe('1/0/0/hungry');
    expect(one(d, 24 - eps)).toBe('1/0/0/hungry');
    expect(one(d, 24)).toBe('2/1/1/dirty'); // 꼬질하고 배고픔
    expect(one(d, 48 - eps)).toBe('2/1/1/dirty');
    expect(one(d, 48)).toBe('2/2/2/tired');
    expect(one(d, 72 - eps)).toBe('2/2/2/tired');
    expect(one(d, 72)).toBe('2/2/3/curled');
    // 상한 이후에는 몇 달이 지나도 더 나빠지지 않는다
    expect(one(d, 24 * 90)).toBe('2/2/3/curled');
  });
  it('겹치면 몸동작은 하나만 고르고, 가려진 상태는 요약에 모두 보인다', () => {
    const d = fresh();
    expect(needsOf(st(d, 80))).toEqual(['배고파요', '목욕할 때예요', '기운이 없어요']);
    expect(wantsOf(st(d, 80))).toHaveLength(3);
    d.care!.manualSleep = true;
    expect(poseOf(st(d, 80))).toBe('asleep');
    expect(needsOf(st(d, 80))).toHaveLength(3); // 재우는 중에도 필요한 것은 그대로 보인다
  });
  it('대사: 표의 문구를 쓰고, 호칭은 직접 적었을 때만 넣는다', () => {
    const d = fresh();
    expect(lineOf(st(d, 12))).toBe('나 배고파잉…');
    expect(lineOf(st(d, 50))).toBe('왔어…?');
    expect(lineOf(st(d, 80))).toBe('…익숙한 냄새 난다.');
    expect(lineOf(st(d, 0))).toBe('');
    expect(lineOf(st(d, 50), '리수')).toBe('리수, 왔어…?');
    expect(lineOf(st(d, 50), '  ')).toBe('왔어…?');
  });
  it('연결표: 꼬질하고 배고프면 dirty, 배만 고프면 기존 빈 바구니, 꼬질하기만 하면 grin, 얼룩 그림은 더러울 때만', () => {
    const d = fresh();
    d.care!.lastBathAt = T0 + 20 * H; // 20시간째에 목욕함
    expect(one(d, 30)).toBe('2/0/1/hungry2'); // 깨끗한데 배고픔 → 기존 배고픔 모션
    const e = fresh();
    e.care!.lastFedAt = T0 + 26 * H;
    e.care!.lastInteractionAt = T0 + 26 * H;
    expect(one(e, 30)).toBe('0/1/0/grin'); // 배부르고 기운 있는데 꼬질
    const dirtyPoses = new Set(['tired', 'dirty', 'grin']);
    for (let h = 0; h < 100; h += 3) for (const x of [d, e, fresh()]) { const s = st(x, h); if (dirtyPoses.has(poseOf(s))) expect(s.dirt).toBeGreaterThan(0); }
  });
  it('시계가 뒤로 가도 경과는 0 이고, 잘못된 미래 시각은 지금으로 고친다. 날짜·시간대와 무관하다', () => {
    const d = fresh();
    expect(one(d, -5)).toBe('0/0/0/normal');
    d.care!.lastFedAt = T0 + 999 * H;
    ensureCare(d, T0 + H);
    expect(d.care!.lastFedAt).toBe(T0 + H);
    expect(d.care!.lastBathAt).toBe(T0);
  });
  it('다음으로 모습이 바뀌는 때를 알려준다(없으면 undefined)', () => {
    const d = fresh();
    expect(nextChangeIn(d.care!, T0)).toBe(12 * H);
    expect(nextChangeIn(d.care!, T0 + 30 * H)).toBe(18 * H);
    expect(nextChangeIn(d.care!, T0 + 100 * H)).toBeUndefined();
  });
});

describe('돌봄: 행동', () => {
  it('72시간 뒤: 쓰다듬기 → 먹이 → 목욕 순으로 기운만 회복 → 배고픔 해소 → 얼룩 제거', () => {
    const d = fresh();
    const now = T0 + 80 * H;
    expect(one(d, 80)).toBe('2/2/3/curled');
    act(d, 'pat', now);
    expect(one(d, 80)).toBe('2/2/0/dirty');
    act(d, 'feed', now);
    expect(one(d, 80)).toBe('0/2/0/grin');
    expect(lineOf(st(d, 80))).toBe('거품 목욕 할래!');
    act(d, 'bathe', now);
    expect(one(d, 80)).toBe('0/0/0/normal');
  });
  it('식사 후 13시간, 목욕 후 2시간, 방금 학습 완료: 깨끗하고 활기찬데 배고픔만 보인다', () => {
    const d = fresh();
    const now = T0 + 40 * H;
    d.care!.lastFedAt = now - 13 * H;
    d.care!.lastBathAt = now - 2 * H;
    act(d, 'study', now);
    const s = statusOf(d.care!, now);
    expect([s.hunger, s.dirt, s.tired, poseOf(s)]).toEqual([1, 0, 0, 'hungry']);
    expect(needsOf(s)).toEqual(['배고파요']);
  });
  it('학습만 해도 활력은 돌아오지만 배고픔과 얼룩은 남는다', () => {
    const d = fresh();
    act(d, 'study', T0 + 80 * H);
    expect(one(d, 80)).toBe('2/2/0/dirty');
  });
  it('30일 공백, 도토리 0알: 무료 행동 세 번으로 회복하고 잃는 것이 없다', () => {
    const d = fresh();
    d.acorns.total = 0;
    const now = T0 + 30 * 24 * H;
    for (const a of ['pat', 'feed', 'bathe'] as const) act(d, a, now);
    expect(statusOf(d.care!, now)).toEqual({ hunger: 0, dirt: 0, tired: 0, asleep: false });
    expect(d.acorns.total).toBe(0);
    expect(d.reviews).toEqual([]);
  });
  it('직접 재운 동안에도 식사·목욕 시계는 흐르고, 깨우기는 잠만 푼다. 먹이·목욕·쓰다듬기는 잠도 깨운다', () => {
    const d = fresh();
    act(d, 'sleep', T0);
    expect(poseOf(st(d, 1))).toBe('asleep');
    const s = st(d, 72);
    expect([s.asleep, s.hunger, s.dirt, s.tired]).toEqual([true, 2, 2, 3]);
    act(d, 'wake', T0 + 72 * H);
    expect(one(d, 72)).toBe('2/2/3/curled'); // 깨워도 다른 상태는 그대로
    act(d, 'sleep', T0 + 72 * H);
    act(d, 'feed', T0 + 72 * H);
    expect(st(d, 72).asleep).toBe(false);
    act(d, 'sleep', T0 + 72 * H);
    act(d, 'study', T0 + 73 * H); // 학습은 직접 재운 잠을 깨우지 않는다
    expect(st(d, 73).asleep).toBe(true);
    expect(d.care!.manualSleep).toBe(true);
    expect(fresh().care!.manualSleep).toBeUndefined(); // 기본은 꺼짐
  });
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
  it('백업에 담기고, 복원하면 저장된 시각으로 다시 계산한다. 합칠 때는 더 최근에 돌본 시각을 남긴다', () => {
    const d = fresh();
    act(d, 'feed', T0 + 5 * H);
    const file = inspectBackup(exportBackup(d, 'x'), emptyData()).file!;
    expect(file.data.care).toMatchObject({ lastFedAt: T0 + 5 * H, lastBathAt: T0 });
    const target = emptyData();
    target.acorns.migrated = true;
    mergeBackup(target, file);
    expect(statusOf(target.care!, T0 + 30 * H)).toMatchObject({ hunger: 2, dirt: 1, tired: 1 });
    const mine = fresh();
    act(mine, 'bathe', T0 + 20 * H);
    mergeCare(mine, file.data.care, T0 + 21 * H);
    expect(mine.care).toMatchObject({ lastFedAt: T0 + 5 * H, lastBathAt: T0 + 20 * H, lastInteractionAt: T0 + 20 * H });
  });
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
  it('돌봄 기록이 없는 이전 백업은 첫 활성화와 같다. 다른 기록은 건드리지 않는다', () => {
    const old = emptyData();
    old.acorns = { total: 33, bonuses: [], migrated: true };
    const file = JSON.parse(exportBackup(old, 'x'));
    delete file.data.care;
    const target = emptyData();
    target.acorns.migrated = true;
    mergeBackup(target, inspectBackup(JSON.stringify(file), target).file!);
    expect(target.care).toBeUndefined();
    ensureCare(target, T0);
    expect(statusOf(target.care!, T0)).toEqual({ hunger: 0, dirt: 0, tired: 0, asleep: false });
    expect(target.acorns.total).toBe(33);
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
