import { describe, expect, it } from 'vitest';
import { extractAnswer } from '../src/core/extract';
import { buildWordIndex, chooseWords, matchSentence, matchWords, validateLexicon, validateWords, type LexEntry, type WordEntry } from '../src/core/lexicon';
import { blockedPhrase, fillPhrases, planWords, safeBasic } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } from '../src/core/lexiconData';
import { wordCount } from '../src/core/text';
import base from '../src/data/lexicon/lexicon-300.json';
import common from '../src/data/lexicon/phrases-common.json';
import words from '../src/data/lexicon/words-1500.json';
import basic from '../src/data/lexicon/words-basic.json';
import adv from '../src/data/lexicon/words-adv.json';

const answers = (text: string) => [{ ...extractAnswer(text), recency: 0, msgId: 'm' }] as any;
const plan = (text: string, level: any, extra: any = {}) => planWords(answers(text), rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, max: 3, ...extra });

describe('보충 사전: 자료', () => {
  it('표현 53개 · 초급 낱말 140개 · 고급 낱말 12개. 기존 사전과 합쳐도 형식 오류와 형태 충돌이 없다. 전부 뜻 확인용이다', () => {
    expect([common.length, basic.length, adv.length]).toEqual([53, 140, 12]);
    expect(validateLexicon([...base, ...common] as LexEntry[])).toEqual([]);
    const all = [...words, ...basic, ...adv] as WordEntry[];
    expect(validateWords(all)).toEqual([]);
    expect(buildWordIndex(all).shared).toEqual([]);
    expect((common as LexEntry[]).every((e) => e.patterns.every((p) => p.auto === false))).toBe(true);
    expect([...basic, ...adv].every((w: any) => w.auto === false)).toBe(true);
  });
});

describe('보충 사전: 문맥 제외', () => {
  it('hang on 뒤에 대명사 · 한정사가 오면 빼고, hang on a minute · hang on to …는 남긴다', () => {
    for (const [line, ok] of [['What hung on it?', false], ['A coat hangs on the door.', false], ['Hanging on her wall', false], ['Hang on!', true], ['Hang on a minute.', true], ['Hang on to me.', true]] as const)
      expect(matchSentence(line, commonIndex()).some((m) => m.exprId === 'en.hang_on' && !blockedPhrase(m.exprId, line.slice(m.end))), line).toBe(ok);
  });
  it('새 초급 동사: 구동사 자리 · 화자 표시 · see to · give way는 빼고 평범한 쓰임은 남긴다', () => {
    for (const [line, lemma, ok] of [
      ['The sock came up later.', 'come', false], ['The lid came off.', 'come', false], ['Go on, then.', 'go', false],
      ['“Okay,” Ines said.', 'say', false], ['“Go,” said Eva.', 'say', false], ['She said hello.', 'say', true], ['“I said no.”', 'say', true],
      ['Before she knew it, the door opened.', 'know', false], ['He knew it.', 'know', true], ['I’m telling you, it works.', 'tell', false],
      ['She sees to it.', 'see', false], ['The gate gave way.', 'give', false], ['I see two birds.', 'see', true], ['Give it back.', 'give', true],
    ] as const) {
      const m = matchWords(line, wordIndex()).find((w) => w.lemma === lemma);
      expect(m, line).toBeTruthy();
      expect(safeBasic(line, m!, BASIC_VERBS), line).toBe(ok);
    }
  });
});

describe('보충 사전: 낱말 고르기', () => {
  const EASY = 'Did she have brothers? The top layer of rice was almost white. Her pencil was very sharp. One did not find new things. The bench was empty. He wrote a few words on the card.';
  it('초급은 자기 수준 낱말을 두 칸 먼저 채우고, 20단어를 넘는 문장은 쓰지 않는다', () => {
    const long = 'The fifth time her legs went almost straight, and Priya clapped so loudly that a dinner lady turned round to look at them.';
    for (const level of ['A1', 'A2'] as const) {
      const own = plan(EASY + ' ' + long, level).own;
      expect(own.length).toBe(3);
      expect(own.slice(0, 2).every((p) => p.match.level === level), level).toBe(true);
      expect(own.every((p) => wordCount(p.en) <= 20)).toBe(true);
    }
  });
  it('초급이 아니면 기존 낱말 추천이 앞자리에 그대로 남는다(보충은 빈자리에만)', () => {
    const text = EASY + ' “They so often are,” said Pell mildly. The sound frayed at the same place. He drew back at once.';
    for (const level of ['B1', 'B2', 'C1'] as const) {
      const before = chooseWords(answers(text), rpIndex(), wordIndex(), { level, max: 3 });
      const own = plan(text, level).own;
      expect(own.slice(0, before.length).map((p) => p.match.exprId)).toEqual(before.map((p) => p.match.exprId));
      expect(new Set(own.map((p) => p.en)).size).toBe(own.length);
    }
  });
  it('고급 낱말 보충은 빈자리에 들어가고, C2 학습자의 [C1 낱말도 보기]에도 들어간다', () => {
    const text = 'She answered him gravely. The old man smiled mildly at them.';
    expect(plan(text, 'C1').own.map((p) => p.match.lemma).sort()).toEqual(['gravely', 'mildly']);
    const c2 = plan(text, 'C2');
    expect(c2.own).toEqual([]);
    expect(c2.lower.map((p) => p.match.lemma).sort()).toEqual(['gravely', 'mildly']);
    // 이미 카드가 있는 낱말은 뺀다
    expect(plan(text, 'C1', { known: new Set(['w.gravely']) }).own.map((p) => p.match.lemma)).toEqual(['mildly']);
  });
});

describe('보충 사전: 표현 보충', () => {
  const TEXT = 'The sound went away into the house and did not come back. He drew a cord and laid what hung on it beside the bread.';
  const fill = (level: any, extra: any = {}) => fillPhrases(answers(TEXT), commonIndex(), { level, have: 0, taken: new Set(), ...extra });
  it('학습자 수준과 같거나 한 단계 위만, 많아야 두 개. 고급 학습자에게는 쉬운 표현을 보태지 않는다', () => {
    expect(fill('A2').map((p) => p.match.display)).toEqual(['come back']);
    expect(fill('A1').map((p) => p.match.display)).toEqual(['come back']);
    for (const level of ['B2', 'C1', 'C2'] as const) expect(fill(level)).toEqual([]);
    expect(fill('A2').every((p) => p.match.auto === false)).toBe(true);
  });
  it('hung on it 은 보태지 않는다', () => {
    expect(fill('B1').some((p) => p.match.exprId === 'en.hang_on')).toBe(false);
    expect(fill('A2').some((p) => p.match.exprId === 'en.hang_on')).toBe(false);
  });
  it('이미 담은 표현 · 문장, 다른 후보가 차지한 문장, 자리가 없을 때는 보태지 않는다', () => {
    const one = fill('A2')[0];
    expect(fill('A2', { known: new Set([`${one.match.exprId}#${one.match.senseId}`]) })).toEqual([]);
    expect(fill('A2', { saved: [one.en] })).toEqual([]);
    expect(fill('A2', { taken: new Set([one.en]) })).toEqual([]);
    expect(fill('A2', { have: 10 })).toEqual([]);
    expect(fill('A2', { have: 9 }).length).toBe(1);
  });
  it('초급에게는 20단어를 넘는 문장을 권하지 않는다', () => {
    const long = 'When the rain stopped and the wind dropped a little, the three of them walked slowly down to the harbour and did not come back.';
    expect(wordCount(long)).toBeGreaterThan(20);
    expect(fillPhrases(answers(long), commonIndex(), { level: 'A2', have: 0, taken: new Set() })).toEqual([]);
  });
});
