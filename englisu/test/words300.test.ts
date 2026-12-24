import { expect, it } from 'vitest';
import old from '../src/data/lexicon/words-80.json';
import draft from '../src/data/lexicon/words-300.json';
import { buildWordIndex, matchWords, validateWords, type WordEntry } from '../src/core/lexicon';

const entries = draft as WordEntry[];
const index = buildWordIndex(entries);

it('기존 80개 ID와 순서 보존, 전체 300개는 뜻 확인 전용', () => {
  expect(entries).toHaveLength(300);
  expect(entries.slice(0, 80).map((e) => e.id)).toEqual(old.map((e) => e.id));
  expect(validateWords(entries)).toEqual([]);
  expect(index.shared).toEqual([]);
  for (const e of entries) {
    expect(e.auto).toBe(false);
    for (const form of e.forms) {
      expect(matchWords(form, index)).toMatchObject([{ answer: form, lemma: e.lemma, auto: false }]);
    }
  }
});

it.each(['held out', 'lifted up', 'dropped off', 'pulled away', 'pressed down', 'stepped back', 'bent over', 'turned around'])(
  '구동사 후보 %s의 동사를 따로 추천하지 않는다',
  (en) => expect(matchWords(en, index)).toEqual([]),
);

it('부호와 줄바꿈을 넘거나 긴 단어의 일부를 부사로 보지 않는다', () => {
  expect(matchWords('Held, out. held\nout. held outside.', index).map((m) => m.answer)).toEqual(['Held', 'held', 'held']);
  expect(matchWords('held out', buildWordIndex(old as WordEntry[]))[0].lemma).toBe('hold');
});

it('표현이 차지한 범위를 제외하고 비교급과 불규칙형을 찾는다', () => {
  const en = 'He held it closer in the darkest room and froze.';
  const words = matchWords(en, index, [{ start: 3, end: 10 }]);
  expect(words.map((m) => m.lemma)).toEqual(['close', 'dark', 'freeze']);
  for (const m of words) expect(en.slice(m.start, m.end)).toBe(m.answer);
});

it('stranger는 한 번만 보여 주고 두 해석을 알린다', () => {
  const words = matchWords('A stranger.', index);
  expect(words).toHaveLength(1);
  expect(words[0].ko).toContain('비교급');
});
