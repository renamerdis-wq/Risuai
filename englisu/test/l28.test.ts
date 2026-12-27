import { describe, expect, it } from 'vitest';
import first from '../docs/l28-2/first/tested.json';
import second from '../docs/l28-2/second/tested.json';
import third from '../docs/l28-2/third/third-tested.json';
import w1 from '../docs/l28-3/first/examples.json';
import w2 from '../docs/l28-3/second/examples.json';
import { matchSentence } from '../src/core/lexicon';
import { ADVANCED_PHRASES, advIndex, commonIndex, rpEntry, rpIndex, wordEntry, wordIndex } from '../src/core/lexiconData';
import { matchWords } from '../src/core/lexicon';

/** L28-2 · 고급 표현 52개(찌삐삐의 검수 예문: 지어낸 문장). 전부 뜻 확인용으로만 잡혀야 한다 */
const rows = [...(first as any[]), ...(second as any[]), ...(third as any[])] as { id: string; en: string; ko: string; negative: string; blank: string }[];

describe('L28-2 고급 표현', () => {
  it('77개(고급 52 + 현대 장르 25)가 보충 표현으로 들어 있다. 모두 뜻 확인용이다', () => {
    expect(rows).toHaveLength(77);
    expect(ADVANCED_PHRASES.size).toBe(77);
    for (const r of rows) {
      expect(ADVANCED_PHRASES.has(r.id)).toBe(true);
      const e = rpEntry(r.id)!;
      expect(e.senses.every((s) => ['B2', 'C1', 'C2'].includes(s.levelHint as string))).toBe(true);
      expect(e.patterns.every((p) => p.auto === false)).toBe(true);
    }
    const levels = rows.map((r) => rpEntry(r.id)!.senses[0].levelHint);
    expect([levels.filter((l) => l === 'B2').length, levels.filter((l) => l === 'C1').length, levels.filter((l) => l === 'C2').length]).toEqual([4, 57, 16]);
  });
  it('검수 예문에서 그 표현이 잡히고(뜻 확인용), 빈칸은 검수한 낱말이며, 대조 문구에서는 잡히지 않는다', () => {
    const miss: string[] = [];
    for (const r of rows) {
      const m = matchSentence(r.en, commonIndex()).find((x) => x.exprId === r.id);
      if (!m) { miss.push('못 찾음 ' + r.id); continue; }
      if (m.auto !== false) miss.push('자동 추천으로 잡힘 ' + r.id);
      if (m.answer.toLowerCase() !== r.blank.toLowerCase()) miss.push(`빈칸 ${r.id}: ${m.answer} ≠ ${r.blank}`);
      if (matchSentence(r.negative, commonIndex()).some((x) => x.exprId === r.id)) miss.push('대조 문구에서 잡힘 ' + r.id);
    }
    expect(miss).toEqual([]);
  });
  it('기존 자동 추천 사전(RP 300)의 결과는 그대로다: 고급 표현은 그 색인에 들어가지 않는다', () => {
    for (const r of rows) expect(matchSentence(r.en, rpIndex()).some((x) => x.exprId === r.id)).toBe(false);
  });
});

describe('L28-3 고급 낱말 72개', () => {
  const ws = [...(w1 as any[]), ...(w2 as any[])] as { id: string; en: string; ko: string }[];
  it('72개가 고급 낱말 보충(기존 21개 뒤)에 들어 있고 모두 C1 · C2 · 뜻 확인용이다', () => {
    expect(ws).toHaveLength(72);
    for (const w of ws) {
      const e = wordEntry(w.id)!;
      expect(e, w.id).toBeTruthy();
      expect(['C1', 'C2']).toContain(e.level);
      expect(e.auto).toBe(false);
      // 기존 낱말 사전(1,656개)의 색인에는 들어가지 않는다: 기존 추천 순서를 밀어내지 않는다
      expect([...wordIndex().byForm.values()].flat().some((x) => x.id === w.id)).toBe(false);
    }
  });
  it('검수 예문에서 그 낱말이 잡힌다', () => {
    const miss = ws.filter((w) => !matchWords(w.en, advIndex()).some((m) => m.exprId === w.id)).map((w) => w.id);
    expect(miss).toEqual([]);
  });
});

describe('1.74.0 문맥 뜻: fog · mist + hang', () => {
  it('The fog hung low over the river → 날씨 뜻, She hung the coat on a hook → 기존 뜻', async () => {
    const { matchWords } = await import('../src/core/lexicon');
    const { wordIndex } = await import('../src/core/lexiconData');
    const fog = matchWords('The fog hung low over the river.', wordIndex()).find((m) => m.lemma === 'hang')!;
    expect(fog.senseId).toBe('weather');
    expect(fog.ko).toContain('낮게 깔리다');
    expect(fog.auto).toBe(false);
    const coat = matchWords('She hung the coat on a hook.', wordIndex()).find((m) => m.lemma === 'hang')!;
    expect(coat.senseId).toBe('main');
    expect(coat.ko).toBe('걸다 / 걸려 있다');
    expect(matchWords('A thin mist was hanging over the field.', wordIndex()).find((m) => m.lemma === 'hang')!.senseId).toBe('weather');
  });
});

describe('1.74.0 L28 독립 검수 뒤 보완', () => {
  it('at the mercy of 안의 mercy 는 C2 학습자가 C1 낱말을 펼쳐도 단독으로 권하지 않는다', async () => {
    const { planWords } = await import('../src/core/lexContext');
    const { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } = await import('../src/core/lexiconData');
    const { extractAnswer } = await import('../src/core/extract');
    const a = [{ ...extractAnswer('“We are at the mercy of the storm tonight.”'), recency: 0, msgId: 'm1' }];
    const without = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level: 'C2', takenSentences: new Set(), max: 3 });
    const withCover = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level: 'C2', cover: commonIndex(), takenSentences: new Set(), max: 3 });
    expect([...without.own, ...without.lower].some((p) => p.match.lemma === 'mercy')).toBe(true);
    expect([...withCover.own, ...withCover.lower].some((p) => p.match.lemma === 'mercy')).toBe(false);
  });
  it('consent 는 동사로도 읽힌다(Did the oracle consent?)', async () => {
    const { matchWords } = await import('../src/core/lexicon');
    const { wordIndex } = await import('../src/core/lexiconData');
    expect(matchWords('Did the oracle consent?', wordIndex()).find((m) => m.lemma === 'consent')!.ko).toBe('동의, 허락 / 동의하다');
  });
});

