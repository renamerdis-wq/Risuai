import { describe, expect, it } from 'vitest';
import { cleanName, clearSourceNames, renameSource, sameSource, sourceLine, sourceMode, sourceSearchText } from '../src/core/source';
import { buildRequest, buildTranslateRequest } from '../src/core/analysis';
import type { AppData, Sentence } from '../src/core/types';

const S = (id: string, over: Partial<Sentence> = {}): Sentence => ({ id, en: 'Mina looked up.', link: 'none', work: '내 작품', savedAt: '2026-06-10T00:00:00.000Z', ...over });
const D = (sentences: Sentence[]) => ({ sentences }) as unknown as AppData;

describe('출처 이름', () => {
  it('(1.99.0) 정하지 않았으면 읽어서 적기다. 별칭 · 숨기기를 고르면 읽지 않는다', () => {
    expect(sourceMode({})).toBe('read');
    expect(sourceMode({ sourceNames: 'alias' })).toBe('alias');
    expect(sourceMode({ sourceNames: 'read' })).toBe('read');
  });
  it('이름을 한 줄로 다듬는다', () => {
    expect(cleanName('  Mina \n Park\t')).toBe('Mina Park');
    expect(cleanName('')).toBeUndefined();
    expect(cleanName(3)).toBeUndefined();
    expect(cleanName('가'.repeat(100))!.length).toBe(40);
  });
  it('캐릭터 · 채팅방 순서로 보여 주고, 숨기기에서는 아무것도 보여 주지 않는다', () => {
    const s = S('a', { src: 'chat', srcName: 'Mina', srcRoom: '비 오는 날의 약속' });
    expect(sourceLine(s, 'read')).toBe('Mina · 비 오는 날의 약속');
    expect(sourceLine(s, 'hide')).toBe('');
    expect(sourceSearchText(s, 'hide')).toBe('');
    expect(sourceSearchText(s, 'alias')).toContain('mina');
  });
  it('이름이 없으면 지어내지 않는다: 직접 입력과 예제만 구분한다', () => {
    expect(sourceLine(S('a', { src: 'chat' }), 'read')).toBe('');
    expect(sourceLine(S('a', { src: 'paste' }), 'alias')).toBe('직접 입력');
    expect(sourceLine(S('a', { sample: true }), 'alias')).toBe('예제');
  });
  it('별칭은 같은 출처의 문장에만 함께 적용된다', () => {
    const a = S('a', { src: 'chat', srcChar: 'c1', srcChat: 'r1' });
    const b = S('b', { src: 'chat', srcChar: 'c1', srcChat: 'r2' });
    const c = S('c', { src: 'chat', srcChar: 'c2', srcChat: 'r3' });
    const p = S('p', { src: 'paste' });
    const data = D([a, b, c, p]);
    expect(sameSource(data, a).name.map((x) => x.id)).toEqual(['a', 'b']);
    expect(renameSource(data, a, { name: '미나', room: '첫 번째 방' })).toBe(2);
    expect([a.srcName, b.srcName, c.srcName, p.srcName]).toEqual(['미나', '미나', undefined, undefined]);
    expect([a.srcRoom, b.srcRoom]).toEqual(['첫 번째 방', undefined]);
    // 이름이 달라진 문장은 다른 묶음으로 본다(예: 같은 자리에 다른 캐릭터가 온 뒤 담은 문장)
    const d = S('d', { src: 'chat', srcChar: 'c1', srcChat: 'r4', srcName: 'Jun' });
    data.sentences.push(d);
    renameSource(data, a, { name: '미나 2', room: '첫 번째 방' });
    expect([a.srcName, b.srcName, d.srcName]).toEqual(['미나 2', '미나 2', 'Jun']);
    // 붙여넣은 문장은 그 문장만
    expect(renameSource(data, p, { name: '책' })).toBe(1);
    // 비우면 지워진다
    renameSource(data, a, { name: '', room: '' });
    expect(a.srcName).toBeUndefined();
    expect(a.srcRoom).toBeUndefined();
    expect(clearSourceNames(data)).toBe(2);
  });
  it('AI 요청에는 출처 이름이 들어가지 않는다', () => {
    const s = S('a', { src: 'chat', srcName: 'ZZNAME', srcRoom: 'ZZROOM' });
    const req = buildRequest('analyze', [{ n: 's1', en: s.en }], 'B1', false);
    expect(JSON.stringify(req) + JSON.stringify(buildTranslateRequest(s.en))).not.toMatch(/ZZNAME|ZZROOM/);
  });
});
