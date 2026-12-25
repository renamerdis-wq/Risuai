import { expect, it } from 'vitest';
import checks from '../eval/l3-checks.json';
import raw from '../src/data/lexicon/lexicon-300.json';
import { buildIndex, lintLexicon, matchSentence, validMatch, validateLexicon, type LexEntry } from '../src/core/lexicon';

const entries = raw as LexEntry[];
const index = buildIndex(entries);

it('RP300 형식과 규칙', () => {
  // RP300 + L10 시험판에서 검수를 통과한 표현 6개(at last, neither of them, for a long time, by the time, put the kettle on, up and down)
  expect(entries).toHaveLength(306);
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

const round2: [string, string, string, boolean][] = [
  ['He went back for a second slice of cake.', 'for_a_second', 'second', false],
  ['We asked for a second rehearsal.', 'for_a_second', 'second', false],
  ['For a second I forgot.', 'for_a_second', 'second', false],
  ['Wait for a second, please.', 'for_a_second', 'second', true],
  ['She had not, for a moment, looked away from the door.', 'for_a_moment', 'moment', false],
  ["I don't think anyone in that room believed it for a moment.", 'for_a_moment', 'moment', false],
  ['I didn’t think anyone in that room believed it for a moment.', 'for_a_moment', 'moment', false],
  ['She never left. He waited for a moment.', 'for_a_moment', 'moment', true],
  ['He did not speak for a moment.', 'for_a_moment', 'moment', false],
  ['She stood in the middle of the bridge.', 'in_the_middle_of', 'middle', true],
  ['In the middle of…', 'in_the_middle_of', 'middle', false],
  ['He sat across from me.', 'across_from', 'across', true],
  ['Across from?', 'across_from', 'Across', false],
  ['He pointed at the red gate.', 'point_at', 'pointed', false],
  ['She points at a train.', 'point_at', 'points', true],
  ['Please point at the red gate.', 'point_at', 'point', false],
  ['There are two points at stake.', 'point_at', 'points', false],
  ['It costs next to nothing.', 'next_to', 'next', false],
  ['They set down the rules.', 'set_down', 'down', false],
  ['Can we turn around the business?', 'turn_around', 'turn', false],
  ['A change of course was needed.', 'of_course', 'course', false],
  ['Reach for the stars.', 'reach_for', 'Reach', false],
];

it.each(round2)('RP300 2차 %s', (en, id, answer, auto) => {
  const matches = matchSentence(en, index).filter((m) => m.exprId === 'en.' + id);
  expect(matches).toHaveLength(1);
  expect(matches[0]).toMatchObject({ answer, auto });
  expect(validMatch(en, matches[0])).toBe(true);
});

it.each([
  ['The torch pointed at the floor.', 'point_at', false, '향해'],
  ['Mina is pointing at the door.', 'point_at', true, '가리키다'],
  ['One clock had fallen silent.', 'fall_silent', true, '조용해지다'],
  ['The children fell silent.', 'fall_silent', true, '말을 멈추다'],
  ['It shut with a sigh of magnets.', 'with_a_sigh', false, '한숨'],
  ['With a sigh, he stood up.', 'with_a_sigh', true, '한숨'],
] as const)('5차 문맥 %s', (en, id, auto, meaning) => {
  const m = matchSentence(en, index).find((x) => x.exprId === 'en.' + id);
  expect(m?.auto).toBe(auto);
  expect(m?.ko).toContain(meaning);
});
