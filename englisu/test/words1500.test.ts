import rp from '../src/data/lexicon/lexicon-300.json';
import { expect, it } from 'vitest';
import old from '../src/data/lexicon/words-1000.json';
import draft from '../src/data/lexicon/words-1500.json';
import { buildIndex, matchSentence, type LexEntry, buildWordIndex, matchWords, validateWords, type WordEntry } from '../src/core/lexicon';

const entries = draft as WordEntry[];
const index = buildWordIndex(entries);

it('Words1500의 모든 표기는 한 항목에만 연결되고 뜻 확인이 필요하다', () => {
  expect(entries).toHaveLength(1500);
  expect(entries.slice(0, 1000).map((e) => e.id)).toEqual(old.map((e) => e.id));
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

it.each(['B2','C1'])('신규 난도 %s', level => {
  expect(entries.slice(1000).filter(e => e.level === level)).toHaveLength(250);
});

it.each([['ease','살며시'],['teased','살살'],['flush','씻어'],['flick','동작'],['splitting','나누다'],['withstood','견디다']])('문맥 보완 %s', (form, meaning) => {
  expect(matchWords(form, index)[0].ko).toContain(meaning);
});

it.each(['that turns out','that echoes down','the turn around','an echo back'])('겸용 낱말 %s', en => {
  const [lead,form,particle] = en.split(' ');
  const hit = matchWords(en,index).find(m => m.answer === form);
  expect(hit).toBeDefined();
  expect(hit?.particle).toBe(lead === 'that' ? particle : undefined);
});

const phrases = buildIndex(rp as LexEntry[]);
it.each([
  ['She catches your eye and nods.', '눈이 마주치다'],
  ['A tractor picks them up.', '태워 주다'],
  ['He waves it off.', '손사래'],
  ['She picks it up.', '집어 들다'],
])('뜻 확인 %s', (en, meaning) => {
  expect(matchSentence(en, phrases)).toContainEqual(expect.objectContaining({auto:false, ko:expect.stringContaining(meaning)}));
});
