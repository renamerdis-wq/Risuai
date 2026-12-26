import { describe, expect, it } from 'vitest';
import { cardsOfSense, editSense, mergeLexUser, readLexUser, rememberSense, removeSense, scopeOfChat, sensesByScope, userSenses, mute } from '../src/core/lexUser';
import { emptyData, exportBackup, inspectBackup } from '../src/core/store';
import { hashString } from '../src/core/text';

const A = scopeOfChat('chat-A');
const B = scopeOfChat('chat-B');
function world() {
  const data = emptyData();
  const add = (id: string, chat: string, exprId: string, senseId: string, ko: string) => {
    data.sentences.push({ id: 's' + id, en: 'A made-up line ' + id + '.', link: 'confirmed', work: '', savedAt: '', src: 'chat', srcChat: hashString('chat\u0001' + chat) } as any);
    data.cards.push({ id: 'c' + id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: ko, source: 'dict', active: true, known: false, createdAt: '', srs: { stage: -1 }, exprId, senseId } as any);
  };
  const a = rememberSense(data, { exprId: 'en.pick_up', ko: '요령을 익히다', scope: A }, '2026-12-01T00:00:00.000Z', () => 0.5);
  rememberSense(data, { exprId: 'en.pick_up', senseId: 'lift', ko: '집어 들다', scope: B }, '2026-12-02T00:00:00.000Z');
  add('1', 'chat-A', 'en.pick_up', a.senseId, '요령을 익히다');
  add('2', 'chat-A', 'en.pick_up', a.senseId, '내가 따로 고친 뜻'); // 카드에서 직접 손본 것
  add('3', 'chat-B', 'en.pick_up', a.senseId, '요령을 익히다'); // 다른 방(같은 ID가 우연히 같아도 건드리지 않는다)
  return { data, a };
}

describe('내 사전(L6)', () => {
  it('방마다 따로 둔다: 한 방에서 남긴 뜻은 다른 방에서 보이지 않는다', () => {
    const { data } = world();
    expect(userSenses(data, 'en.pick_up', A).map((s) => s.ko)).toEqual(['요령을 익히다']);
    expect(userSenses(data, 'en.pick_up', B).map((s) => s.ko)).toEqual(['집어 들다']);
    const g = sensesByScope(data);
    expect(g.map((x) => [x.scope, x.senses.length])).toEqual([[B, 1], [A, 1]]); // 최근에 손댄 방부터
  });
  it('고치면 같은 방에서 그 뜻으로 만든 카드만 함께 고친다. 카드에서 직접 손본 뜻과 다른 방은 그대로', () => {
    const { data, a } = world();
    expect(cardsOfSense(data, a).map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(editSense(data, a, '   (일을) 금방 배우다   ', '2026-12-05T00:00:00.000Z')).toBe(1);
    expect(data.cards.map((c) => c.meaningKo)).toEqual(['(일을) 금방 배우다', '내가 따로 고친 뜻', '요령을 익히다']);
    expect(userSenses(data, 'en.pick_up', A)[0]).toMatchObject({ ko: '(일을) 금방 배우다', updatedAt: '2026-12-05T00:00:00.000Z' });
    expect(userSenses(data, 'en.pick_up', B)[0].ko).toBe('집어 들다');
    expect(editSense(data, a, '   ', '2026-12-06T00:00:00.000Z')).toBe(-1); // 빈 뜻으로는 고치지 않는다
    expect(editSense(data, a, 'ㄱ'.repeat(60), '2026-12-06T00:00:00.000Z')).toBe(1);
    expect(userSenses(data, 'en.pick_up', A)[0].ko.length).toBe(40);
  });
  it('지워도 카드와 문장은 남고, 그 방에서만 지워진다', () => {
    const { data, a } = world();
    const before = JSON.stringify([data.cards, data.sentences]);
    expect(removeSense(data, a)).toBe(true);
    expect(removeSense(data, a)).toBe(false);
    expect(JSON.stringify([data.cards, data.sentences])).toBe(before);
    expect(userSenses(data, 'en.pick_up', A)).toEqual([]);
    expect(userSenses(data, 'en.pick_up', B).length).toBe(1);
  });
  it('백업에 들어가고 복원된다. 합칠 때 같은 뜻은 더 최근에 고친 쪽', () => {
    const { data, a } = world();
    mute(data, 'en.at_last', A, '2026-12-03T00:00:00.000Z');
    const seen = inspectBackup(exportBackup(data, '2026-12-25T00:00:00.000Z'), emptyData());
    expect(seen.ok).toBe(true);
    const lu = readLexUser(seen.file!.data.lexUser)!;
    expect([lu.senses.length, lu.muted.length]).toEqual([2, 1]);
    // 예문은 개인 사전에 들어가지 않는다(표현 · 뜻 · 방 · 시각만)
    expect(Object.keys(lu.senses[0]).sort()).toEqual(['exprId', 'ko', 'scope', 'senseId', 'updatedAt']);
    const other = emptyData();
    rememberSense(other, { exprId: 'en.pick_up', senseId: a.senseId, ko: '옛 뜻', scope: A }, '2026-11-01T00:00:00.000Z');
    mergeLexUser(other, lu);
    expect(userSenses(other, 'en.pick_up', A)[0].ko).toBe('요령을 익히다');
    editSense(other, userSenses(other, 'en.pick_up', A)[0], '더 새 뜻', '2026-12-30T00:00:00.000Z');
    mergeLexUser(other, lu);
    expect(userSenses(other, 'en.pick_up', A)[0].ko).toBe('더 새 뜻');
  });
});
