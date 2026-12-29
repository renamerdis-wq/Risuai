import { expect, it } from 'vitest';
import rp from '../src/data/lexicon/lexicon-300.json';
import words from '../src/data/lexicon/words-1500.json';
import { buildIndex, buildWordIndex, matchSentence, matchWords, type LexEntry, type WordEntry } from '../src/core/lexicon';

const phrases = buildIndex(rp as LexEntry[]);
const vocab = buildWordIndex(words as WordEntry[]);
it.each([
  ['He did not look up at once.', 'look_up_at'],
  ['She looked up at  ONCE.', 'look_up_at'],
  ['I knew by the way each of them moved.', 'by_the_way'],
  ['We stayed in the end house.', 'in_the_end'],
  ['He sat in the end seat.', 'in_the_end'],
])('오인식 제외 %s', (en, id) => {
  expect(matchSentence(en, phrases).some(m => m.exprId === 'en.' + id)).toBe(false);
});
it.each([
  ['She looked up at the stars.', 'look_up_at', true],
  ['By the way, each of us got one.', 'by_the_way', false],
  ['In the end, we stayed.', 'in_the_end', false],
  ['In the end she left.', 'in_the_end', false],
])('일반 용례 유지 %s', (en, id, auto) => {
  expect(matchSentence(en, phrases).find(m => m.exprId === 'en.' + id)?.auto).toBe(auto);
});
it.each(['A hitchhiker she had picked up waved.', 'The passengers that we picked up smiled.', 'The rider whom he had picked up slept.'])('관계절 %s', en => {
  const m = matchSentence(en, phrases).find(m => m.exprId === 'en.pick_up')!;
  expect(m).toMatchObject({ senseId: 'ride', auto: false, answer: 'up' });
  expect(en.slice(m.start,m.end)).toBe('picked up');
});
it('사물을 집을 때는 기존 뜻을 유지한다', () => {
  expect(matchSentence('The pen she had picked up broke.', phrases).find(m => m.exprId === 'en.pick_up')?.senseId).toBe('lift');
});
it.each([['locks','갑문'],['nudged','살짝 찌르거나 밀다']])('낱말 %s', (en, ko) => {
  expect(matchWords(en,vocab)[0]).toMatchObject({auto:false,ko:expect.stringContaining(ko)});
});
