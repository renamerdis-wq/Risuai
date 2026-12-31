/** (L40-1) 풀던 묶음에 방금 담은 새 카드를 한 번 합친다: 지금 문항과 추가 연습의 자리는 그대로, 목표까지 남은 자리만큼만 */
import { describe, expect, it } from 'vitest';
import { mergeIntoSession } from '../src/core/store';

const card = (id: string, stage = -1, link = 'confirmed') => ({ c: { id, sentenceId: 's' + id, start: 0, end: 1, answer: 'A', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: '2026-06-01T00:00:00.000Z', srs: { stage, due: stage >= 0 ? '2026-06-10' : undefined } }, s: { id: 's' + id, en: 'A line.', ko: '문장', link, savedAt: '2026-06-01T00:00:00.000Z' } }) as any;
const mk = (ids: string[], session: any, total = 10, extra: any[] = []) => { const all = [...ids.map((id) => card(id)), ...extra]; return { cards: all.map((x) => x.c), sentences: all.map((x) => x.s), reviews: [] as any[], settings: { dailyTotal: total, dailyNew: 3 }, session: { date: '2026-06-10', done: [], retry: [], skipped: [], kind: 'new', plan: true, ...session } } as any; };

describe('L40-1 풀던 묶음에 합치기', () => {
  it('지금 문항(맨 앞)은 그대로이고, 새 카드는 정규 카드 뒤 · 추가 연습 앞에 들어간다', () => {
    const d = mk(['a', 'b', 'r', 'n1', 'n2'], { queue: ['a', 'b', 'r'], retry: ['r'] });
    expect(mergeIntoSession(d, '2026-06-10', ['n1', 'n2'])).toEqual({ added: 2, kept: 0 });
    expect(d.session.queue).toEqual(['a', 'b', 'n1', 'n2', 'r']);
  });
  it('한 번만 합친다: 이미 묶음에 있거나 푼 카드는 다시 넣지 않는다', () => {
    const d = mk(['a', 'n1'], { queue: ['a'], done: [] });
    mergeIntoSession(d, '2026-06-10', ['n1']);
    expect(mergeIntoSession(d, '2026-06-10', ['n1', 'a'])).toEqual({ added: 0, kept: 0 });
    expect(d.session.queue).toEqual(['a', 'n1']);
  });
  it('목표까지 남은 자리에서 이미 기다리는 정규 카드를 뺀 만큼만 넣고, 넘치는 수를 돌려준다(추가 연습은 자리를 차지하지 않는다)', () => {
    const d = mk(['a', 'b', 'r', 'n1', 'n2', 'n3'], { queue: ['a', 'b', 'r'], retry: ['r'] }, 3);
    expect(mergeIntoSession(d, '2026-06-10', ['n1', 'n2', 'n3'])).toEqual({ added: 1, kept: 2 });
    expect(d.session.queue).toEqual(['a', 'b', 'n1', 'r']);
  });
  it('번역 연결이 미확정인 새 카드도 합친다. 이미 배운 카드 · 꺼 둔 카드는 넣지 않는다', () => {
    const un = card('u', -1, 'unconfirmed');
    const learned = card('l', 1);
    const off = card('o');
    off.c.active = false;
    const d = mk(['a'], { queue: ['a'] }, 10, [un, learned, off]);
    expect(mergeIntoSession(d, '2026-06-10', ['u', 'l', 'o'])).toEqual({ added: 1, kept: 0 });
    expect(d.session.queue).toEqual(['a', 'u']);
  });
  it('묶음이 없거나 날짜가 다르면 아무것도 하지 않는다', () => {
    const d = mk(['a', 'n1'], { queue: ['a'], date: '2026-06-09' });
    expect(mergeIntoSession(d, '2026-06-10', ['n1'])).toEqual({ added: 0, kept: 0 });
    expect(d.session.queue).toEqual(['a']);
  });
});
