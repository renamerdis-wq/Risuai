import { describe, expect, it } from 'vitest';
import { awardDiagFirst, awardStudy, migrateAcorns } from '../src/core/acorns';
import { makeManualCard } from '../src/core/cards';
import { CONFIG } from '../src/core/config';
import { gradeCard } from '../src/core/srs';
import { emptyData, exportBackup, inspectBackup, MemoryKV, mergeBackup, PREFIX, Store, todayCounts } from '../src/core/store';
import type { DiagResponse, Sentence } from '../src/core/types';
import { fixedClock } from './helpers';

const S: Sentence = { id: 's1', en: 'He let out a sigh and put the phone down.', link: 'none', work: 'A', savedAt: '2026-12-01T01:00:00.000Z' };
const diag20 = (): DiagResponse[] => Array.from({ length: 20 }, (_, i) => ({ itemId: `i${i}`, domain: 'vocab', level: 'A2', kind: 'correct', at: 'x' }));

/** 화면(quiz)의 규칙 그대로: 채점 기록이 생길 때만 도토리를 준다. */
function solve(data: ReturnType<typeof emptyData>, cardId: string, today: string) {
  const i = data.cards.findIndex((c) => c.id === cardId);
  const out = gradeCard(data.cards[i], { first: 'correct', hint: false, mode: 'recall', today, at: today + 'T09:00:00Z' });
  data.cards[i] = out.card;
  if (out.log) {
    data.reviews.push(out.log);
    awardStudy(data, today);
  }
}

describe('도토리', () => {
  it('카드 한 장에 한 알, 같은 날 같은 카드를 다시 풀어도 더 주지 않는다', () => {
    const d = emptyData();
    d.sentences.push(S);
    d.cards.push(makeManualCard({ sentence: S, start: 3, end: 17, meaningKo: '뜻' }));
    const id = d.cards[0].id;
    solve(d, id, '2026-12-23');
    solve(d, id, '2026-12-23');
    solve(d, id, '2026-12-23');
    expect(d.acorns.total).toBe(1);
    solve(d, id, '2026-12-24');
    expect(d.acorns.total).toBe(2);
    expect(d.acorns.lastOn).toBe('2026-12-24');
  });
  it('최초 진단 완료 보상은 5알, 재진단에는 다시 주지 않는다', () => {
    const d = emptyData();
    expect(awardDiagFirst(d, '2026-12-23')).toBe(CONFIG.acorns.diagFirst);
    expect(awardDiagFirst(d, '2026-12-23')).toBe(0);
    expect(awardDiagFirst(d, '2026-12-30')).toBe(0);
    expect(d.acorns.total).toBe(5);
  });
  it('진단 보상은 일일 학습 목표와 따로 센다', () => {
    const d = emptyData();
    awardDiagFirst(d, '2026-12-23');
    expect(todayCounts(d, '2026-12-23').learnedToday).toBe(0);
  });
  it('기존 사용자 소급: 푼 카드 수와 지난 진단 보상을 한 번만 옮기고, 학습 자료는 그대로 둔다', async () => {
    const kv = { device: new MemoryKV(), save: new MemoryKV() };
    // 도토리 기능이 없던 버전이 남긴 저장 내용
    const card = gradeCard(makeManualCard({ sentence: S, start: 3, end: 17, meaningKo: '뜻' }), { first: 'correct', hint: false, mode: 'recall', today: '2026-12-22', at: 'x' });
    await kv.device.set('englisu:where', 'device');
    await kv.device.set(PREFIX + 'core', JSON.stringify({ formatVersion: 1, sentences: [S], cards: [card.card], baselines: [] }));
    await kv.device.set(PREFIX + 'reviews', JSON.stringify([card.log]));
    await kv.device.set(PREFIX + 'level', JSON.stringify({ level: {}, diagHistory: diag20() }));
    const st = new Store(kv, fixedClock('2026-12-23T10:00:00'));
    await st.init();
    expect(st.data.acorns).toMatchObject({ total: 1 + 5, bonuses: ['diag-first'], migrated: true });
    expect(st.retroBonus).toBe(5);
    expect([st.data.sentences.length, st.data.cards.length, st.data.reviews.length, st.data.diagHistory.length]).toEqual([1, 1, 1, 20]);
    // 다시 실행해도 또 주지 않는다
    const again = new Store(kv, fixedClock('2026-12-24T10:00:00'));
    await again.init();
    expect(again.data.acorns.total).toBe(6);
    expect(again.retroBonus).toBe(0);
  });
  it('진단을 끝내지 않은 사용자에게는 진단 보상을 소급하지 않는다', () => {
    const d = emptyData();
    d.diagHistory = diag20().slice(0, 12);
    expect(migrateAcorns(d, '2026-12-23')).toBe(0);
    expect(d.acorns.total).toBe(0);
  });
  it('재실행 후에도 유지되고, 백업·복원에 포함되며 두 번 복원해도 늘지 않는다', async () => {
    const kv = { device: new MemoryKV(), save: new MemoryKV() };
    const st = new Store(kv);
    await st.init();
    awardStudy(st.data, '2026-12-23', 3);
    awardDiagFirst(st.data, '2026-12-23');
    await st.chooseStorage('device');
    const next = new Store(kv);
    await next.init();
    expect(next.data.acorns.total).toBe(8);

    const text = exportBackup(next.data, 'x');
    const target = emptyData();
    target.acorns.migrated = true;
    const r = inspectBackup(text, target);
    mergeBackup(target, r.file!);
    mergeBackup(target, r.file!);
    expect(target.acorns).toMatchObject({ total: 8, bonuses: ['diag-first'] });
    expect(awardDiagFirst(target, '2026-12-25')).toBe(0);
  });
  it('도토리가 없는 이전 백업을 복원하면 가져온 학습 기록만큼 소급한다', () => {
    const src = emptyData();
    src.sentences.push(S);
    const c = gradeCard(makeManualCard({ sentence: S, start: 3, end: 17, meaningKo: '뜻' }), { first: 'correct', hint: false, mode: 'recall', today: '2026-12-22', at: 'x' });
    src.cards.push(c.card);
    src.reviews.push(c.log!);
    const file = JSON.parse(exportBackup(src, 'x'));
    delete file.data.acorns;
    const target = emptyData();
    target.acorns.migrated = true;
    mergeBackup(target, inspectBackup(JSON.stringify(file), target).file!);
    expect(target.acorns.total).toBe(1);
  });
});
