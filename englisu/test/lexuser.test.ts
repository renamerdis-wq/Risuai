import { describe, expect, it } from 'vitest';
import { cleanMeaning, isMuted, mergeLexUser, mute, readLexUser, rememberSense, scopeOfChat, unmute, userSenses, MEANING_MAX } from '../src/core/lexUser';
import { emptyData, exportBackup, inspectBackup, mergeBackup } from '../src/core/store';

const A = scopeOfChat('char1:chatA');
const B = scopeOfChat('char1:chatB');

describe('개인 뜻과 다시 묻지 않기', () => {
  it('방 구분값은 불투명하고 방마다 다르다', () => {
    expect(A).toMatch(/^c:/);
    expect(A).not.toContain('chatA');
    expect(A).not.toBe(B);
  });
  it('뜻은 40자로 다듬고, 같은 방·표현·뜻은 고쳐 쓴다', () => {
    const d = emptyData();
    const long = '가'.repeat(60);
    expect(cleanMeaning('  손을   뻗다 ')).toBe('손을 뻗다');
    expect(cleanMeaning(long)).toHaveLength(MEANING_MAX);
    const a = rememberSense(d, { exprId: 'en.pick_up', ko: '주워 들다', scope: A }, '2026-01-01T00:00:00.000Z', () => 0.5);
    expect(a.senseId).toMatch(/^u\.[0-9a-z]{6}$/);
    rememberSense(d, { exprId: 'en.pick_up', ko: '주워 들다', scope: A }, '2026-01-02T00:00:00.000Z');
    rememberSense(d, { exprId: 'en.pick_up', senseId: 'lift', ko: '~을 집어 들다', scope: A }, '2026-01-03T00:00:00.000Z');
    expect(d.lexUser!.senses).toHaveLength(2);
    expect(userSenses(d, 'en.pick_up', A).map((s) => s.senseId)[0]).toBe('lift'); // 최근 것부터
  });
  it('다른 방에는 보이지 않는다', () => {
    const d = emptyData();
    rememberSense(d, { exprId: 'en.pick_up', ko: '주워 들다', scope: A }, 'x');
    mute(d, 'en.turn_down', A, 'x');
    expect(userSenses(d, 'en.pick_up', B)).toEqual([]);
    expect([isMuted(d, 'en.turn_down', A), isMuted(d, 'en.turn_down', B)]).toEqual([true, false]);
  });
  it('다시 묻지 않기는 되돌릴 수 있다', () => {
    const d = emptyData();
    mute(d, 'en.a', A, 'x');
    mute(d, 'en.a', A, 'x');
    mute(d, 'en.b', B, 'x');
    expect(d.lexUser!.muted).toHaveLength(2);
    expect(unmute(d, 'en.a', A)).toBe(1);
    expect(unmute(d)).toBe(1);
    expect(d.lexUser!.muted).toEqual([]);
  });
  it('형식이 틀린 저장값은 버린다', () => {
    expect(readLexUser(undefined)).toBeUndefined();
    expect(readLexUser({ schemaVersion: 2, senses: [] })).toBeUndefined();
    const r = readLexUser({ schemaVersion: 1, senses: [{ exprId: 'e', senseId: 's', ko: '뜻', scope: A, updatedAt: 't' }, { exprId: 'e' }, null], muted: [{ exprId: 'e', scope: A }, 3] })!;
    expect([r.senses.length, r.muted.length]).toEqual([1, 1]);
  });
  it('백업에 들어가고, 합칠 때 같은 뜻은 더 최근에 고친 쪽을 쓴다', () => {
    const mine = emptyData();
    rememberSense(mine, { exprId: 'en.x', senseId: 'main', ko: '옛 뜻', scope: A }, '2026-01-01T00:00:00.000Z');
    const other = emptyData();
    rememberSense(other, { exprId: 'en.x', senseId: 'main', ko: '새 뜻', scope: A }, '2026-02-01T00:00:00.000Z');
    rememberSense(other, { exprId: 'en.y', ko: '다른 방의 뜻', scope: B }, '2026-02-01T00:00:00.000Z');
    mute(other, 'en.z', B, 'x');
    const file = inspectBackup(exportBackup(other, '2026-02-02T00:00:00.000Z'), mine);
    expect(file.ok).toBe(true);
    mergeBackup(mine, file.file!);
    expect(userSenses(mine, 'en.x', A)[0].ko).toBe('새 뜻');
    expect(userSenses(mine, 'en.y', B)).toHaveLength(1);
    expect(isMuted(mine, 'en.z', B)).toBe(true);
    // 더 오래된 쪽을 합쳐도 되돌아가지 않는다
    const older = emptyData();
    rememberSense(older, { exprId: 'en.x', senseId: 'main', ko: '옛 뜻', scope: A }, '2025-01-01T00:00:00.000Z');
    mergeLexUser(mine, older.lexUser);
    expect(userSenses(mine, 'en.x', A)[0].ko).toBe('새 뜻');
  });
});
