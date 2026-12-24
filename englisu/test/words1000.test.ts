import rp from '../src/data/lexicon/lexicon-300.json';
import { expect, it } from 'vitest';
import old from '../src/data/lexicon/words-600.json';
import draft from '../src/data/lexicon/words-1000.json';
import { buildIndex, matchSentence, type LexEntry, buildWordIndex, matchWords, validateWords, type WordEntry } from '../src/core/lexicon';

const entries = draft as WordEntry[];
const index = buildWordIndex(entries);

it('Words1000의 모든 표기는 한 항목에만 연결되고 뜻 확인이 필요하다', () => {
  expect(entries).toHaveLength(1000);
  expect(entries.slice(0, 600).map((e) => e.id)).toEqual(old.map((e) => e.id));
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

it('쉬운 B1 17개를 A2로 옮기고 C1 후보를 추가한다', () => {
  expect(entries.filter((e, i) => old[i]?.level === 'B1' && e.level === 'A2')).toHaveLength(17);
  expect(entries.filter(e => e.level === 'C1')).toHaveLength(287);
});

it('panic의 동사 뜻과 pull up의 추가 뜻을 확인할 수 있다', () => {
  for (const form of ['panic', 'panicked', 'panicking']) {
    expect(matchWords(form, index)[0].ko).toContain('당황하다');
  }
  expect(matchWords('pull up outside', index)[0].particle).toBe('up');
  expect(entries.find(e => e.lemma === 'pull')?.senses.some(s => s.ko.includes('차를 세우다'))).toBe(true);
});

const phrases = buildIndex(rp as LexEntry[]);
it.each([
  ['Their voices trailed off.', 'dwindle'],
  ['I will put you down for Friday.', 'register'],
  ['The tram was lit up.', 'glow'],
])('새 표현은 뜻 확인으로 보낸다 %s', (en, senseId) => {
  expect(matchSentence(en, phrases)).toContainEqual(expect.objectContaining({ senseId, auto: false }));
});

it.each([
  ['Then I’ll stop holding my breath.', 'expect'],
  ['They pick up our bad habits.', 'acquire'],
  ['The rain picks up.', 'strengthen'],
  ['They pick up sounds.', 'detect'],
  ['The microphones won’t pick it up.', 'it_unsure'],
  ['Breaking down the tent poles.', 'dismantle'],
  ['It won’t stand up on its own.', 'support'],
])('문맥별 뜻 확인 %s', (en, senseId) => {
  expect(matchSentence(en, phrases)).toContainEqual(expect.objectContaining({ senseId, auto: false }));
});

it.each(["Don't hold your breath.", 'Don’t hold your breath.', 'Do not hold your breath.'])('기대하지 말라는 표현 %s', en => {
  expect(matchSentence(en, phrases)[0]).toMatchObject({ exprId: 'en.hold_one_breath', auto: false });
});

it('실제로 숨을 참을 때는 자동을 유지한다', () => {
  expect(matchSentence('She held her breath.', phrases)[0]).toMatchObject({ auto: true, ko: '숨을 참다' });
});

it.each([['hum','윙윙거리는 소리'],['crouch','자세'],['pass','패스'],['trail','끌리다'],['stone','씨'],['stern','선미'],['shrugs','뿌리치다']])('빠진 뜻 %s', (form, ko) => {
  expect(matchWords(form, index)[0].ko).toContain(ko);
});

it.each(['turned the place over', 'snatches the sound away', 'his step back', 'a glance down', 'the drops around'])('명사 후보를 유지한다 %s', en => {
  const noun = en.split(' ').slice(-2)[0];
  const hit = matchWords(en, index).find(m => m.answer === noun);
  expect(hit).toBeDefined();
  expect(hit?.particle).toBeUndefined();
});

it.each(['move out', 'hold up', 'pull away', 'turn around', 'she placed down', 'they sound out'])('동사와 겸용 형태의 안내 %s', en => {
  const [form, particle] = en.split(' ').slice(-2);
  const hit = matchWords(en, index).find(m => m.answer === form);
  expect(hit?.particle).toBe(particle);
});
