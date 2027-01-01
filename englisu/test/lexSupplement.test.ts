import { describe, expect, it } from 'vitest';
import { extractAnswer } from '../src/core/extract';
import { buildWordIndex, chooseWords, matchSentence, scanAll, matchWords, validateLexicon, validateWords, type LexEntry, type WordEntry } from '../src/core/lexicon';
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
  it('표현 54개 · 초급 낱말 140개 · 고급 낱말 21개. 기존 사전과 합쳐도 형식 오류와 형태 충돌이 없다. 전부 뜻 확인용이다', () => {
    expect([common.length, basic.length, adv.length]).toEqual([316, 140, 21]);
    expect(validateLexicon([...base, ...common] as LexEntry[])).toEqual([]);
    const all = [...words, ...basic, ...adv] as WordEntry[];
    expect(validateWords(all)).toEqual([]);
    // (L33) strained 만 두 낱말(형용사 strained · 동사 strain)에 함께 속한다: 뜻 고르기에서 양쪽 풀이를 모아 보인다
    expect(buildWordIndex(all).shared.sort()).toEqual(['bore', 'bored', 'bound', 'fell', 'found', 'ground', 'hearing', 'lay', 'left', 'rose', 'saw', 'strained', 'wound']);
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
      ['Voss let go of the handle.', 'go', false], ['She was letting go.', 'go', false], ['He let a few seconds go by.', 'go', false], ['Let him go home.', 'go', true], ['We go to school.', 'go', true],
      ['It turned out fine.', 'turn', false], ['She turned the key.', 'turn', true],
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
  it('go back and forth 는 보태지 않는다(돌아가다가 아니다)', () => {
    const f = (t: string) => fillPhrases(answers(t), commonIndex(), { level: 'A2', have: 0, taken: new Set() }).map((p) => p.match.display);
    expect(f('The wipers went back and forth all night.')).toEqual([]);
    expect(f('She went back to the desk.')).toEqual(['go back']);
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

describe('보충 사전: 표현 먼저, go · come 은 한 번만', () => {
  it('보충 표현이 잡힌 문장은 낱말에 주지 않는다(화면이 쓰는 순서)', () => {
    const text = 'They lay there listening to the rain. The bench was empty. Her pencil was very sharp. Did she have brothers?';
    const a = answers(text);
    const fills = fillPhrases(a, commonIndex(), { level: 'A2', have: 0, taken: new Set() });
    expect(fills.map((p) => p.match.display)).toEqual(['listen to']);
    const own = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level: 'A2', max: 3, takenSentences: new Set(fills.map((f) => f.en)) }).own;
    expect(own.some((w) => w.en === fills[0].en)).toBe(false);
    expect(own.length).toBeGreaterThan(0);
  });
  it('초급 학습자에게 go 와 come 은 한 번의 찾기에서 합쳐 하나만 권한다', () => {
    const text = 'We go to school. They came to the door. She went to the shop. He comes here every day. The week was long.';
    const own = plan(text, 'A1').own;
    expect(own.filter((w) => w.match.lemma === 'go' || w.match.lemma === 'come').length).toBe(1);
  });
});

describe('뒤따르는 말 때문에 뜻이 달라지는 표현은 권하지 않는다(1.52.0)', () => {
  const offered = (line: string, id: string) => scanAll(answers(line), rpIndex(), { level: 'B1', block: blockedPhrase, maxCandidates: Infinity }).confirm.some((c) => c.match.exprId === id);
  it("take one's hand: 손을 내리거나 떼는 동작에는 권하지 않고, 손을 잡는 장면에는 권한다", () => {
    for (const line of ['Jun took his hand away from the kettle.', 'The nurse took her hand off the rail.', 'He took his hand down slowly.', 'Dana took her hand back at once.']) expect(offered(line, 'en.take_poss_hand'), line).toBe(false);
    for (const line of ['Jun took her hand and led her across the bridge.', 'She took his hand.']) expect(offered(line, 'en.take_poss_hand'), line).toBe(true);
  });
  it('step out of: 신발 · 옷을 벗는 동작에는 권하지 않고, 걸어 나오는 장면에는 권한다', () => {
    for (const line of ['Noah stepped out of his shoes by the mat.', 'She stepped out of the wet dress.', 'They stepped out of their muddy boots.']) expect(offered(line, 'en.step_out_of'), line).toBe(false);
    for (const line of ['Noah stepped out of the elevator.', 'She stepped out of the car and waved.']) expect(offered(line, 'en.step_out_of'), line).toBe(true);
  });
});

