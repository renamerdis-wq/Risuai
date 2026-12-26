import { describe, expect, it } from 'vitest';
import { extractAnswer } from '../src/core/extract';
import { buildIndex, buildWordIndex, chooseLowerWords, chooseWords, type LexEntry, type WordEntry } from '../src/core/lexicon';
import phrases from '../src/data/lexicon/lexicon-300.json';
import words from '../src/data/lexicon/words-1500.json';

const rp = buildIndex(phrases as LexEntry[]);
const wi = buildWordIndex(words as WordEntry[]);
const answers = (text: string) => [{ ...extractAnswer(text), recency: 0, msgId: 'm' }] as any;
const C1_ONLY = 'The candle flames began to flicker in the draught. Somewhere above them a floorboard gave a slow creak. Mina felt her resolve waver for a moment.';

describe('[C1 낱말도 보기]: C2 학습자에게 낱말 후보가 없을 때만', () => {
  it('C2 낱말이 없고 C1 낱말이 있으면 C1만 최대 세 개 고른다. 문장당 하나, 같은 낱말은 한 번', () => {
    const a = answers(C1_ONLY);
    const own = chooseWords(a, rp, wi, { level: 'C2' });
    expect(own).toEqual([]);
    const lower = chooseLowerWords(a, rp, wi, { level: 'C2' }, own);
    expect(lower.length).toBeGreaterThan(0);
    expect(lower.length).toBeLessThanOrEqual(3);
    expect(lower.every((p) => p.match.level === 'C1')).toBe(true);
    expect(new Set(lower.map((p) => p.en)).size).toBe(lower.length);
  });
  it('다른 수준의 학습자에게는 권하지 않는다', () => {
    const a = answers(C1_ONLY);
    for (const level of ['A1', 'A2', 'B1', 'B2', 'C1'] as const) expect(chooseLowerWords(a, rp, wi, { level }, [])).toEqual([]);
  });
  it('C2 낱말이 1개면 C1 최대 2개, 2개면 최대 1개만 빈자리에 권한다. C2 낱말과 그 문장은 다시 쓰지 않는다', () => {
    const a = answers(C1_ONLY + ' He rented an allotment behind the station.');
    const own = chooseWords(a, rp, wi, { level: 'C2' });
    expect(own.map((p) => p.match.lemma)).toEqual(['allotment']);
    const lower = chooseLowerWords(a, rp, wi, { level: 'C2' }, own);
    expect(lower.length).toBe(2);
    expect(lower.every((p) => p.match.level === 'C1' && p.en !== own[0].en && p.match.exprId !== own[0].match.exprId)).toBe(true);
    // 두 개가 이미 있으면 하나만, 세 개면 없음
    expect(chooseLowerWords(a, rp, wi, { level: 'C2' }, [own[0], lower[0]]).length).toBe(1);
    expect(chooseLowerWords(a, rp, wi, { level: 'C2' }, [own[0], ...lower])).toEqual([]);
  });
  it('이미 카드가 있는 낱말과 담은 문장은 뺀다. 남는 것이 없으면 빈 목록이다', () => {
    const a = answers(C1_ONLY);
    const all = chooseLowerWords(a, rp, wi, { level: 'C2' }, []);
    const known = new Set(all.map((p) => p.match.exprId));
    expect(chooseLowerWords(a, rp, wi, { level: 'C2', known }, []).every((p) => !known.has(p.match.exprId))).toBe(true);
    expect(chooseLowerWords(a, rp, wi, { level: 'C2', saved: all.map((p) => p.en) }, []).every((p) => !all.some((q) => q.en === p.en))).toBe(true);
    expect(chooseLowerWords(answers('She sat down. He looked at her.'), rp, wi, { level: 'C2' }, [])).toEqual([]);
  });
});
