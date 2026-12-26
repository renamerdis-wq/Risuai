/**
 * 돌봄 2.0(docs/CARE-2.md 3장·9장): 네 점수, 수면, 혼자 잠들기, 옛 기록 옮기기, 친밀도.
 */
import { describe, expect, it } from 'vitest';
import { act, ALONE_AFTER_H, ALONE_SLEEP_H, CARE_ENERGY, CARE_ENERGY_CAP, perk, band, bondLevel, cells, decay, ensureCare, gainBond, lineOf, mergeCare, meterWord, metersNow, metersOf, neediest, needsOf, poseOf, shown, sleepEnergy, statusOf, wantsOf, type Meters } from '../src/core/care';
import { emptyData, exportBackup, inspectBackup, mergeBackup } from '../src/core/store';

const H = 3600000;
const T0 = Date.UTC(2026, 11, 24, 3, 0, 0);
const fresh = () => {
  const d = emptyData();
  d.acorns.migrated = true;
  ensureCare(d, T0);
  return d;
};
/** 서재를 계속 열어 둔 것처럼(혼자 잠들지 않게) 시간을 보낸다 */
const stay = (d: ReturnType<typeof fresh>, from: number, hours: number) => {
  for (let h = 1; h <= hours; h++) ensureCare(d, from + h * H);
};
const pts = (d: ReturnType<typeof fresh>, at: number) => { const m = metersOf(d.care!, at); return [shown(m.full), shown(m.clean), shown(m.fun), shown(m.energy)]; };

describe('돌봄 2.0: 점수가 흐르는 법', () => {
  it('처음에는 모두 100점이다', () => {
    expect(pts(fresh(), T0)).toEqual([100, 100, 100, 100]);
  });
  it('표의 시간에 표의 점수가 된다(사이는 직선)', () => {
    expect([2, 4, 8, 12, 20].map((h) => decay('full', 100, h))).toEqual([60, 40, 20, 0, 0]);
    expect([8, 16, 24, 36].map((h) => decay('clean', 100, h))).toEqual([60, 40, 20, 0]);
    expect([3, 6, 12, 24].map((h) => decay('fun', 100, h))).toEqual([60, 40, 20, 0]);
    expect([6, 10, 14, 18].map((h) => decay('energy', 100, h))).toEqual([60, 40, 20, 0]);
    expect(decay('full', 100, 1)).toBe(80);
    expect(decay('full', 100, 3)).toBe(50);
  });
  it('4시간 경계에서 배고픔이 표시된다', () => {
    const d = fresh();
    stay(d, T0, 4);
    expect(statusOf(d.care!, T0 + 3.9 * H).hunger).toBe(0); // 41점: 아직 '출출해요'
    const s = statusOf(d.care!, T0 + 4 * H);
    expect(s.hunger).toBe(1);
    expect(meterWord('full', metersOf(d.care!, T0 + 4 * H).full)).toBe('배고파요');
    expect(lineOf(s)).toBe('나 배고파잉…');
  });
  it('한 번에 4시간 지난 값과, 매분 서재를 확인한 값이 같다(자주 열어도 더 빨리 닳지 않는다)', () => {
    const once = fresh();
    const often = fresh();
    for (let min = 1; min <= 240; min++) ensureCare(often, T0 + min * 60000);
    expect(pts(often, T0 + 4 * H)).toEqual(pts(once, T0 + 4 * H));
    expect(metersOf(often.care!, T0 + 4 * H).full).toBeCloseTo(metersOf(once.care!, T0 + 4 * H).full, 9);
    // 열기만 해서는 저장된 점수가 바뀌지 않는다
    expect(often.care!.m).toMatchObject({ at: T0, full: 100, clean: 100, fun: 100, energy: 100 });
  });
  it('점수에 해당하는 경과 시간에서 이어 간다: 40점에서 4시간 더 지나면 20점', () => {
    expect(decay('full', 40, 4)).toBe(20);
    expect(decay('full', 100, 0)).toBe(100);
  });
  it('시계가 뒤로 가면 경과 0, 0점 아래와 100점 위로 가지 않는다', () => {
    const d = fresh();
    expect(pts(d, T0 - 5 * H)).toEqual([100, 100, 100, 100]);
    expect(pts(d, T0 + 400 * H).every((v) => v >= 0 && v <= 100)).toBe(true);
  });
});

describe('돌봄 2.0: 행동', () => {
  it('40점에서 기본 도토리를 먹이면 100점이 된다(화면은 +60). 도토리 잔액은 그대로', () => {
    const d = fresh();
    stay(d, T0, 4);
    const before = shown(metersOf(d.care!, T0 + 4 * H).full);
    const acorns = JSON.stringify(d.acorns);
    act(d, 'feed', T0 + 4 * H);
    const after = shown(metersOf(d.care!, T0 + 4 * H).full);
    expect([before, after, after - before]).toEqual([40, 100, 60]);
    expect(JSON.stringify(d.acorns)).toBe(acorns);
    // 다시 4시간 뒤에는 40점
    stay(d, T0 + 4 * H, 4);
    expect(pts(d, T0 + 8 * H)[0]).toBe(40);
  });
  it('목욕은 청결함을 100으로, 쓰다듬기는 즐거움 +25, 함께 공부하기는 즐거움 +10', () => {
    const d = fresh();
    stay(d, T0, 6); // 청결함 70 · 즐거움 40
    expect(pts(d, T0 + 6 * H).slice(1, 3)).toEqual([70, 40]);
    act(d, 'pat', T0 + 6 * H);
    expect(pts(d, T0 + 6 * H)[2]).toBe(65);
    act(d, 'study', T0 + 6 * H);
    expect(pts(d, T0 + 6 * H)[2]).toBe(75);
    act(d, 'bathe', T0 + 6 * H);
    expect(pts(d, T0 + 6 * H).slice(1, 3)).toEqual([100, 85]);
  });
  it('돌보면 활력도 조금 오른다: 도토리 +10 · 쓰다듬기 +5 · 목욕 +5. 함께 공부하기로는 오르지 않는다', () => {
    const d = fresh();
    stay(d, T0, 14); // 활력 20
    const t = T0 + 14 * H;
    const e = () => pts(d, t)[3];
    expect(e()).toBe(20);
    act(d, 'feed', t);
    expect(e()).toBe(30);
    act(d, 'pat', t);
    expect(e()).toBe(35);
    act(d, 'bathe', t);
    expect(e()).toBe(40);
    act(d, 'study', t);
    expect(e()).toBe(40);
  });
  it('돌봄으로는 60까지만 오른다: 58 → 60, 이미 80이면 80 그대로. 횟수 제한은 없고 그 위는 잠으로만', () => {
    expect([perk(58, 10), perk(60, 10), perk(80, 10), perk(0, 10), perk(57, 5), perk(55, 15)]).toEqual([60, 60, 80, 10, 60, 60]);
    expect([CARE_ENERGY.feed, CARE_ENERGY.snack, CARE_ENERGY.pat, CARE_ENERGY.bathe, CARE_ENERGY_CAP]).toEqual([10, 15, 5, 5, 60]);
    const d = fresh();
    stay(d, T0, 18); // 활력 0
    const t = T0 + 18 * H;
    for (let i = 0; i < 12; i++) act(d, 'feed', t);
    expect(pts(d, t)[3]).toBe(60);
    act(d, 'sleep', t);
    expect(pts(d, t + 6 * H)[3]).toBe(100);
  });
  it('지쳐 웅크린 잉수(활력 0)에게 밥을 한 번 주면 10이 되어 엎드린 모습으로 바뀐다', () => {
    const d = fresh();
    stay(d, T0, 18);
    const t = T0 + 18 * H;
    expect(poseOf(statusOf(d.care!, t))).toBe('curled');
    act(d, 'feed', t);
    const s = statusOf(d.care!, t);
    expect([pts(d, t)[3], s.tired]).toEqual([10, 2]);
  });
  it('놀아주기: 즐거움 +60, 포만감 −5, 활력 −10', () => {
    const d = fresh();
    stay(d, T0, 6); // 포만감 30 · 즐거움 40 · 활력 60
    const t = T0 + 6 * H;
    act(d, 'play', t, '2026-12-24');
    expect([pts(d, t)[0], pts(d, t)[2], pts(d, t)[3]]).toEqual([25, 100, 50]);
    expect(d.care!.bond!.pts).toBe(3);
  });
  it('30일을 비우고 도토리가 0알이어도 무료 행동으로 회복하고 잃는 것이 없다', () => {
    const d = fresh();
    const keep = JSON.stringify([d.acorns, d.reviews, d.cards]);
    const t = T0 + 30 * 24 * H;
    ensureCare(d, t);
    for (const a of ['feed', 'feed', 'bathe', 'pat', 'pat', 'pat', 'pat'] as const) act(d, a, t);
    expect(pts(d, t).slice(0, 3)).toEqual([100, 100, 100]);
    expect(JSON.stringify([d.acorns, d.reviews, d.cards])).toBe(keep);
  });
});

describe('돌봄 2.0: 잠', () => {
  it('잔 시간만큼 회복한다: 30분 +20 · 1시간 +35 · 2시간 +55 · 4시간 +80 · 6시간이면 가득', () => {
    expect([0, 0.5, 1, 2, 4, 6, 9].map((h) => sleepEnergy(0, h))).toEqual([0, 20, 35, 55, 80, 100, 100]);
    expect(sleepEnergy(70, 4)).toBe(100);
  });
  it('30분 낮잠 뒤 깨우면 최대 20점 회복하고, 깨운 뒤에도 남는다', () => {
    const d = fresh();
    stay(d, T0, 10); // 활력 40
    act(d, 'sleep', T0 + 10 * H);
    expect(pts(d, T0 + 10 * H)[3]).toBe(40); // 잠든 순간에는 그대로
    act(d, 'wake', T0 + 10.5 * H);
    expect(pts(d, T0 + 10.5 * H)[3]).toBe(60);
    expect(statusOf(d.care!, T0 + 10.5 * H).asleep).toBe(false);
  });
  it('완전히 배부른 잉수가 8시간 자면 포만감 60이다. 청결함과 즐거움은 그대로', () => {
    const d = fresh();
    act(d, 'sleep', T0);
    expect(pts(d, T0 + 8 * H)).toEqual([60, 100, 100, 100]);
    expect(statusOf(d.care!, T0 + 30 * H).asleep).toBe(true); // 직접 재운 잠은 깨울 때까지 잔다
  });
  it('자는 동안 공부해도 깨지 않는다. 먹이·목욕·쓰다듬기는 깨운다', () => {
    const d = fresh();
    act(d, 'sleep', T0);
    act(d, 'study', T0 + H);
    expect(statusOf(d.care!, T0 + H).asleep).toBe(true);
    expect(d.care!.manualSleep).toBe(true);
    act(d, 'pat', T0 + 2 * H);
    expect(statusOf(d.care!, T0 + 2 * H).asleep).toBe(false);
    expect(d.care!.manualSleep).toBeUndefined();
  });
});

describe('돌봄 2.0: 오래 비우면 혼자 잔다', () => {
  it('여섯 시간 비우면 그때 잠들고, 그 사이에 들어오면 자는 잉수를 만난다', () => {
    const d = fresh();
    expect(ALONE_AFTER_H).toBe(6);
    ensureCare(d, T0 + 8 * H); // 떠난 지 8시간: 6시간째에 잠들어 2시간 잤다
    const s = statusOf(d.care!, T0 + 8 * H);
    expect([s.asleep, s.alone, poseOf(s), lineOf(s)]).toEqual([true, true, 'asleep', '쿨쿨…']);
    // 6시간 깨어 있어 60, 2시간 자서 +55 → 100
    expect(d.care!.m).toMatchObject({ sleepAt: T0 + 6 * H, sleepEnergy: 60, alone: true });
    expect(pts(d, T0 + 8 * H)[3]).toBe(100);
    // 포만감: 6시간(→30) 뒤 2시간을 ¼ 속도로(→0.5시간분)
    expect(pts(d, T0 + 8 * H)[0]).toBe(shown(decay('full', 100, 6.5)));
  });
  it('들어와서 지켜보는 동안에도 계속 자고, 깨우거나 쓰다듬으면 일어난다', () => {
    const d = fresh();
    ensureCare(d, T0 + 8 * H);
    ensureCare(d, T0 + 8.2 * H);
    expect(statusOf(d.care!, T0 + 8.2 * H).asleep).toBe(true);
    act(d, 'wake', T0 + 8.5 * H);
    expect(statusOf(d.care!, T0 + 8.5 * H).asleep).toBe(false);
    expect(d.care!.m!.alone).toBeUndefined();
  });
  it('세 시간을 다 자면 스스로 일어나 있다: 기운은 찼고 배는 고프다', () => {
    const d = fresh();
    expect(ALONE_SLEEP_H).toBe(3);
    ensureCare(d, T0 + 10 * H); // 6시간 뒤 잠들어 9시간째에 일어나고 1시간이 더 지났다
    const s = statusOf(d.care!, T0 + 10 * H);
    expect(s.asleep).toBe(false);
    const [full, , , energy] = pts(d, T0 + 10 * H);
    // 활력: 잠들 때 60, 세 시간 자면 +67.5 라 100까지 찬다. 일어난 뒤 1시간 깨어 있었다.
    expect(sleepEnergy(60, 3)).toBe(100);
    expect(sleepEnergy(0, 3)).toBe(67.5);
    expect(energy).toBe(shown(decay('energy', 100, 1)));
    // 포만감: 6시간 + 자는 3시간은 ¼ 속도(0.75시간분) + 1시간
    expect(full).toBe(shown(decay('full', 100, 7.75)));
  });
  it('경계: 6시간째에 잠들고 9시간째에 일어난다. 밤 11시에 다녀가면 새벽 5시에 잠들어 아침 8시에 일어난다', () => {
    for (const [h, asleep] of [[5.99, false], [6, true], [8.99, true], [9, false], [9.01, false]] as const) {
      const d = fresh();
      ensureCare(d, T0 + h * H);
      expect(statusOf(d.care!, T0 + h * H).asleep, String(h)).toBe(asleep);
    }
    const at = (hh: number) => new Date(2026, 5, 10, hh, 0, 0).getTime();
    const night = at(23);
    const d = fresh();
    d.care!.seenAt = night;
    d.care!.m = { ...d.care!.m!, at: night };
    ensureCare(d, at(24 + 6)); // 다음 날 아침 6시에 들어옴
    expect([statusOf(d.care!, at(30)).asleep, new Date(d.care!.m!.sleepAt!).getHours()]).toEqual([true, 5]);
    ensureCare(d, at(24 + 8)); // 아침 8시
    expect(statusOf(d.care!, at(32)).asleep).toBe(false);
  });
  it('자는 동안 들어와도 잠든 시각은 그대로다(잠이 다시 시작되지 않는다)', () => {
    const d = fresh();
    ensureCare(d, T0 + 7 * H);
    const sleepAt = d.care!.m!.sleepAt;
    expect(sleepAt).toBe(T0 + 6 * H);
    ensureCare(d, T0 + 7.5 * H);
    ensureCare(d, T0 + 8.5 * H);
    expect([d.care!.m!.sleepAt, statusOf(d.care!, T0 + 8.5 * H).asleep]).toEqual([sleepAt, true]);
    ensureCare(d, T0 + 9 * H); // 처음 잠든 때부터 3시간
    expect(statusOf(d.care!, T0 + 9 * H).asleep).toBe(false);
  });
  it('직접 재운 잠은 세 시간이 지나도 깨울 때까지 잔다', () => {
    const d = fresh();
    act(d, 'sleep', T0 + 1 * H);
    ensureCare(d, T0 + 12 * H);
    expect([statusOf(d.care!, T0 + 12 * H).asleep, statusOf(d.care!, T0 + 12 * H).alone]).toEqual([true, false]);
    act(d, 'wake', T0 + 12 * H);
    expect(statusOf(d.care!, T0 + 12 * H).asleep).toBe(false);
  });
  it('아주 오래 비우면 혼자 자고 일어난 뒤 다시 지쳐 웅크려 있다(돌아오면 반긴다)', () => {
    const d = fresh();
    ensureCare(d, T0 + 72 * H);
    const s = statusOf(d.care!, T0 + 72 * H);
    expect([s.tired, s.asleep, poseOf(s)]).toEqual([3, false, 'curled']);
  });
  it('서재를 열어 둔 채로는 혼자 잠들지 않는다', () => {
    const d = fresh();
    stay(d, T0, 9);
    expect(statusOf(d.care!, T0 + 9 * H).asleep).toBe(false);
  });
  it('직접 재운 잠은 혼자 자는 잠으로 바뀌지 않는다', () => {
    const d = fresh();
    act(d, 'sleep', T0);
    ensureCare(d, T0 + 20 * H);
    expect(d.care!.m).toMatchObject({ sleepAt: T0 });
    expect(d.care!.m!.alone).toBeUndefined();
    expect(statusOf(d.care!, T0 + 20 * H).asleep).toBe(true);
  });
});

describe('돌봄 2.0: 1.x 기록 옮기기', () => {
  const old = (fedH: number, bathH: number, actH: number, sleep = false) => {
    const d = emptyData();
    d.care = { schemaVersion: 1, lastFedAt: T0 - fedH * H, lastBathAt: T0 - bathH * H, lastInteractionAt: T0 - actH * H, ...(sleep ? { manualSleep: true } : {}) };
    return d;
  };
  it('옛 단계를 100 · 40 · 20점으로, 활력 3단계는 0점으로 옮기고 즐거움은 100에서 시작한다', () => {
    const d = old(13, 50, 80);
    ensureCare(d, T0);
    expect(pts(d, T0)).toEqual([40, 20, 100, 0]);
    const ok = old(1, 1, 1);
    ensureCare(ok, T0);
    expect(pts(ok, T0)).toEqual([100, 100, 100, 100]);
  });
  it('이전 공백에 새 규칙을 소급하지 않는다: 5시간 전에 먹였어도 옮긴 직후에는 배부르다', () => {
    const d = old(5, 5, 5);
    ensureCare(d, T0);
    expect(pts(d, T0)[0]).toBe(100);
    expect(d.care!.m!.at).toBe(T0);
    // 30시간 비웠던 기록을 옮겨도 그 자리에서 혼자 잠든 것으로 치지 않는다
    const away = old(30, 30, 30);
    ensureCare(away, T0);
    expect(statusOf(away.care!, T0).asleep).toBe(false);
  });
  it('직접 재운 잠은 그대로 두되 수면 계산은 옮긴 시각부터 한다', () => {
    const d = old(2, 2, 50, true);
    ensureCare(d, T0);
    expect(d.care!.m).toMatchObject({ sleepAt: T0, sleepEnergy: 20 });
    expect(statusOf(d.care!, T0).asleep).toBe(true);
    expect(pts(d, T0 + 2 * H)[3]).toBe(75);
  });
  it('옮기기는 한 번만 한다. 옛 시각은 지우지 않는다', () => {
    const d = old(13, 1, 1);
    ensureCare(d, T0);
    const m = JSON.stringify(d.care!.m);
    ensureCare(d, T0 + 60000);
    expect(JSON.stringify(d.care!.m)).toBe(m);
    expect(d.care!.lastFedAt).toBe(T0 - 13 * H);
  });
});

describe('돌봄 2.0: 보여 주는 말과 칸', () => {
  it('점수 구간: 61~100 편안 · 41~60 약간 부족 · 21~40 돌봄 추천 · 0~20 많이 부족. 화면의 정수와 같은 기준', () => {
    expect([100, 61, 60.6, 60.4, 41, 40, 21, 20, 0].map(band)).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3]);
    expect([meterWord('full', 100), meterWord('full', 50), meterWord('full', 40), meterWord('full', 5)]).toEqual(['배불러요', '출출해요', '배고파요', '많이 배고파요']);
    expect(meterWord('energy', 100)).toBe('쌩쌩해요');
  });
  it('다섯 칸은 20점씩이고 마지막 칸은 일부만 찰 수 있다', () => {
    expect(cells(100)).toEqual([1, 1, 1, 1, 1]);
    expect(cells(40)).toEqual([1, 1, 0, 0, 0]);
    expect(cells(50)).toEqual([1, 1, 0.5, 0, 0]);
    expect(cells(0)).toEqual([0, 0, 0, 0, 0]);
  });
  it('가장 낮은 것을 먼저 말한다. 같으면 포만감 → 활력 → 청결함 → 즐거움', () => {
    const m = (o: Partial<Meters>): Meters => ({ at: 0, full: 100, clean: 100, fun: 100, energy: 100, ...o });
    expect(neediest(m({}))).toBeUndefined();
    expect(neediest(m({ fun: 30, clean: 10 }))).toBe('clean');
    expect(neediest(m({ fun: 30, clean: 30, energy: 30, full: 30 }))).toBe('full');
    expect(neediest(m({ fun: 30, clean: 30, energy: 30 }))).toBe('energy');
  });
  it('몸동작과 대사는 점수에서 나온 단계로 고른다. 가려진 상태도 요약에 모두 보인다', () => {
    const d = fresh();
    stay(d, T0, 16); // 포만감 0 · 청결함 40 · 즐거움 13 · 활력 10
    const s = statusOf(d.care!, T0 + 16 * H);
    expect([s.hunger, s.dirt, s.tired, poseOf(s)]).toEqual([2, 1, 2, 'tired']);
    expect(needsOf(s)).toEqual(['배고파요', '목욕할 때예요', '기운이 없어요']);
    expect(wantsOf(s)).toEqual(['도토리 한 알만 줄래?', '나 볼에 뭐 묻었어?', '조금만 쉬었다 할까…']);
    expect(lineOf(s, '쮠')).toBe('쮠, 왔어…?');
  });
});

describe('돌봄 2.0: 친밀도', () => {
  it('누적 점수로 단계가 오르고, 하트 다섯 칸은 다음 단계까지의 진행률이다', () => {
    expect(bondLevel(0)).toMatchObject({ level: 1, name: '첫 만남', hearts: 0, toNext: 50 });
    expect(bondLevel(230)).toMatchObject({ level: 3, name: '공부 단짝', hearts: 2, toNext: 120 });
    expect(bondLevel(5000)).toMatchObject({ level: 6, name: '평생 가족', hearts: 5 });
    expect(bondLevel(5000).toNext).toBeUndefined();
  });
  it('하루 횟수 안에서만 오르고, 날이 바뀌면 다시 오른다. 내려가지 않는다', () => {
    const d = fresh();
    const c = d.care!;
    expect([gainBond(c, 'feed', '2026-12-24'), gainBond(c, 'feed', '2026-12-24'), gainBond(c, 'feed', '2026-12-24')]).toEqual([2, 2, 0]);
    expect([gainBond(c, 'bathe', '2026-12-24'), gainBond(c, 'bathe', '2026-12-24')]).toEqual([3, 0]);
    expect(gainBond(c, 'feed', '2026-12-25')).toBe(2);
    expect(c.bond!.pts).toBe(9);
    expect(gainBond(c, 'nope', '2026-12-25')).toBe(0);
  });
  it('행동이 친밀도를 올린다. 2시간 넘게 재우고 깨우면 한 번 더', () => {
    const d = fresh();
    act(d, 'feed', T0, '2026-12-24');
    act(d, 'pat', T0, '2026-12-24');
    act(d, 'sleep', T0, '2026-12-24');
    act(d, 'wake', T0 + H, '2026-12-24'); // 1시간: 아직
    expect(d.care!.bond!.pts).toBe(3);
    act(d, 'sleep', T0 + H, '2026-12-24');
    act(d, 'wake', T0 + 4 * H, '2026-12-24');
    expect(d.care!.bond!.pts).toBe(6);
  });
});

describe('돌봄 2.0: 저장과 백업', () => {
  it('백업에 담기고, 복원하면 저장된 점수와 시각으로 다시 계산한다', () => {
    const a = fresh();
    stay(a, T0, 4);
    act(a, 'feed', T0 + 4 * H, '2026-12-24');
    const file = inspectBackup(exportBackup(a, 'x'), emptyData()).file!;
    expect(file.data.care!.m).toMatchObject({ at: T0 + 4 * H, full: 100 });
    const b = emptyData();
    mergeBackup(b, file);
    expect(pts(b, T0 + 4 * H)).toEqual(pts(a, T0 + 4 * H));
    expect(b.care!.bond!.pts).toBe(2);
  });
  it('합칠 때 점수·수면은 더 늦게 바뀐 쪽의 묶음을 통째로 가져온다. 친밀도는 큰 쪽을 남긴다(더하지 않는다)', () => {
    const mine = fresh();
    act(mine, 'feed', T0 + H, '2026-12-24');
    const theirs = fresh();
    act(theirs, 'sleep', T0 + 2 * H, '2026-12-24');
    theirs.care!.bond = { pts: 40 };
    mergeCare(mine, theirs.care, T0 + 3 * H);
    expect(mine.care!.m).toMatchObject({ sleepAt: T0 + 2 * H });
    expect(mine.care!.bond!.pts).toBe(40);
    // 더 오래된 쪽은 덮어쓰지 않는다
    const older = fresh();
    older.care!.changedAt = T0 - H;
    older.care!.m = { at: T0 - H, full: 1, clean: 1, fun: 1, energy: 1 };
    older.care!.bond = { pts: 7 };
    mergeCare(mine, older.care, T0 + 3 * H);
    expect(mine.care!.m!.full).not.toBe(1);
    expect(mine.care!.bond!.pts).toBe(40);
  });
  it('잠 표시와 수면 기록이 어긋나 있으면 맞춘다', () => {
    const d = fresh();
    d.care!.manualSleep = true; // 점수에는 수면 기록이 없다
    ensureCare(d, T0 + 30 * H);
    expect(statusOf(d.care!, T0 + 30 * H).asleep).toBe(true);
    expect(d.care!.m!.alone).toBeUndefined();
    delete d.care!.manualSleep; // 표시는 지워졌는데 수면 기록이 남았다
    ensureCare(d, T0 + 31 * H);
    expect(statusOf(d.care!, T0 + 31 * H).asleep).toBe(false);
  });
  it('점수가 없는 1.x 백업을 복원하면 다음에 읽을 때 옛 단계에서 옮긴다. 손상된 점수는 버린다', () => {
    const b = emptyData();
    mergeCare(b, { schemaVersion: 1, lastFedAt: T0 - 13 * H, lastBathAt: T0, lastInteractionAt: T0, m: { at: 'x' } as never }, T0);
    expect(b.care!.m).toBeUndefined();
    ensureCare(b, T0);
    expect(pts(b, T0)[0]).toBe(40);
    expect(metersNow({ at: T0, full: 100, clean: 100, fun: 100, energy: 100 }, T0).full).toBe(100);
  });
});
