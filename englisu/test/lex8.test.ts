/** 사전 8차: 구동사 100개, 대명사 분리형 35개, 고르는 순서 */
import { describe, expect, it } from 'vitest';
import { blankLevels } from '../src/core/blank';
import { matchSentence, validateLexicon, type LexEntry } from '../src/core/lexicon';
import { commonIndex, commonPre8Index, lex8Tiers, RP_LEXICON, rpEntry, rpIndex } from '../src/core/lexiconData';
import { phrasalOf } from '../src/core/phrasal';
import { splitOf } from '../src/core/splitExpr';
import common from '../src/data/lexicon/phrases-common.json';
import split8 from '../src/data/lexicon/split8.json';
import type { Card, Sentence } from '../src/core/types';

const all = common as unknown as LexEntry[];
const hit = (en: string, id: string) => [...matchSentence(en, rpIndex()), ...matchSentence(en, commonIndex())].find((m) => m.exprId === id);
const cardOf = (en: string, id: string): Card => { const m = hit(en, id)!; const whole = m.mask.start === m.start && m.mask.end === m.end; return { id: 'c', sentenceId: 's', start: m.start, end: m.end, answer: en.slice(m.start, m.end), meaningKo: m.ko, short: whole ? undefined : { start: m.mask.start, end: m.mask.end }, source: 'dict', exprId: id, active: true, known: false, createdAt: '', srs: { stage: 0, due: '', firstOn: '' } } as unknown as Card; };
const steps = (en: string, id: string) => blankLevels(cardOf(en, id), { id: 's', en } as unknown as Sentence).map((r) => en.slice(r.start, r.end));

describe('사전 8차 자료', () => {
  it('표현은 모두 800개이고 형식 검사를 통과한다. 새 100개는 자동 확정이 없고 고르는 순서가 적혀 있다', () => {
    expect(RP_LEXICON.entries).toBe(800);
    expect(validateLexicon(all)).toEqual([]);
    const late = (n: number) => all.filter((e) => e.late === n);
    expect([late(1).length, late(2).length, late(3).length]).toEqual([262, 40, 60]);
    expect([...late(2), ...late(3)].every((e) => e.patterns.every((p) => (p as any).auto === false))).toBe(true);
    expect([commonPre8Index().entries, lex8Tiers().map((x) => x.entries)]).toEqual([394, [40, 60]]);
  });
  it('대명사 분리형 35개가 그 표현에 연결돼 있다', () => {
    expect((split8 as any[]).length).toBe(35);
    for (const s of split8 as { id: string; head: string[]; tail: string }[]) expect(rpEntry(s.id)?.patterns.some((p) => (p as any).t.length === 3), s.id).toBe(true);
  });
});

describe('point out', () => {
  it('pointed out 을 찾고 자동으로 확정하지 않는다(뜻이 둘: 지적하다 · 가리켜 알려 주다). 세 단계는 동사 → 짝말 → 전체', () => {
    const en = 'She pointed out a mistake in the ledger.';
    const m = hit(en, 'en.point_out')!;
    expect([en.slice(m.start, m.end), m.auto]).toEqual(['pointed out', false]);
    expect(rpEntry('en.point_out')!.senses.map((s) => s.ko)).toEqual(['지적하다', '가리켜 알려 주다']);
    expect(steps(en, 'en.point_out')).toEqual(['pointed', 'out', 'pointed out']);
  });
  it('point at · the point of 는 point out 으로 잡지 않는다', () => {
    expect(hit('She pointed at the door.', 'en.point_out')).toBeUndefined();
    expect(hit('The point of the story was lost on him.', 'en.point_out')).toBeUndefined();
  });
  it('pointed it out: it 은 빈칸에 들어가지 않는다. 한 번에 한 곳씩(동사 → 짝말), 표현 전체 단계는 없다', () => {
    const en = 'She pointed it out to the others.';
    const m = hit(en, 'en.point_out')!;
    expect(en.slice(m.start, m.end)).toBe('pointed it out');
    const sp = splitOf('en.point_out', en, m.start, m.end)!;
    expect([sp.cores.map((c) => en.slice(c.start, c.end)), sp.objectText]).toEqual([['pointed', 'out'], 'it']);
    expect(steps(en, 'en.point_out')).toEqual(['pointed', 'out']);
    expect(phrasalOf(cardOf(en, 'en.point_out'), en)).toBeUndefined();
    expect(steps(en, 'en.point_out').some((t) => /\bit\b/.test(t))).toBe(false);
  });
  it('them 이 사이에 끼어도 같다', () => {
    const en = 'He pointed them out one by one.';
    expect(steps(en, 'en.point_out')).toEqual(['pointed', 'out']);
  });
});
