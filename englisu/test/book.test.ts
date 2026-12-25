import { describe, expect, it } from 'vitest';
import manifest from '../assets/shop/manifest.json';
import { awardStudy, stampGoalDay } from '../src/core/acorns';
import { ownedBadges, ACHIEVEMENTS, evaluate, migrateBook, noteCardDone, noteLook, noteOpen, notePoke, noteShopVisit, spotlight, syncBook, tabCounts, titles } from '../src/core/book';
import { makeManualCard } from '../src/core/cards';
import { addDays } from '../src/core/dates';
import { dailyGoalGift, welcomeGift } from '../src/core/rewards';
import { DEFAULT_LOOK, purchaseAndEquip, type ShopCatalog } from '../src/core/shop';
import { emptyData, exportBackup, inspectBackup, mergeBackup } from '../src/core/store';
import type { AppData, Sentence } from '../src/core/types';

const catalog = manifest as unknown as ShopCatalog;
const fresh = () => {
  const d = emptyData();
  d.acorns.migrated = true;
  return d;
};
let seq = 0;
/** 가상 문장과 카드 한 장 */
function addCard(d: AppData, over: Partial<Sentence> = {}) {
  const id = 's' + ++seq;
  const s: Sentence = { id, en: `We ran out of time ${seq}.`, link: 'none', work: '가상 작품', savedAt: 'x', src: 'chat', srcChar: 'A', srcChat: 'A1', ...over };
  d.sentences.push(s);
  const c = { ...makeManualCard({ sentence: s, start: 3, end: 13, meaningKo: '뜻' }), id: 'c' + seq };
  d.cards.push(c);
  return c;
}
const done = (d: AppData, cardId: string, date: string, first: any = 'correct', hint = false, isNew = false) => d.reviews.push({ cardId, at: date + 'T10:00:00.000Z', date, mode: 'recall', first, hint, stage: 0, nextDue: date, fresh: isNew });
const prog = (d: AppData, id: string) => evaluate(d, catalog).find((p) => p.a.id === id)!;

describe('덕질 수첩: 구성', () => {
  it('RP 10 · 공부 10(탐정단 배지 포함) · 꾸미기 8 · 비밀 8, ID 와 이름이 겹치지 않는다', () => {
    const by = (t: string) => ACHIEVEMENTS.filter((a) => a.tab === t).length;
    expect([by('rp'), by('study'), by('home'), by('secret')]).toEqual([10, 10, 8, 8]);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(36);
    expect(new Set(ACHIEVEMENTS.map((a) => a.name)).size).toBe(36);
    expect(ACHIEVEMENTS.filter((a) => a.hidden).every((a) => !a.acorns)).toBe(true); // 비밀 업적은 도토리를 주지 않는다
  });
  it('자료가 없는 업적은 분모에서 뺀다: 감정 태그(R08), 출처가 없는 동안의 R04~R06. 소품이 10종을 넘었으므로 D08 은 센다', () => {
    const d = fresh();
    const list = evaluate(d, catalog);
    const off = list.filter((p) => !p.available).map((p) => p.a.id);
    expect(off).toEqual(['R04', 'R05', 'R06', 'R08']);
    expect(tabCounts(list, 'rp')).toEqual({ got: 0, total: 6 });
    expect(tabCounts(list, 'home')).toEqual({ got: 0, total: 8 });
    addCard(d);
    expect(tabCounts(evaluate(d, catalog), 'rp').total).toBe(9); // 출처가 기록된 문장이 생기면 R04~R06 을 센다
  });
});

describe('덕질 수첩: 집계', () => {
  it('같은 문장의 카드가 여러 장이어도 R04 의 문장 수는 늘지 않는다. 출처가 불분명한 자료는 뺀다', () => {
    const d = fresh();
    const a = addCard(d);
    const dup = { ...a, id: 'dup' };
    d.cards.push(dup);
    done(d, a.id, '2026-12-01');
    done(d, dup.id, '2026-12-02');
    done(d, a.id, '2026-12-03');
    expect(prog(d, 'R04').n).toBe(1);
    done(d, addCard(d, { srcChar: 'A', srcChat: 'A2' }).id, '2026-12-03');
    done(d, addCard(d, { src: undefined, srcChar: undefined, srcChat: undefined }).id, '2026-12-03'); // 출처 기록 이전의 문장
    done(d, addCard(d, { src: 'paste', srcChar: undefined, srcChat: undefined }).id, '2026-12-03'); // 붙여넣기
    done(d, addCard(d, { sample: true }).id, '2026-12-03'); // 가상 예문
    expect(prog(d, 'R04').n).toBe(2);
    expect(prog(d, 'R05').n).toBe(1);
    expect(prog(d, 'R06').n).toBe(2);
    expect(prog(d, 'R09').n).toBe(5); // RP 장수: 채팅 3 + 출처 기록 이전 1 (붙여넣기·가상 예문 제외)… 장수는 완료 기록 수
  });
  it('연속 학습: 4일 · 7일 · 30일. 7일과 30일은 처음 한 번만 보상을 준다', () => {
    const d = fresh();
    migrateBook(d, catalog, '2026-11-01');
    const c = addCard(d);
    let day = '2026-11-01';
    const got: string[] = [];
    for (let i = 0; i < 30; i++) {
      done(d, c.id, day);
      got.push(...syncBook(d, catalog, day).map((u) => `${u.id}+${u.acorns}`));
      day = addDays(day, 1);
    }
    expect(got).toEqual(['R01+0', 'L01+0', 'L02+0', 'L03+15', 'L08+0', 'L07+0', 'L04+50']);
    expect(d.acorns.total).toBe(65);
    expect(syncBook(d, catalog, day)).toEqual([]);
    expect(d.acorns.total).toBe(65);
  });
  it('복수(L06) · 연속 무도움(L07 · L08)', () => {
    const d = fresh();
    for (let i = 0; i < 30; i++) {
      const c = addCard(d);
      done(d, c.id, '2026-12-01', 'wrong');
      done(d, c.id, '2026-12-01', 'correct'); // 같은 날은 치지 않는다
    }
    expect(prog(d, 'L06').n).toBe(0);
    for (const c of d.cards) done(d, c.id, '2026-12-05');
    expect(prog(d, 'L06').n).toBe(30);
    expect(prog(d, 'L07').n).toBe(20);
    expect(prog(d, 'L08').n).toBe(10);
    done(d, d.cards[0].id, '2026-12-06', 'correct', true);
    expect(prog(d, 'L08').n).toBe(10);
  });
  it('원문 펼침: 같은 문장은 하루 한 번만 R02 에 세고, 다섯 번 펼치면 H05', () => {
    const d = fresh();
    migrateBook(d, catalog, '2026-12-01');
    const c = addCard(d);
    for (let i = 0; i < 4; i++) noteOpen(d, '2026-12-01', c.sentenceId);
    expect([prog(d, 'R02').n, prog(d, 'H05').n]).toEqual([1, 4]);
    noteOpen(d, '2026-12-02', c.sentenceId);
    expect([prog(d, 'R02').n, prog(d, 'H05').done]).toEqual([2, true]);
    noteOpen(d, '2026-12-02', addCard(d, { src: 'paste' }).sentenceId);
    expect(prog(d, 'R02').n).toBe(2);
  });
  it('비밀: 상점 먼저(H01) · 조합 다섯 번(H02) · 심야(H03) · 복귀(H04) · 콕콕(H06) · 상점이 더 많음(H07) · 본말전도(H08)', () => {
    const d = fresh();
    migrateBook(d, catalog, '2026-12-01');
    noteShopVisit(d, '2026-12-01');
    expect(prog(d, 'H01').done).toBe(true);
    for (let i = 0; i < 6; i++) noteLook(d, '2026-12-01', { ...DEFAULT_LOOK, friend: i % 2 ? 'friend.hedge' : 'friend.none', propL: ['prop.none', 'prop.tea', 'prop.cake'][i % 3] });
    expect(prog(d, 'H02').n).toBe(5); // 서로 다른 조합만(6가지 중 5로 달성)
    const c = addCard(d);
    noteCardDone(d, '2026-12-01', new Date(2026, 11, 1, 3, 30));
    done(d, c.id, '2026-12-01');
    expect(prog(d, 'H03').done).toBe(true);
    noteLook(d, '2026-12-01', { ...DEFAULT_LOOK, effect: 'effect.sparkle' }); // 첫 카드 뒤에는 세지 않는다
    expect(d.book!.n.looks!.set.length).toBe(6); // 앞에서 확정한 여섯 가지 그대로
    noteCardDone(d, '2026-12-08', new Date(2026, 11, 8, 12));
    expect(prog(d, 'H04').done).toBe(false); // 6일 쉼
    noteCardDone(d, '2026-12-09', new Date(2026, 11, 9, 12));
    expect(prog(d, 'H04').done).toBe(true); // 7일 쉼
    expect(prog(d, 'H07').done).toBe(false);
    noteShopVisit(d, '2026-12-01');
    noteShopVisit(d, '2026-12-01'); // 그날 1장 완료, 상점 3번
    expect(prog(d, 'H07').done).toBe(true);
    for (let i = 0; i < 27; i++) noteShopVisit(d, '2026-12-02');
    expect(prog(d, 'H08').done).toBe(true);
    notePoke(d);
    expect(prog(d, 'H06').done).toBe(true);
    const got = syncBook(d, catalog, '2026-12-09');
    expect(got.filter((u) => u.acorns > 0)).toEqual([]);
  });
  it('꾸미기: 한 번의 구매로 여러 업적이 함께 열린다(D01 · D02 · D03)', () => {
    const d = fresh();
    migrateBook(d, catalog, '2026-06-01');
    d.acorns.total = 1000;
    expect(syncBook(d, catalog, '2026-06-01').map((u) => u.id)).toEqual(['D06']);
    purchaseAndEquip(d, catalog, { ...DEFAULT_LOOK, theme: 'theme.spring', propL: 'prop.tea', friend: 'friend.cat' }, 'x');
    expect(syncBook(d, catalog, '2026-06-01').map((u) => u.id)).toEqual(['D01', 'D02', 'D03']);
    expect(prog(d, 'D05').n).toBe(215);
    // 잔액이 줄어도 이미 해금한 것은 남는다
    d.acorns.total = 0;
    expect(prog(d, 'D06').got).toBe('2026-06-01');
    // 무료로 쓰는 계절 서재는 영구 소유가 아니다
    purchaseAndEquip(d, catalog, { ...DEFAULT_LOOK, theme: 'theme.xmas' }, 'x', { free: new Set(['theme.xmas']) });
    expect(prog(d, 'D07').n).toBe(1);
  });
});

describe('덕질 수첩: 소급과 보상', () => {
  it('기존 기록으로 확인되는 업적은 보상·알림 없이 해금하고, 통계가 없는 것은 그 뒤부터 센다', () => {
    const d = fresh();
    const c = addCard(d, { src: undefined, srcChar: undefined, srcChat: undefined });
    let day = '2026-10-01';
    for (let i = 0; i < 8; i++) {
      done(d, c.id, day);
      day = addDays(day, 1);
    }
    const before = d.acorns.total;
    expect(migrateBook(d, catalog, '2026-12-24')).toBe(true);
    expect(Object.keys(d.book!.got).sort()).toEqual(['L01', 'L02', 'L03', 'R01']);
    expect(d.acorns.total).toBe(before); // 과거 연속 보너스를 일괄 지급하지 않는다
    expect(syncBook(d, catalog, '2026-12-24')).toEqual([]);
    expect(d.book!.n.shop).toBe(0);
    expect(migrateBook(d, catalog, '2026-12-25')).toBe(false);
    // 기존 학습자도 첫 실제 카드 완료 때 환영 선물은 받는다
    expect(welcomeGift(d, '2026-12-24')?.acorns).toBe(20);
    expect(welcomeGift(d, '2026-12-24')).toBeUndefined();
  });
  it('일반 첫날: 세 장 + 첫 학습 20 + 목표 달성 5 = 28알. 다시 열거나 목표를 바꿔도 그대로', () => {
    const d = fresh();
    migrateBook(d, catalog, '2026-06-01');
    for (let i = 0; i < 3; i++) {
      const c = addCard(d);
      done(d, c.id, '2026-06-01', 'correct', false, true);
      awardStudy(d, '2026-06-01');
      welcomeGift(d, '2026-06-01');
      syncBook(d, catalog, '2026-06-01');
    }
    dailyGoalGift(d, '2026-06-01', stampGoalDay(d, '2026-06-01', true));
    expect(d.acorns.total).toBe(28);
    for (let i = 0; i < 3; i++) dailyGoalGift(d, '2026-06-01', stampGoalDay(d, '2026-06-01', true));
    d.settings.dailyNew = 1;
    dailyGoalGift(d, '2026-06-01', stampGoalDay(d, '2026-06-01', true));
    expect(d.acorns.total).toBe(28);
    // 25알 시계를 사면 3알 남는다
    expect(purchaseAndEquip(d, catalog, { ...DEFAULT_LOOK, propL: 'prop.clock' }, 'x')).toMatchObject({ ok: true, cost: 25 });
    expect(d.acorns.total).toBe(3);
  });
  it('백업을 여러 번 합쳐도 해금·보상이 늘지 않고, 칭호와 홈 고정은 대상 업적이 있을 때만 쓴다', () => {
    const d = fresh();
    migrateBook(d, catalog, '2026-06-01');
    const c = addCard(d);
    done(d, c.id, '2026-06-01');
    syncBook(d, catalog, '2026-06-01');
    welcomeGift(d, '2026-06-01');
    d.book!.title = 'L01';
    const file = inspectBackup(exportBackup(d, 'x'), emptyData()).file!;
    const target = fresh();
    mergeBackup(target, file);
    mergeBackup(target, file);
    expect(target.acorns.total).toBe(20);
    expect(Object.keys(target.book!.got).sort()).toEqual(['L01', 'R01']);
    expect(titles(target).map((t) => t.id)).toEqual(['R01', 'L01']);
    expect(syncBook(target, catalog, '2026-06-02')).toEqual([]);
    expect(welcomeGift(target, '2026-06-02')).toBeUndefined();
    const sp = spotlight(target, evaluate(target, catalog));
    expect(sp && !sp.got && !sp.a.hidden).toBe(true);
  });
});

describe('덕질 수첩: 가진 배지', () => {
  it('해금한 업적과 받은 겨울 기념장. 여러 해 받아도 하나', () => {
    const d = fresh();
    d.book = { got: { R01: '2026-06-01', L01: '2026-06-02' }, n: { shop: 0, opens: {}, rpOpens: 0 } };
    d.acorns.bonuses.push('winter-2025:W01', 'winter-2026:W01', 'winter-2026:W04');
    const ids = ownedBadges(d).map((b) => b.id);
    expect(ids).toEqual(['R01', 'L01', 'W01', 'W04']);
    expect(ownedBadges(fresh())).toEqual([]);
  });
});
