import { describe, expect, it } from 'vitest';
import { CASES, emptyDetective, mergeDetective, pickProp, pickWord, readDetective, replay, type DetectiveState } from '../src/core/detective';
import { newlyCompleted, ownedPhotos, photoStatus, PHOTOS } from '../src/core/detectivePhotos';
import { emptyData, exportBackup, inspectBackup, mergeBackup } from '../src/core/store';

const solve = (d: DetectiveState, id: string, day = '2026-12-20') => {
  const c = CASES.find((x) => x.id === id)!;
  for (let i = 0; i < 3; i++) pickWord(d, c, i, c.clues[i].at);
  return pickProp(d, c, c.answer, day);
};
const S1 = PHOTOS[0].required;
const S2 = PHOTOS[1].required;
const owned = (d: DetectiveState) => ownedPhotos(d).map((x) => x.photo.id);

describe('잉수 탐정단 · 시즌 기념사진', () => {
  it('사진마다 그 시즌의 여섯 사건이 고정돼 있고, 모두 실제 사건이다', () => {
    expect(PHOTOS.map((p) => [p.id, p.season, p.required.length])).toEqual([['detective-s1', 1, 6], ['detective-s2', 2, 6]]);
    for (const p of PHOTOS) for (const id of p.required) expect(CASES.some((c) => c.id === id && id.startsWith(`s${p.season}-`)), id).toBe(true);
    expect(new Set([...S1, ...S2]).size).toBe(12);
  });
  it('양쪽 세 편씩, 각 시즌의 마지막 번호만 먼저 풀면 0장', () => {
    const d = emptyDetective();
    for (const id of [...S1.slice(0, 3), ...S2.slice(0, 3)]) solve(d, id);
    expect(owned(d)).toEqual([]);
    expect(photoStatus(d).map((x) => [x.done, x.need])).toEqual([[3, 6], [3, 6]]);
    const e = emptyDetective();
    solve(e, 's1-06');
    solve(e, 's2-06');
    expect(owned(e)).toEqual([]);
  });
  it('시즌 2만 여섯 편 → 시즌 1까지: Ⅱ 먼저, 이어서 Ⅰ과 전체 축하 한 번', () => {
    const d = emptyDetective();
    let before = photoStatus(d);
    for (const id of S2.slice(0, 5)) solve(d, id, '2026-12-21');
    expect(newlyCompleted(before, photoStatus(d))).toBeUndefined();
    before = photoStatus(d);
    solve(d, S2[5], '2026-12-22');
    expect(newlyCompleted(before, photoStatus(d))).toEqual({ id: 'detective-s2', all: false });
    expect(owned(d)).toEqual(['detective-s2']);
    for (const id of S1.slice(0, 5)) solve(d, id, '2026-12-23');
    before = photoStatus(d);
    solve(d, S1[5], '2026-12-24');
    expect(newlyCompleted(before, photoStatus(d))).toEqual({ id: 'detective-s1', all: true });
    expect(owned(d)).toEqual(['detective-s2', 'detective-s1']);
    // 완성일은 여섯 첫 해결일 중 가장 늦은 날
    expect(photoStatus(d).map((x) => x.got)).toEqual(['2026-12-24', '2026-12-22']);
  });
  it('재도전 · 다시 해결: 새로 완성된 것이 없고(축하 없음) 소장은 그대로', () => {
    const d = emptyDetective();
    for (const id of S1) solve(d, id);
    const before = photoStatus(d);
    const c = CASES.find((x) => x.id === 's1-03')!;
    replay(d, c);
    expect(owned(d)).toEqual(['detective-s1']);
    solve(d, 's1-03', '2026-12-30');
    expect(newlyCompleted(before, photoStatus(d))).toBeUndefined();
    expect(photoStatus(d)[0].got).toBe('2026-12-20');
  });
  it('구판 기록에 바로 소급한다: 아홉 편 → 1장, 열두 편 → 2장', () => {
    const nine = readDetective({ solved: Object.fromEntries([...S1, ...S2.slice(0, 3)].map((id) => [id, '2026-12-20'])), pos: {} })!;
    expect(owned(nine)).toEqual(['detective-s1']);
    const all = readDetective({ solved: Object.fromEntries([...S1, ...S2].map((id, i) => [id, i < 6 ? '2026-12-20' : '2026-12-26'])), pos: {} })!;
    expect(owned(all)).toEqual(['detective-s1', 'detective-s2']);
    expect(ownedPhotos(undefined)).toEqual([]);
  });
  it('백업을 두 번 합쳐도 중복이 없고, 다섯 편 저장 + 나머지 한 편 복원이면 1장(무관한 사건의 날짜는 세지 않는다)', () => {
    const here = emptyData();
    here.detective = emptyDetective();
    for (const id of S1.slice(0, 5)) solve(here.detective, id, '2026-12-10');
    const there = emptyData();
    there.detective = emptyDetective();
    solve(there.detective, S1[5], '2026-12-15');
    solve(there.detective, 's2-02', '2026-12-28');
    const file = inspectBackup(exportBackup(there, '2026-12-29T00:00:00.000Z'), here).file!;
    mergeBackup(here, file);
    mergeBackup(here, file);
    expect(owned(here.detective!)).toEqual(['detective-s1']);
    expect(photoStatus(here.detective)[0].got).toBe('2026-12-15');
    expect(photoStatus(here.detective)[1]).toMatchObject({ done: 1, need: 6 });
    // 저장 데이터와 백업에 사진을 넣지 않는다
    const text = exportBackup(here, '2026-12-29T00:00:00.000Z');
    expect(/album|photo|webp/i.test(text)).toBe(false);
    void mergeDetective;
  });
});
