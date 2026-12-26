import { describe, expect, it } from 'vitest';
import { localUse } from '../src/core/localUse';
import { fmtMoney, summarize } from '../src/core/usage';

const T = '2026-12-26';
function world() {
  const sentences = [{ id: 's1', srcChat: 'A' }, { id: 's2', srcChat: 'A' }, { id: 's3', srcChat: 'A' }, { id: 's4', srcChat: 'B' }, { id: 's5' }] as any[];
  const card = (id: string, sentenceId: string, source: string, at: string, exprId?: string, senseId?: string) => ({ id, sentenceId, source, createdAt: at, exprId, senseId });
  const cards = [
    card('c1', 's1', 'dict', '2026-12-01T01:00:00.000Z', 'en.pick_up', 'u.aaa'), // 뜻을 처음 남긴 카드
    card('c2', 's2', 'dict', '2026-12-26T01:00:00.000Z', 'en.pick_up', 'u.aaa'), // 같은 방에서 다시 씀
    card('c3', 's3', 'dict', '2026-12-26T02:00:00.000Z', 'en.pick_up', 'u.aaa'), // 또 다시 씀
    card('c4', 's4', 'dict', '2026-12-26T03:00:00.000Z', 'en.pick_up', 'u.aaa'), // 다른 방: 그 방의 내 뜻이 아니다
    card('c5', 's5', 'ai', '2026-12-26T04:00:00.000Z'),
    card('c6', 's5', 'manual', '2026-12-20T04:00:00.000Z'),
    card('c7', 's5', 'sample', '2026-12-26T04:00:00.000Z'),
  ] as any[];
  return { sentences, cards, lexUser: { schemaVersion: 1, senses: [{ exprId: 'en.pick_up', senseId: 'u.aaa', ko: '요령을 익히다', scope: 'c:A', updatedAt: '' }], muted: [] } } as any;
}

describe('AI 없이 한 일(L8)', () => {
  it('기기 추천으로 만든 카드와 내 사전의 뜻을 다시 쓴 횟수를 기간별로 센다. 샘플 카드와 다른 방은 세지 않는다', () => {
    const d = world();
    expect(localUse(d, 'today', T)).toEqual({ dict: 3, ai: 1, manual: 0, reuse: 2 });
    expect(localUse(d, 'week', T)).toEqual({ dict: 3, ai: 1, manual: 1, reuse: 2 });
    expect(localUse(d, 'month', T)).toEqual({ dict: 4, ai: 1, manual: 1, reuse: 2 });
    expect(localUse({ cards: [], sentences: [] } as any, 'all', T)).toEqual({ dict: 0, ai: 0, manual: 0, reuse: 0 });
  });
  it('내 사전에서 뜻을 지우면 다시 쓴 횟수로 세지 않는다(기록을 따로 남기지 않는다)', () => {
    const d = world();
    d.lexUser.senses = [];
    expect(localUse(d, 'all', T).reuse).toBe(0);
  });
});

describe('금액 표기와 근거', () => {
  it('원 · 엔은 정수와 자릿점으로, 달러는 소수 둘째 자리까지. 아주 작은 금액은 0으로 보이지 않는다', () => {
    expect(fmtMoney(1234.4, 'KRW')).toBe('₩1,234');
    expect(fmtMoney(0.4, 'KRW')).toBe('₩0.40');
    expect(fmtMoney(1500, 'JPY')).toBe('¥1,500');
    expect(fmtMoney(1.5)).toBe('$1.50');
    expect(fmtMoney(0.0012, 'USD')).toBe('$0.0012');
    expect(fmtMoney(1234.5, 'EUR')).toBe('€1,234.50');
    expect(fmtMoney(3, 'CAD')).toBe('CAD 3.00');
    expect(fmtMoney(0, 'KRW')).toBe('₩0');
  });
  it('합계의 근거를 나눠 센다: 추정 · 보고 · 확인 불가(합계에 넣지 않는다). 통화는 섞지 않는다', () => {
    const e = (over: any) => ({ id: 'x', at: '', date: T, feature: 'analyze', mode: 'sub', status: 'ok', sentences: 1, inChars: 10, tokenBasis: 'estimated', costKind: 'estimated', cost: 1, currency: 'USD', ...over });
    const s = summarize([e({}), e({ costKind: 'reported', cost: 2 }), e({ costKind: 'unknown', cost: undefined }), e({ currency: 'KRW', cost: 30 }), e({ status: 'cache' })] as any);
    expect([s.estCost, s.repCost, s.unknownCost, s.cache]).toEqual([2, 1, 1, 1]);
    expect(s.cost).toEqual({ USD: 3, KRW: 30 });
  });
});
