import { describe, expect, it } from 'vitest';
import { emptyData as newData, exportBackup, inspectBackup, mergeBackup, previewRestore } from '../src/core/store';
import { act, ensureCare, gainBond, hasCareHistory, metersOf } from '../src/core/care';
import { pantryOf } from '../src/core/pantry';
import type { AppData } from '../src/core/types';

/** 1.81.2 백업 · 복원(지어낸 자료). 찌삐삐의 이사 검수 5건 */
const H = 3600000;
const T0 = Date.parse('2026-06-10T03:00:00.000Z');
const day = (n: number) => `2026-06-${String(n).padStart(2, '0')}`;
const addCard = (d: AppData, id: string, srs: any) => {
  d.sentences.push({ id: 's' + id, en: `The made-up clerk ${id} filed it under tea.`, ko: '지어낸 문장', link: 'confirmed', work: '가상', savedAt: '2026-05-01T00:00:00.000Z' } as any);
  d.cards.push({ id, sentenceId: 's' + id, start: 4, end: 11, answer: 'made-up', meaningKo: '지어낸', source: 'manual', active: true, known: false, createdAt: '2026-05-01T00:00:00.000Z', srs } as any);
};
const log = (d: AppData, id: string, date: string, hh = '03') => d.reviews.push({ cardId: id, date, at: `${date}T${hh}:00:00.000Z`, mode: 'recall', first: 'correct', hint: false, stage: 1, fresh: false } as any);
const fileOf = (d: AppData, cur: AppData) => {
  const r = inspectBackup(exportBackup(d, '2026-06-10T03:00:00.000Z'), cur);
  expect(r.ok).toBe(true);
  return r.file!;
};

/** 오래 쓴 기기: 딸기 12개, 포만감 45 · 청결함 35, 친밀도 197(오늘 방문 · 목표 점수를 이미 받음) */
function oldDevice(): AppData {
  const d = newData();
  const c = ensureCare(d, T0 - 40 * 24 * H);
  act(d, 'pat', T0 - 30 * 24 * H, day(1));
  c.met = true;
  pantryOf(c).stock.strawberry = 12;
  pantryOf(c).goalDay = day(10);
  c.m = { at: T0, full: 45, clean: 35, fun: 80, energy: 90 };
  c.changedAt = T0 - 2 * H;
  c.bond = { pts: 190 };
  gainBond(c, 'visit', day(10));
  gainBond(c, 'goal', day(10));
  d.settings.maskNames = ['Mina', 'Alex'];
  d.acorns.total = 315;
  return d;
}
/** 초기 설정만 끝낸 새 기기: 오늘 열어 방문 점수만 받았고, 자동으로 준비된 것 때문에 changedAt 이 백업보다 늦다 */
function newDevice(at = T0): AppData {
  const d = newData();
  const c = ensureCare(d, at);
  pantryOf(c);
  gainBond(c, 'visit', '2026-06-10');
  c.changedAt = at; // (선물 준비 등 자동으로 바뀐 시각)
  return d;
}

describe('백업 복원 · 돌봄', () => {
  it('새 기기(돌본 적 없음)에는 백업의 저장고와 돌봄 상태를 한 묶음으로 옮긴다: 딸기 12개, 포만감 45 · 청결함 35', () => {
    const cur = newDevice();
    expect(hasCareHistory(cur.care)).toBe(false);
    mergeBackup(cur, fileOf(oldDevice(), cur));
    expect(cur.care!.pantry!.stock.strawberry).toBe(12);
    const m = metersOf(ensureCare(cur, T0), T0);
    expect([Math.round(m.full), Math.round(m.clean)]).toEqual([45, 35]);
    expect(cur.care!.met).toBe(true);
    expect(hasCareHistory(cur.care)).toBe(true);
  });
  it('다음 날 복원해도 백업의 값에서 그동안 지난 시간만큼만 줄어든다(100으로 돌아가지 않는다)', () => {
    const cur = newDevice(T0 + 24 * H);
    mergeBackup(cur, fileOf(oldDevice(), cur));
    const m = metersOf(ensureCare(cur, T0 + 24 * H), T0 + 24 * H);
    expect(m.full).toBeLessThan(45);
    expect(m.clean).toBeLessThanOrEqual(35);
    expect(cur.care!.pantry!.stock.strawberry).toBe(12);
  });
  it('그날의 친밀도 횟수 기록도 옮겨져, 다시 실행해도 방문 · 목표 점수를 또 받지 않는다(197 → 197)', () => {
    const cur = newDevice();
    mergeBackup(cur, fileOf(oldDevice(), cur));
    const c = cur.care!;
    expect(c.bond!.pts).toBe(197);
    expect(gainBond(c, 'visit', day(10))).toBe(0);
    expect(gainBond(c, 'goal', day(10))).toBe(0);
    expect(c.bond!.pts).toBe(197);
    // 간식의 그날 기록(목표 간식을 받은 날)도 저장고와 함께 온다
    expect(c.pantry!.goalDay).toBe(day(10));
    // 같은 파일을 한 번 더 복원해도 그대로
    mergeBackup(cur, fileOf(oldDevice(), cur));
    expect([c.bond!.pts, cur.care!.pantry!.stock.strawberry, cur.acorns.total]).toEqual([197, 12, 315]);
  });
  it('둘 다 돌본 기기끼리는 예전처럼 더 늦게 바뀐 쪽의 묶음을 남긴다(지금 기기가 더 최근이면 그대로)', () => {
    const cur = oldDevice();
    cur.care!.changedAt = T0 + H;
    cur.care!.pantry!.stock.strawberry = 3;
    const theirs = oldDevice();
    mergeBackup(cur, fileOf(theirs, cur));
    expect(cur.care!.pantry!.stock.strawberry).toBe(3);
  });
});

describe('백업 복원 · 가릴 이름', () => {
  it('지금 기기의 목록은 그대로 두고 백업에만 있는 이름을 더한다(대소문자만 다른 것은 하나)', () => {
    const cur = newData();
    cur.settings.maskNames = ['Robin', 'mina'];
    const r = mergeBackup(cur, fileOf(oldDevice(), cur));
    expect(cur.settings.maskNames).toEqual(['Robin', 'mina', 'Alex']);
    expect(r.maskNames).toBe(1);
  });
  it('비어 있던 기기에는 백업의 목록이 그대로 온다', () => {
    const cur = newData();
    mergeBackup(cur, fileOf(oldDevice(), cur));
    expect(cur.settings.maskNames).toEqual(['Mina', 'Alex']);
  });
});

describe('백업 복원 · 기존 기기에 합치기', () => {
  /** 지금 기기: 카드 100장 · 복습 101건. 백업: 카드 101장 · 복습 110건(겹치는 100장 가운데 8장을 더 최근에 풀었고, 새 카드 1장) */
  const pair = () => {
    const cur = newData();
    const bak = newData();
    for (let i = 0; i < 100; i++) {
      addCard(cur, 'c' + i, { stage: 1, due: day(12), learnedOn: day(1), lastGradedOn: day(5) });
      addCard(bak, 'c' + i, { stage: 1, due: day(12), learnedOn: day(1), lastGradedOn: day(5) });
      log(cur, 'c' + i, day(5));
      log(bak, 'c' + i, day(5));
    }
    log(cur, 'c0', day(6), '05'); // 지금 기기에서만 한 번 더 푼 기록(101건)
    cur.cards[0].srs = { stage: 2, due: day(13), learnedOn: day(1), lastGradedOn: day(6) };
    for (let i = 10; i < 18; i++) {
      log(bak, 'c' + i, day(8));
      bak.cards[i].srs = { stage: 2, due: day(15), learnedOn: day(1), lastGradedOn: day(8) };
    }
    addCard(bak, 'n0', { stage: 0, due: day(11), learnedOn: day(9), lastGradedOn: day(9) });
    log(bak, 'n0', day(9));
    log(bak, 'n0', day(9), '07');
    return { cur, bak };
  };
  it('겹치는 카드의 빠진 기록 8건과 새 카드의 기록 2건을 더하고(101 + 10 = 111), 더 최근에 푼 8장은 백업의 일정으로 바꾼다', () => {
    const { cur, bak } = pair();
    expect([cur.cards.length, cur.reviews.length, bak.cards.length, bak.reviews.length]).toEqual([100, 101, 101, 110]);
    const pv = previewRestore(cur, fileOf(bak, cur));
    expect([cur.cards.length, cur.reviews.length]).toEqual([100, 101]); // 미리보기는 바꾸지 않는다
    expect(pv).toMatchObject({ mode: 'merge', cards: 1, cardsSame: 100, reviews: 10, reviewsSkipped: 100, schedules: 8 });
    const r = mergeBackup(cur, fileOf(bak, cur));
    expect([cur.cards.length, cur.reviews.length]).toEqual([101, 111]);
    expect(r).toMatchObject({ cards: 1, reviews: 10, reviewsSkipped: 100, schedules: 8 });
    expect(cur.cards.find((c) => c.id === 'c12')!.srs).toMatchObject({ stage: 2, due: day(15), lastGradedOn: day(8) });
    // 지금 기기에서 더 최근에 푼 카드의 일정과 기록은 그대로다
    expect(cur.cards.find((c) => c.id === 'c0')!.srs).toMatchObject({ stage: 2, due: day(13), lastGradedOn: day(6) });
    expect(cur.reviews.filter((x) => x.cardId === 'c0')).toHaveLength(2);
    // 같은 파일을 다시 복원해도 늘지 않는다
    const again = mergeBackup(cur, fileOf(bak, cur));
    expect([cur.cards.length, cur.reviews.length, again.reviews, again.schedules]).toEqual([101, 111, 0, 0]);
  });
  it('빈 기기로 옮기면 전부 온다(101장 · 110건)', () => {
    const { bak } = pair();
    const cur = newData();
    const pv = previewRestore(cur, fileOf(bak, cur));
    expect(pv).toMatchObject({ mode: 'move', cards: 101, cardsSame: 0, reviews: 110, reviewsSkipped: 0 });
    mergeBackup(cur, fileOf(bak, cur));
    expect([cur.cards.length, cur.reviews.length]).toEqual([101, 110]);
  });
});

describe('복원 미리보기', () => {
  it('도토리 · 옷 · 친구 · 간식 · 추억 · 친밀도 · 가릴 이름이 실제로 어떻게 바뀌는지 적는다', () => {
    const bak = oldDevice();
    bak.shop.outfits = ['strawberry', 'bee', 'detective'];
    bak.shop.owned.push('friend.hedge');
    const cur = newDevice();
    const pv = previewRestore(cur, fileOf(bak, cur));
    expect(pv).toMatchObject({ acorns: [0, 315], outfits: [0, 3], friends: [0, 1], snacks: [1, 12], bond: [2, 197], maskNames: 2 });
    expect(cur.acorns.total).toBe(0);
  });
});
