import { describe, expect, it } from 'vitest';
import { ensureCare, mergeCare } from '../src/core/care';
import { acceptReply, canWrite, cleanGifts, firstReplyText, giftsOf, LETTERS, memoriesOf, replyReady, writeLetter } from '../src/core/gifts';
import type { AppData } from '../src/core/types';

const T0 = Date.UTC(2026, 5, 10, 3);
const H = 3600000;
const fresh = (): AppData => ({ sentences: [], cards: [], reviews: [], settings: {} }) as unknown as AppData;

describe('선물과 추억', () => {
  it('손편지는 준비된 문구로 한 통만 보낸다', () => {
    const d = fresh();
    expect(canWrite(giftsOf(ensureCare(d, T0)))).toBe(true);
    expect(writeLetter(d, 9, T0, '2026-06-10')).toBeUndefined();
    const m = writeLetter(d, 1, T0, '2026-06-10')!;
    expect([m.from, m.kind, m.text]).toEqual(['me', 'letter', LETTERS[1]]);
    expect(writeLetter(d, 0, T0 + 5, '2026-06-10')).toBeUndefined();
    expect(giftsOf(d.care!).memories).toHaveLength(1);
  });
  it('첫 답례는 다음 방문에: 한 시간이 지났거나 학습일이 바뀌어야 준비된다', () => {
    const d = fresh();
    expect(replyReady(d.care, T0, '2026-06-10')).toBe(false);
    writeLetter(d, 0, T0, '2026-06-10');
    expect(replyReady(d.care, T0 + 10 * 60000, '2026-06-10')).toBe(false);
    expect(acceptReply(d, T0 + 10 * 60000, '2026-06-10')).toBeUndefined();
    expect(replyReady(d.care, T0 + H, '2026-06-10')).toBe(true);
    expect(replyReady(d.care, T0 + 60000, '2026-06-11')).toBe(true);
  });
  it('답례는 한 번만 받고, 그때의 호칭으로 문구를 남긴다(나중에 호칭을 바꿔도 그대로)', () => {
    const d = fresh();
    writeLetter(d, 0, T0, '2026-06-10');
    const m = acceptReply(d, T0 + H, '2026-06-10', ' 도토리 ')!;
    expect([m.id, m.from, m.item, m.title]).toEqual(['first-reply', 'ingsu', 'pebble', '하트 돌멩이']);
    expect(m.text.startsWith('도토리, 산책하다가')).toBe(true);
    expect(acceptReply(d, T0 + 2 * H, '2026-06-10', '다른이름')).toBeUndefined();
    expect(replyReady(d.care, T0 + 2 * H, '2026-06-11')).toBe(false);
    expect(giftsOf(d.care!).memories.find((x) => x.id === 'first-reply')!.text).toBe(m.text);
    expect(firstReplyText()).toMatch(/^산책하다가/);
  });
  it('추억: 최신순, 받은 선물 · 준 선물 · 편지로 나눠 본다', () => {
    const d = fresh();
    writeLetter(d, 2, T0, '2026-06-10');
    acceptReply(d, T0 + H, '2026-06-10');
    const g = giftsOf(d.care!);
    expect(memoriesOf(g).map((m) => m.id)).toEqual(['first-reply', 'first-letter']);
    expect(memoriesOf(g, 'got').map((m) => m.id)).toEqual(['first-reply']);
    expect(memoriesOf(g, 'gave').map((m) => m.id)).toEqual(['first-letter']);
    expect(memoriesOf(g, 'letter').map((m) => m.id)).toEqual(['first-letter']);
  });
  it('백업을 합쳐도 같은 선물이 두 번 생기지 않고, 받은 추억이 사라지지 않는다', () => {
    const a = fresh();
    writeLetter(a, 0, T0, '2026-06-10');
    const backup = JSON.parse(JSON.stringify(a.care));
    acceptReply(a, T0 + H, '2026-06-10');
    // 답례를 받기 전의 백업을 합친다: 받은 답례는 남고, 다시 받을 수 없다
    mergeCare(a, { ...backup, changedAt: T0 + 9 * H }, T0 + 10 * H);
    expect(giftsOf(a.care!).memories.map((m) => m.id).sort()).toEqual(['first-letter', 'first-reply']);
    expect(replyReady(a.care, T0 + 10 * H, '2026-06-11')).toBe(false);
    // 답례를 받은 뒤의 백업을 받기 전 기기에 합친다: 받은 것으로 된다
    const b = fresh();
    writeLetter(b, 0, T0, '2026-06-10');
    mergeCare(b, JSON.parse(JSON.stringify(a.care)), T0 + 10 * H);
    expect(giftsOf(b.care!).memories).toHaveLength(2);
    expect(acceptReply(b, T0 + 11 * H, '2026-06-11')).toBeUndefined();
  });
  it('불러온 값은 다듬는다: 모양이 다른 항목과 같은 ID는 버린다', () => {
    const ok = { id: 'x', at: '2026-06-10T00:00:00.000Z', day: '2026-06-10', from: 'me', kind: 'letter', item: 'letter', title: '손편지', text: '안녕' };
    const g = cleanGifts({ memories: [ok, { ...ok }, { ...ok, id: 'y', from: 'someone' }, { id: 'z' }, null], letterAt: 'soon' })!;
    expect(g.memories.map((m) => m.id)).toEqual(['x']);
    expect(g.letterAt).toBeUndefined();
    expect(cleanGifts(3)).toBeUndefined();
  });
});
