import { expect, it } from 'vitest';
import rp from '../src/data/lexicon/lexicon-300.json';
import words from '../src/data/lexicon/words-1500.json';
import { buildIndex, buildWordIndex, matchSentence, matchWords, validateLexicon, type LexEntry, type WordEntry } from '../src/core/lexicon';

const phrases = buildIndex(rp as LexEntry[]);
const vocab = buildWordIndex(words as WordEntry[]);

it.each([
  ['“Fine. As if I would agree!”', 'as_if', '설마'],
  ['"As if we could leave!"', 'as_if', '설마'],
  ["‘No! As if he'd forget.’", 'as_if', '설마'],
  ['The door closed with a sigh.', 'with_a_sigh', '소리'],
  ['The music trailed off.', 'trail_off', '잦아'],
  ['The call trails off.', 'trail_off', '잦아'],
  ['The calling trailed off.', 'trail_off', '잦아'],
  ['She turned the radio down.', 'turn_down', '소리'],
  ['The radio turned down low.', 'turn_down', '소리'],
  ['He turned down the volume.', 'turn_down', '소리'],
  ['The coach pulled away.', 'pull_away', '출발'],
  ['She pulls away from the curb.', 'pull_away', '출발'],
  ['She let out the breath she held.', 'let_out', '내쉬'],
  ['The lamp lit up the hall.', 'light_up', '비추'],
  ['The torch lights up nothing.', 'light_up', '비추'],
  ['Rain ran into the ditch.', 'run_into', '흘러'],
  ['He did come after all.', 'after_all', '결국'],
  ['The flame stood up tall.', 'stand_up', '솟'],
  ['He turned down an offer.', 'turn_down', '거절'],
  ['I ran into my friend.', 'run_into', '우연히'],
  ['She pulled away from me.', 'pull_away', '몸을'],
  ['The switch lit up the screen.', 'light_up', '화면'],
])('뜻 확인 %s', (en, id, meaning) => {
  const hit = matchSentence(en, phrases).find(m => m.exprId === 'en.' + id);
  expect(hit?.auto).toBe(false);
  expect(hit?.ko).toContain(meaning);
});

it.each([
  ['"He looks as if he knows."', 'as_if'],
  ['As if by magic, the rain stopped.', 'as_if'],
  ['"Wait." As if on cue, the bell rang.', 'as_if'],
  ['She sat down with a sigh.', 'with_a_sigh'],
  ['He points at the door.', 'point_at'],
  ['She let out a slow breath.', 'let_out'],
])('자동 유지 %s', (en, id) => {
  expect(matchSentence(en, phrases).find(m => m.exprId === 'en.' + id)?.auto).toBe(true);
});

it('관계절의 point at 제외', () => {
  expect(matchSentence('That was the point at which it broke.', phrases).some(m => m.exprId === 'en.point_at')).toBe(false);
});

it('인용문 뜻 ID도 검증', () => {
  const entry = structuredClone(rp.find(e => e.id === 'en.as_if')) as LexEntry;
  entry.patterns[0].quotedStartSense = 'bad';
  expect(validateLexicon([entry])).not.toEqual([]);
});

it.each([['smoothed', '펴다'], ['smooth', '매끄러운'], ['guard', '방어'], ['plunging', '담그'], ['seizing up', '굳어'], ['brood', '유충'], ['snap it out', '홱 움직이다']])('낱말 %s', (en, meaning) => {
  const m = matchWords(en, vocab)[0];
  // (L31) 표현에 딸린 뜻(seize up 등)은 품사별 풀이에서 빠져 참고 설명으로 옮겨졌다.
  expect(m.ko + ' ' + (m.note || '')).toContain(meaning);
  expect(m.auto).toBe(false);
});
