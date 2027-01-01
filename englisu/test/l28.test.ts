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
  it('78개(고급 52 + 현대 장르 25 + forlorn hope)가 보충 표현으로 들어 있다. 모두 뜻 확인용이다', () => {
    expect(rows).toHaveLength(77);
    expect(ADVANCED_PHRASES.size).toBe(78);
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


describe('1.77.0 L28-1 같은 문장 안의 두 후보', () => {
  it('표현이 잡힌 문장에서도, 그 표현과 겹치지 않는 낱말은 따로 찾을 수 있다(besidePhrases). 표현 안의 낱말은 쪼개지 않는다', async () => {
    const { extractAnswer } = await import('../src/core/extract');
    const { planWords } = await import('../src/core/lexContext');
    const { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } = await import('../src/core/lexiconData');
    const a = [{ ...extractAnswer('“The awning sagged for a moment.”'), recency: 0, msgId: 'm1' }];
    const base = { level: 'C2' as const, cover: commonIndex(), takenSentences: new Set<string>(), max: 60 };
    // 기존: 표현(for a moment)이 잡힌 문장은 낱말을 권하지 않는다
    expect(planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, base).own).toHaveLength(0);
    const beside = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { ...base, besidePhrases: true }).own;
    expect(beside.map((w) => w.match.lemma)).toEqual(['awning']);
    // 표현 안에 든 낱말(moment)은 어느 수준에서도 따로 나오지 않는다
    for (const level of ['A2', 'B1', 'B2', 'C1', 'C2'] as const) {
      const all = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { ...base, level, besidePhrases: true }).own;
      expect(all.some((w) => w.match.lemma === 'moment')).toBe(false);
    }
  });
});

describe('1.78.0 문맥에 맞는 뜻과 덩어리 표현', () => {
  it('sullen orange → 빛 · 색의 뜻을 먼저, 사람에게 쓰인 sullen 은 그대로', async () => {
    const { matchWords } = await import('../src/core/lexicon');
    const { advIndex } = await import('../src/core/lexiconData');
    const pick = (en: string) => matchWords(en, advIndex()).find((m) => m.lemma === 'sullen')!;
    expect(pick('He watched the bronze turn from sullen orange to white.').senseId).toBe('colour');
    expect(pick('He watched the bronze turn from sullen orange to white.').ko).toContain('탁하고 어두운');
    expect(pick('The boy gave her a sullen look and said nothing.').senseId).toBe('main');
    expect(pick('The boy gave her a sullen look and said nothing.').auto).toBe(false);
  });
  it('forlorn hope 는 덩어리로 찾고(관사 · 따옴표는 범위 밖), 그 안의 forlorn 은 단독으로 권하지 않는다. a forlorn child 는 낱말 그대로', async () => {
    const { extractAnswer } = await import('../src/core/extract');
    const { matchSentence } = await import('../src/core/lexicon');
    const { planWords } = await import('../src/core/lexContext');
    const { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } = await import('../src/core/lexiconData');
    const en = 'It was a ‘forlorn hope’ at best, and they all knew it.';
    const m = matchSentence(en, commonIndex()).find((x) => x.exprId === 'en.forlorn_hope')!;
    expect(en.slice(m.start, m.end)).toBe('forlorn hope');
    expect(m.ko).toBe('실현될 가망이 거의 없는 희망');
    expect(m.auto).toBe(false);
    const words = (text: string) => planWords([{ ...extractAnswer(text), recency: 0, msgId: 'm' }], rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level: 'C2', cover: commonIndex(), besidePhrases: true, takenSentences: new Set(), max: 60 }).own.map((w) => w.match.lemma);
    expect(words('“It was a forlorn hope at best, and they all knew it.”')).not.toContain('forlorn');
    expect(words('“A forlorn child stood by the gate in the rain.”')).toContain('forlorn');
  });
});

describe('1.81.0 첫인사 문장과 사전', () => {
  it('Please turn off the light. → turn off "(불 · 기기를) 끄다"를 표현으로 먼저 권하고, turn 단독은 권하지 않는다(A2)', async () => {
    const { extractAnswer } = await import('../src/core/extract');
    const { scanAll } = await import('../src/core/lexicon');
    const { fillPhrases, planWords } = await import('../src/core/lexContext');
    const { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } = await import('../src/core/lexiconData');
    const a = [{ ...extractAnswer('Please sit down by the window. Please turn off the light. Rain tapped on the glass.'), recency: 0, msgId: 'm' }];
    const scan = scanAll(a, rpIndex(), { level: 'A2' });
    const taken = new Set(scan.candidates.map((c) => c.en));
    const { commonBaseIndex } = await import('../src/core/lexiconData');
    const fills = fillPhrases(a, commonIndex(), { base: commonBaseIndex(), level: 'A2', have: scan.candidates.length, taken });
    const off = fills.find((f) => f.match.exprId === 'en.turn_off')!;
    expect(off.en).toBe('Please turn off the light.');
    expect(off.match.ko).toBe('(불 · 기기를) 끄다');
    expect(off.match.auto).toBe(false);
    const words = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level: 'A2', cover: commonIndex(), takenSentences: new Set([...taken, ...fills.map((f) => f.en)]), max: 3 }).own;
    expect(words.some((w) => w.match.lemma === 'turn')).toBe(false);
    // 목적어가 사이에 끼어도 찾는다
    const { matchSentence } = await import('../src/core/lexicon');
    expect(matchSentence('She turned the lamp off and sat in the dark.', commonIndex()).some((m) => m.exprId === 'en.turn_off')).toBe(true);
    expect(matchSentence('Turn it off, please.', commonIndex()).some((m) => m.exprId === 'en.turn_off')).toBe(true);
  });
});
