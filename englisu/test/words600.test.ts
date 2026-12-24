import { expect, it } from 'vitest';
import old from '../src/data/lexicon/words-300.json';
import draft from '../src/data/lexicon/words-600.json';
import { buildWordIndex, matchWords, validateWords, type WordEntry } from '../src/core/lexicon';

const entries = draft as WordEntry[];
const index = buildWordIndex(entries);

it('Words600의 모든 표기는 한 항목에만 연결되고 뜻 확인이 필요하다', () => {
  expect(entries).toHaveLength(600);
  expect(entries.slice(0, 300).map((e) => e.id)).toEqual(old.map((e) => e.id));
  expect(validateWords(entries)).toEqual([]);
  expect(index.shared).toEqual([]);
  for (const e of entries) {
    expect(e.auto).toBe(false);
    expect(e.skipBeforeParticle).toBeUndefined();
    for (const form of e.forms) {
      expect(matchWords(form, index)).toMatchObject([{ answer: form, lemma: e.lemma, auto: false }]);
    }
  }
});

it.each(['wrapped around', 'slid down', 'glanced around', 'bent over', 'held out', 'tear out', 'pulled away', 'reached up', 'sank back', 'slid off'])(
  '동사를 살리고 뒤 낱말을 따로 전달한다 %s',
  (en) => {
    const [answer, particle] = en.split(' ');
    expect(matchWords(en, index)[0]).toMatchObject({ answer, particle, auto: false, why: 'particle' });
    expect(matchWords(en, index, [{ start: 0, end: en.length }])).toEqual([]);
  },
);

it.each(['held outside', 'held, out', 'held\nout', 'held out-of-date', 'silence around'])('주의 문구가 불필요한 경계 %s', (en) => {
  expect(matchWords(en, index)[0].particle).toBeUndefined();
});

it.each([
  ['a paper twist', 'twist', '종이 봉지'],
  ['Very forgiving.', 'forgiving', '너그러운'],
  ['A promising start.', 'promising', '유망한'],
  ['A demanding task.', 'demanding', '요구가 많은'],
  ['She forgave him.', 'forgive', '용서하다'],
])('문맥 뜻 %s', (en, lemma, ko) => {
  expect(matchWords(en, index).find((m) => m.lemma === lemma)?.ko).toContain(ko);
});
