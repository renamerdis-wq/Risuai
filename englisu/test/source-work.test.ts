/** (1.99.0) 작품 이름은 채팅마다 따로 기억하고, 한 작품 안의 여러 출처는 나눠 보여 준다 */
import { describe, expect, it } from 'vitest';
import { rememberWork, sourceMode, splitBySource, workFor } from '../src/core/source';

const s = (id: string, chat?: string, name?: string, room?: string, at = '2026-06-0' + id.slice(-1)) => ({ id, src: chat ? 'chat' : 'paste', srcChat: chat, srcName: name, srcRoom: room, savedAt: at + 'T00:00:00.000Z' }) as any;

describe('작품 이름과 출처', () => {
  it('작품 이름: 이 채팅에서 전에 쓴 이름 → 채팅 제목 → 내 작품. 다른 채팅에서 쓴 이름은 따라오지 않는다', () => {
    const set: any = {};
    expect(workFor(set, 'A', 'Room A')).toBe('Room A');
    rememberWork(set, 'A', 'Room A');
    expect(workFor(set, 'B', 'Room B')).toBe('Room B');
    rememberWork(set, 'A', '내가 붙인 이름');
    expect(workFor(set, 'A', 'Room A (바뀐 제목)')).toBe('내가 붙인 이름');
    expect(workFor(set, 'B', '')).toBe('내 작품');
    expect(workFor(set, undefined, undefined)).toBe('내 작품');
  });
  it('기억하는 수는 200개까지(오래된 것부터 버린다)', () => {
    const set: any = {};
    for (let i = 0; i < 205; i++) rememberWork(set, 'c' + i, 'w' + i);
    expect(Object.keys(set.workByChat).length).toBe(200);
    expect(set.workByChat.c0).toBeUndefined();
    expect(set.workByChat.c204).toBe('w204');
  });
  it('출처가 하나뿐이면 나누지 않는다', () => {
    expect(splitBySource([s('a1', 'X'), s('a2', 'X'), s('a3')], 'read')).toEqual([{ label: '', items: expect.any(Array) }]);
  });
  it('여러 채팅이 한 작품에 섞였으면 채팅별로 나눈다: 이름이 있으면 이름으로, 없으면 담은 순서의 번호로', () => {
    const g = splitBySource([s('a1', 'X', 'Mina', 'Rain'), s('a2', 'Y'), s('a3', 'X', 'Mina', 'Rain'), s('a4')], 'read');
    expect(g.map((x) => [x.label, x.items.length])).toEqual([['Mina · Rain', 2], ['채팅 2', 1], ['직접 입력 · 그 밖', 1]]);
  });
  it('이름이 같은 두 방도 채팅이 다르면 따로 묶고 번호로 가른다. 숨기기를 골랐으면 이름 대신 번호만 쓴다', () => {
    const list = [s('a1', 'X', 'Mina', 'Rain'), s('a2', 'Y', 'Mina', 'Rain')];
    expect(splitBySource(list, 'read').map((x) => x.label)).toEqual(['Mina · Rain (1)', 'Mina · Rain (2)']);
    expect(splitBySource(list, 'hide').map((x) => x.label)).toEqual(['채팅 1', '채팅 2']);
  });
  it('고르지 않은 사람의 기본은 읽어서 적기다. 고른 값은 그대로다', () => {
    expect(sourceMode({})).toBe('read');
    expect(sourceMode({ sourceNames: 'alias' })).toBe('alias');
    expect(sourceMode({ sourceNames: 'hide' })).toBe('hide');
  });
});
