import { expect, it } from 'vitest';
import checks from '../eval/l3-checks.json';
import raw from '../src/data/lexicon/lexicon-300.json';
import { buildIndex, lintLexicon, matchSentence, validMatch, validateLexicon, type LexEntry } from '../src/core/lexicon';

const entries = raw as LexEntry[];
const index = buildIndex(entries);

it('RP300 형식과 규칙', () => {
  expect(entries).toHaveLength(300);
  expect(validateLexicon(entries)).toEqual([]);
  expect(lintLexicon(entries)).toEqual([]);
});

it.each(checks)('L3 회귀 $en', ({ en, exprId, sense, answer, auto }) => {
  if (exprId === null) {
    expect(matchSentence(en, index)).toEqual([]);
    return;
  }
  expect(matchSentence(en, index).find((m) => m.exprId === exprId)).toMatchObject({ senseId: sense, answer, auto });
});

const cases: [string, string, boolean, string?][] = [
  ['We asked for a second season.', 'for_a_second', false],
  ['Wait for a second.', 'for_a_second', true],
  ['I am in too deep to walk away.', 'walk_away', false],
  ['We walked away from the deal.', 'walk_away', false],
  ['I did not believe for a moment that he knew.', 'for_a_moment', false],
  ['She didn’t hesitate for a moment.', 'for_a_moment', false],
  ['No, for a moment I thought so.', 'for_a_moment', true],
  ['They meet at the same time every week.', 'at_the_same_time', false, 'clock'],
  ['They arrived at the same time.', 'at_the_same_time', true],
  ['Put it on the shelf.', 'put_obj_on', false, 'place'],
  ['We put him on this team.', 'put_obj_on', false, 'assign'],
  ['Put them on properly.', 'put_obj_on', false, 'main'],
  ['Put it on the radio.', 'put_obj_on', false, 'other'],
  ['Stay as long as it takes.', 'as_long_as', false, 'duration'],
  ['It was as long as his arm.', 'as_long_as', false, 'length'],
  ['The breeze has been picking up.', 'pick_up', false, 'strengthen'],
  ['He picked up on the fourth ring.', 'pick_up', false, 'phone'],
  ['A habit I picked up from her.', 'pick_up', false, 'learn'],
  ['She picked up the mug.', 'pick_up', false, 'lift'],
  ['He acted as if he knew.', 'as_if', true],
  ['As if!', 'as_if', false],
  ['She sang as though nobody could hear.', 'as_though', true],
  ['As though…', 'as_though', false],
  ['She waited in front of the gate.', 'in_front_of', true],
  ['In front of…', 'in_front_of', false],
];

it.each(cases)('L4 문맥 %s', (en, id, auto, senseId = 'main') => {
  const matches = matchSentence(en, index).filter((m) => m.exprId === 'en.' + id);
  expect(matches).toHaveLength(1);
  expect(matches[0]).toMatchObject({ auto, senseId });
  expect(validMatch(en, matches[0])).toBe(true);
});
