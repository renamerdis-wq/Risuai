import rp from '../src/data/lexicon/lexicon-300.json';
import { expect, it } from 'vitest';
import old from '../src/data/lexicon/words-1000.json';
import draft from '../src/data/lexicon/words-1500.json';
import { buildIndex, matchSentence, type LexEntry, buildWordIndex, matchWords, validateWords, type WordEntry } from '../src/core/lexicon';

const entries = draft as WordEntry[];
const index = buildWordIndex(entries);

it('Words1500의 모든 표기는 한 항목에만 연결되고 뜻 확인이 필요하다', () => {
  // Words1500 + L10 시험판에서 12·13차에서 확인한 낱말 16개
  // (L34) 1,516개 + 동사 wind(감다) 1개 + (사전 3차) 17개
  expect(entries).toHaveLength(1539);
  expect(entries.slice(0, 1000).map((e) => e.id)).toEqual(old.map((e) => e.id));
  expect(validateWords(entries)).toEqual([]);
  // (L33) strained 만 두 낱말(형용사 strained · 동사 strain)에 함께 속한다: 뜻 고르기에서 양쪽 풀이를 모아 보인다
  // (L34) wound 도 두 낱말(명사 wound · 동사 wind)에 함께 속한다
  // (사전 3차) 동형어: left · rose · saw · found · lay · fell · bore · bound 등도 두 낱말에 함께 속한다
  // 이 시험은 words-1500 만 본다: saw · found · hearing 은 초급 낱말(see · find · hear)과 합쳤을 때 겹친다
  expect(index.shared.sort()).toEqual(['bore', 'bored', 'bound', 'fell', 'ground', 'lay', 'left', 'rose', 'strained', 'wound']);
  for (const e of entries) {
    expect(e.auto).toBe(false);
    expect(e.skipBeforeParticle).toBeUndefined();
    for (const form of e.forms) {
      // 함께 속한 형태(strained)는 먼저 등록된 낱말의 이름으로 잡히고, 다른 쪽 풀이는 그 안에 모인다
      const [m] = matchWords(form, index);
      expect(matchWords(form, index).length).toBe(1);
      expect(m).toMatchObject({ answer: form, auto: false });
      // (1.90.1) 함께 속한 형태는 그 낱말들 가운데 하나가 대표가 된다(사전에 적힌 순서와 무관)
      expect(index.byForm.get(form)!.map((x) => x.lemma)).toContain(m.lemma);
      if (!index.shared.includes(form)) expect(m.lemma).toBe(e.lemma);
    }
  }
});

it.each([['B1',15],['B2',246],['C1',239]] as const)('신규 난도 %s', (level, count) => {
  // Words1500에서 새로 넣은 500개의 난도(뒤에 붙인 L10 낱말 16개는 따로 센다)
  expect(entries.slice(1000, 1500).filter(e => e.level === level)).toHaveLength(count);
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

it.each([
  ['wound', '감다'], ['wounds', '상처'], ['charge', '맡은'], ['record', '음반'],
  ['proposed', '청혼'], ['drained', '다 마시다'], ['swing', '변동 폭'],
  ['space', '동안'], ['grief', '세상에'],
])('9차 낱말 뜻 확인 %s', (form, ko) => {
  const [hit] = matchWords(form, index);
  expect(hit.auto).toBe(false);
  // (L31) 형태 · 표현에 딸린 설명(wound = wind 의 과거형, in charge of, for the space of, Good grief!)은 참고 설명으로 옮겨졌다.
  expect(hit.ko + ' ' + (hit.note || '')).toContain(ko);
});

it.each([
  ['A cardigan pulled over the top.', 'en.pull_over'],
  ['His rucksack pulled over his legs.', 'en.pull_over'],
  ['TUCKING in the end with a thumb.', 'en.in_the_end'],
  ['Tie in the end of the rope.', 'en.in_the_end'],
  ['Tying\tin the end.', 'en.in_the_end'],
])('문맥상 다른 뜻인 후보 제외 %s', (en, id) => {
  expect(matchSentence(en, phrases).some(m => m.exprId === id)).toBe(false);
});

it.each([
  ['Pull over!', 'en.pull_over'], ['We pulled over near the bridge.', 'en.pull_over'],
  ['Pull over, the engine is smoking.', 'en.pull_over'],
  ['In the end, it worked.', 'en.in_the_end'], ['They tied, in the end.', 'en.in_the_end'],
  ['They tied. In the end we lost.', 'en.in_the_end'],
])('정상 뜻 확인 유지 %s', (en, exprId) => {
  expect(matchSentence(en, phrases)).toContainEqual(expect.objectContaining({ exprId, auto: false }));
});

it('L10 시험판에서 넣은 낱말 9개: B2 여섯, C1 둘, C2 하나. 모두 뜻 확인 전용', () => {
  const added = entries.slice(1500, 1509);
  expect(added.map(e => e.lemma + ':' + e.level).sort()).toEqual(['allotment:C2', 'crackle:C1', 'crumpled:B2', 'scribble:B2', 'stiffly:B2', 'thump:B2', 'upturned:B2', 'wedge:C1', 'wobble:B2']);
});


it('13차 선별 7개와 기존 4개는 뜻 확인 전용이며 명사 뜻도 보인다', () => {
  expect(entries.slice(1509, 1516).map(e => e.lemma).sort()).toEqual(['compartment','dent','gruffly','grumble','haul','hunched','unhurried']);
  for (const [form, level, gloss] of [
    ['hauled','C1','끌다'], ['grumbled','B2','우르릉'], ['unhurried','C1','느긋'],
    ['dents','C1','자국'], ['compartments','B2','칸막이 객실'], ['gruffly','C1','퉁명'],
    ['hunched','C1','웅크린'], ['counter','B1','조리대'], ['place','B1','가게'],
    ['inched','B2','조금씩'], ['properly','B1','충분히'],
  ]) {
    const [m] = matchWords(form, index);
    expect(m, form).toMatchObject({ level, auto: false });
    expect(m.ko).toContain(gloss);
  }
});
