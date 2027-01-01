import { describe, expect, it } from 'vitest';
import raw from '../src/data/lexicon/lexicon-30.json';
import rawL2 from '../src/data/lexicon/lexicon-30-l2.json';
import { blankLevels, currentBlank } from '../src/core/blank';
import { buildQuestion } from '../src/core/cards';
import { rpIndex } from '../src/core/lexiconData';
import { extractAnswer } from '../src/core/extract';
import { grade } from '../src/core/grade';
import { validateWords, buildWordIndex, cardFromWord, chooseWords, knownWordIds, matchWords, wordAsMatch, type WordEntry, lintLexicon, buildIndex, cardFromMatch, knownKeys, matchSentence, scanAll, scanPicked, validMatch, validateLexicon, type LexEntry, type LexMatch , paraMap, PARA_MAX } from '../src/core/lexicon';
import { pickCandidates } from '../src/core/extract';
import type { Sentence } from '../src/core/types';

const lexicon = raw as LexEntry[];
const index = buildIndex(lexicon);
const find = (en: string) => matchSentence(en, index);
const show = (en: string) => find(en).map((m) => `${m.exprId}|${en.slice(m.start, m.end)}|${m.answer}|${m.auto ? 'auto' : 'confirm'}`);
const sentence = (en: string): Sentence => ({ id: 's1', en, link: 'none', work: '', savedAt: '2026-01-01T00:00:00.000Z' });

describe('사전 자료', () => {
  it('시험용 사전 30개가 계약에 맞는다', () => {
    expect(validateLexicon(lexicon)).toEqual([]);
    expect(lexicon).toHaveLength(30);
    expect(index.entries).toBe(30);
    expect(new Set(lexicon.map((e) => e.id)).size).toBe(30);
  });
  it('형식이 틀린 항목은 알려 주고 색인에 넣지 않는다', () => {
    const bad = [
      { id: 'x.a', revision: 1, display: 'a b', senses: [{ id: 's', ko: '뜻' }], patterns: [{ t: ['a', 'b', 'c'], mask: [0, 2], sense: 's' }] },
      { id: 'x.b', revision: 1, display: 'a b', senses: [{ id: 's', ko: '뜻' }], patterns: [{ t: ['a', 'b'], mask: [1], sense: 'none' }] },
      { id: 'x.c', revision: 1, display: 'a b', senses: [{ id: 's', ko: '뜻' }], patterns: [{ t: ['a', 'b', 'c'], mask: [0], sense: 's', span: [1, 2] }] },
      { id: 'x.d', revision: 1, display: 'a b', senses: [{ id: 's', ko: '뜻' }], patterns: [{ t: ['a', 'b'], mask: [1], sense: 's' }] },
    ] as LexEntry[];
    const errors = validateLexicon(bad);
    expect(errors.map((e) => e.split(':')[0])).toEqual(['x.a', 'x.b', 'x.c']);
    expect(buildIndex(bad).entries).toBe(1);
  });
});

describe('매칭 계약 점검표(v0.7.1)', () => {
  it.each([
    ['We ran out of time.', ['en.run_out_of|ran out of|ran|auto']],
    ['She ran out of the room.', ['en.run_out_of|ran out of|ran|confirm']],
    ['Then it hit her that he was gone.', ['en.it_hit_sb_that|it hit her|hit|auto']],
    ['The ball hit her.', []],
    ['Her eyes lit up.', ['en.light_up|lit up|up|auto']],
    ["Don't put it off.", ['en.put_off|put it off|off|confirm']],
    ['He let out a sigh.', ['en.let_out_sigh|let out a sigh|let|auto']],
    ['She finished the puzzle in one go.', ['en.in_one_go|in one go|go|auto']],
  ])('%s', (en, want) => {
    expect(show(en)).toEqual(want);
    for (const m of find(en)) expect(validMatch(en, m)).toBe(true);
  });
});

describe('매칭 규칙', () => {
  it('대소문자와 곡선 따옴표는 비교할 때만 맞추고 원문 위치는 그대로다', () => {
    const en = '\u201CAll of a sudden, she Looked Away.\u201D';
    const got = find(en);
    expect(got.map((m) => en.slice(m.start, m.end))).toEqual(['All of a sudden', 'Looked Away']);
    expect(got.map((m) => m.answer)).toEqual(['sudden', 'Away']);
  });
  it('문장부호·따옴표·줄바꿈·이모지를 넘어 이어 붙이지 않는다', () => {
    expect(show('It hit her. That was all.')).toEqual([]);
    expect(show('He looked, away from the crowd.')).toEqual([]);
    expect(show('"Look," away she went.')).toEqual([]);
    expect(show('She ran out\nof time.')).toEqual([]);
    expect(show('They looked 😊 away.')).toEqual([]);
    expect(show('He folded *her* arms.')).toEqual([]);
  });
  it('이모지 앞뒤에서도 위치가 어긋나지 않는다(UTF-16)', () => {
    const en = '😊😊 She looked away 😊 and all of a sudden 😊 laughed.';
    const got = find(en);
    expect(got.map((m) => m.answer)).toEqual(['away', 'sudden']);
    for (const m of got) expect(en.slice(m.mask.start, m.mask.end)).toBe(m.answer);
  });
  it('낱말의 일부나 하이픈으로 이어진 낱말에는 맞추지 않는다', () => {
    expect(show('He won the race in one go-kart.')).toEqual([]);
    expect(show('The sunlit upland was quiet.')).toEqual([]);
    expect(show('A look-away pass fooled them.')).toEqual([]);
    expect(show('She refolded her arms.')).toEqual([]);
    expect(show("He cleared her throat's ache.")).toEqual([]);
  });
  it('등록된 활용형·소유격·대명사만 받는다', () => {
    expect(show('She averted her gaze.')).toEqual(['en.avert_gaze|averted her gaze|averted|auto']);
    expect(show("She averted Tom's gaze.")).toEqual([]);
    expect(show('She averted the gaze.')).toEqual([]);
    expect(show('Calm him down first.')).toEqual(['en.calm_down|Calm him down|down|auto']);
    expect(show('Calm the dog down first.')).toEqual([]);
  });
  it('겹치면 긴 패턴 하나만 남기고, 수동 패턴이 이기면 짧은 자동 패턴으로 돌아가지 않는다', () => {
    expect(show('She held back her tears.')).toEqual(['en.hold_back_tears|held back her tears|held|auto']);
    expect(show('She held back.')).toEqual(['en.hold_back|held back|back|confirm']);
    expect(show('He let out a sigh and let out a laugh.')).toEqual(['en.let_out_sigh|let out a sigh|let|auto', 'en.let_out|let out|out|confirm']);
    expect(show('The car broke down.')).toEqual(['en.break_down|broke down|down|auto']);
    expect(show('She broke down in tears.')).toEqual(['en.break_down|broke down|down|confirm']);
  });
  it('같은 세기의 서로 다른 뜻은 뜻 확인으로 보낸다', () => {
    const two = buildIndex([
      { id: 't.a', revision: 1, display: 'pass out', senses: [{ id: 'faint', ko: '기절하다' }], patterns: [{ t: ['passed', 'out'], mask: [1], sense: 'faint' }] },
      { id: 't.b', revision: 1, display: 'pass out', senses: [{ id: 'hand', ko: '나눠 주다' }], patterns: [{ t: ['passed', 'out'], mask: [1], sense: 'hand' }] },
    ]);
    const got = matchSentence('He passed out.', two);
    expect(got).toHaveLength(1);
    expect([got[0].auto, got[0].why]).toEqual([false, 'tie']);
  });
  it('같은 표현이 되풀이돼도 각각 제 위치를 가리킨다', () => {
    const en = 'She looked away, then looked away again.';
    const got = find(en);
    expect(got.map((m) => m.start)).toEqual([4, 22]);
    for (const m of got) expect(validMatch(en, m)).toBe(true);
  });
});

describe('기존 카드로 바꾸기', () => {
  const make = (en: string, m: LexMatch) => cardFromMatch(sentence(en), m, { id: 'c1', at: '2026-01-01T00:00:00.000Z' })!;
  it('표현 전체가 정답 범위, 첫 빈칸이 mask 이고 기존 빈칸 단계·채점을 그대로 쓴다', () => {
    const en = 'We ran out of time.';
    const s = sentence(en);
    const card = make(en, find(en)[0]);
    expect(card).toMatchObject({ answer: 'ran out of', meaningKo: '~이 다 떨어지다', source: 'dict', exprId: 'en.run_out_of', senseId: 'deplete', dictRev: 1, estLevel: 'B1' });
    const levels = blankLevels(card, s);
    expect(en.slice(levels[0].start, levels[0].end)).toBe('ran');
    expect(en.slice(levels[levels.length - 1].start, levels[levels.length - 1].end)).toBe('ran out of');
    const cur = currentBlank(card, s);
    const target = en.slice(cur.range.start, cur.range.end);
    expect(grade('ran', target).kind).toBe('correct');
    expect(grade('run', target).kind).not.toBe('correct');
    expect(buildQuestion(card, s)).toBeTruthy();
  });
  it('put it off: 첫 빈칸은 off 이고 it 만 가리지 않는다', () => {
    const en = "Don't put it off.";
    const s = sentence(en);
    const card = make(en, find(en)[0]);
    const levels = blankLevels(card, s).map((r) => en.slice(r.start, r.end));
    expect(levels[0]).toBe('off');
    expect(levels).not.toContain('it');
    expect(levels[levels.length - 1]).toBe('put it off');
  });
  it('뜻을 고쳐 담으면 그 뜻이 카드에 남고, 위치가 어긋난 일치는 카드로 만들지 않는다', () => {
    const en = 'She looked away.';
    const m = find(en)[0];
    expect(cardFromMatch(sentence(en), m, { id: 'c', at: 'x', meaningKo: ' 눈길을 피하다 ' })!.meaningKo).toBe('눈길을 피하다');
    expect(cardFromMatch(sentence('She looked far away.'), m, { id: 'c', at: 'x' })).toBeNull();
  });
  it('저장 형식으로 오갔다 와도 표현 ID가 남는다', () => {
    const en = 'She looked away.';
    const card = make(en, find(en)[0]);
    expect(JSON.parse(JSON.stringify({ cards: [card] })).cards[0]).toEqual(JSON.parse(JSON.stringify(card)));
  });
});

describe('탐색과 선별', () => {
  const answer = (text: string, i: number) => ({ ...extractAnswer(text), recency: i, msgId: 'm' + i });
  const filler = Array.from({ length: 9 }, (_, i) => `Mara walked slowly along street number ${'one two three four five six seven eight nine'.split(' ')[i]} today.`).join(' ');
  it('전체 탐색은 표현이 있는 문장을 놓치지 않고, 문장당 한 장·같은 표현 한 번·최대 다섯 장만 추천한다(L44. 이 자료에는 넷이 있다)', () => {
    const a = answer(`${filler} She looked away and all of a sudden let out a sigh. He looked away too. In the meantime, the noise died down. At first glance it seemed fine.`, 0);
    const all = scanAll([a], index, { level: 'B1' });
    expect(all.scanned).toBe(13);
    expect(all.candidates.length).toBeLessThanOrEqual(10);
    expect(all.picks).toHaveLength(4);
    expect(new Set(all.picks.map((p) => p.en)).size).toBe(4);
    expect(new Set(all.picks.map((p) => p.match.exprId)).size).toBe(4);
    // 상한을 셋으로 주면 예전처럼 셋이다
    expect(scanAll([a], index, { level: 'B1', maxPicks: 3 }).picks).toHaveLength(3);
    // 기존 방식은 답변당 두 문장만 보므로 같은 자료에서 덜 찾는다
    const old = scanPicked(pickCandidates([a], 'B1'), index, { level: 'B1' });
    expect(old.scanned).toBe(2);
    expect(old.picks.length).toBeLessThan(3);
  });
  it('이미 카드가 있는 표현은 새 추천에서 빼고 다시 만난 표현으로 알린다. 다른 방의 원문은 쓰지 않는다', () => {
    const other = 'Secret line from another room: she looked away.';
    const card = cardFromMatch(sentence(other), find(other)[0], { id: 'c9', at: 'x' })!;
    const known = knownKeys([card]);
    expect([...known]).toEqual(['en.look_away#avert']);
    const r = scanAll([answer('He looked away from the window. The wind died down.', 0)], index, { level: 'B1', known });
    expect(r.picks.map((p) => p.match.exprId)).toEqual(['en.die_down']);
    expect(r.again.map((p) => p.match.exprId)).toEqual(['en.look_away']);
    expect(JSON.stringify(r)).not.toContain('Secret');
  });
  it('이미 담은 문장과 경계가 모호한 답변은 탐색하지 않는다', () => {
    const a = answer('She looked away from him.', 0);
    expect(scanAll([a], index, { level: 'B1', saved: ['She looked away from him.'] }).scanned).toBe(0);
    expect(scanAll([{ ...a, ambiguous: true }], index, { level: 'B1' }).scanned).toBe(0);
  });
});

describe('뒤따르는 낱말 조건(notNext · confirmIfNext)', () => {
  const lex: LexEntry[] = [
    {
      id: 't.break', revision: 1, display: 'break down', senses: [{ id: 'fail', ko: '고장 나다' }],
      patterns: [
        { t: ['car', 'broke', 'down'], span: [1, 2], mask: [2], sense: 'fail', notNext: ['@det', 'fuel'] },
        { t: ['broke', 'down'], mask: [1], sense: 'fail', auto: false },
      ],
    },
    { id: 't.die', revision: 1, display: 'die down', senses: [{ id: 's', ko: '잦아들다' }], patterns: [{ t: ['died', 'down'], mask: [1], sense: 's', confirmIfNext: ['there'] }] },
  ];
  const ix = buildIndex(lex);
  const kind = (en: string) => matchSentence(en, ix).map((m) => `${m.exprId}:${m.pattern}:${m.auto ? 'auto' : m.why}`);
  it('notNext: 걸리면 그 패턴은 버리고, 같은 표현의 일반 패턴이 뜻 확인으로 대신 잡힌다', () => {
    expect(kind('The car broke down.')).toEqual(['t.break:0:auto']);
    expect(kind('The car broke down again.')).toEqual(['t.break:0:auto']);
    expect(kind('The car broke down the gate.')).toEqual(['t.break:1:pattern']);
    expect(kind('The car broke down fuel.')).toEqual(['t.break:1:pattern']);
  });
  it('confirmIfNext: 일치는 하되 뜻 확인으로 보낸다', () => {
    expect(kind('The noise died down.')).toEqual(['t.die:0:auto']);
    expect(kind('Nobody died down there.')).toEqual(['t.die:0:context']);
  });
  it('바로 뒤의 낱말만 본다: 쉼표·문장 끝·줄바꿈 너머는 보지 않는다', () => {
    expect(kind('The car broke down, the gate still shut.')).toEqual(['t.break:0:auto']);
    expect(kind('The noise died down. There was silence.')).toEqual(['t.die:0:auto']);
    expect(kind('The noise died down\nthere.')).toEqual(['t.die:0:auto']);
  });
  it('형식이 틀린 조건은 알려 준다', () => {
    const bad = JSON.parse(JSON.stringify(lex)) as LexEntry[];
    bad[1].patterns[0].confirmIfNext = ['@nope'];
    expect(validateLexicon(bad)).toEqual(['t.die: 패턴 0: confirmIfNext']);
    expect(validateLexicon(lex)).toEqual([]);
  });
});

describe('L2 수정 후보(시험용)', () => {
  const l2 = rawL2 as LexEntry[];
  const ix = buildIndex(l2);
  const got = (en: string) => matchSentence(en, ix).map((m) => `${m.senseId}|${en.slice(m.start, m.end)}|${m.answer}|${m.auto ? 'auto' : 'confirm'}`);
  it('형식 오류가 없고, 기존 30개의 ID를 그대로 쓰며, notNext 는 대체 패턴이 있는 표현에만 쓴다', () => {
    expect(validateLexicon(l2)).toEqual([]);
    expect(l2.map((e) => e.id)).toEqual(lexicon.map((e) => e.id));
    expect(lintLexicon(l2)).toEqual([]);
  });
  it('notNext 만 있고 대체 패턴이 없으면 알려 준다', () => {
    const lone: LexEntry[] = [{ id: 'x.a', revision: 1, display: 'a b', senses: [{ id: 's', ko: '뜻' }], patterns: [{ t: ['a', 'b'], mask: [1], sense: 's', notNext: ['c'] }] }];
    expect(lintLexicon(lone)).toHaveLength(1);
    lone[0].patterns.push({ t: ['a', 'b'], mask: [1], sense: 's', auto: false });
    expect(lintLexicon(lone)).toHaveLength(1); // 길이가 같은 패턴은 대체가 아니다
  });
  it.each([
    ['He let out a breath.', ['exhale|let out a breath|out|auto']],
    ['She let out her breath slowly.', ['exhale|let out her breath|out|auto']],
    ['He let out a shaky breath.', ['exhale|let out a shaky breath|out|auto']],
    ['He let out a laugh.', ['emit|let out|out|confirm']],
    ['His laughter trailed off.', ['dwindle|trailed off|off|auto']],
    ['Her voice trailed off.', ['fade|trailed off|off|confirm']],
    ['Nobody would speak up for her.', ['defend|speak up for|up|confirm']],
    ['She was put off by his tone.', ['deter|put off by|off|confirm']],
    ['The wind picked up.', ['strengthen|picked up|up|confirm']],
    ['The noise died down.', ['subside|died down|down|auto']],
    ['The argument died down.', ['subside|died down|down|confirm']],
    ['Did it hit him that hard?', ['realize|it hit him|hit|confirm']],
  ])('%s', (en, want) => {
    expect(got(en)).toEqual(want);
    for (const m of matchSentence(en, ix)) expect(validMatch(en, m)).toBe(true);
  });
});

describe('명사 목적어가 낀 분리 구동사(np · 뜻 확인 전용)', () => {
  const verb = { oneOf: ['set', 'sets', 'setting'] };
  const lex: LexEntry[] = [
    {
      id: 't.set_down', revision: 1, display: 'set down', senses: [{ id: 'place', ko: '~을 내려놓다' }],
      patterns: [
        { t: [verb, { slot: 'obj' }, 'down'], mask: [2], sense: 'place', auto: false },
        { t: [verb, 'down'], mask: [1], sense: 'place', auto: false },
        { t: [verb, { slot: 'np' }, 'down'], mask: [2], sense: 'place', auto: false },
      ],
    },
    { id: 't.pick_up', revision: 1, display: 'pick up', senses: [{ id: 'lift', ko: '~을 집어 들다' }], patterns: [{ t: [{ oneOf: ['pick', 'picking', 'picked'] }, { slot: 'np' }, 'up'], mask: [2], sense: 'lift', auto: false }] },
  ];
  const ix = buildIndex(lex);
  const got = (en: string) => matchSentence(en, ix).map((m) => `${en.slice(m.start, m.end)}|${m.answer}|${m.auto ? 'auto' : 'confirm'}`);
  it.each([
    ['Dana set the folder down on the table.', ['set the folder down|down|confirm']],
    ['Daniel set the grocery bags down.', ['set the grocery bags down|down|confirm']],
    ['He hears you set your umbrella down by the door.', ['set your umbrella down|down|confirm']],
    ['"You\'re picking those up," she said.', ['picking those up|up|confirm']],
    ['She set Tom down gently.', ['set Tom down|down|confirm']],
    ['He set it down.', ['set it down|down|confirm']],
    ['He set down the trowel.', ['set down|down|confirm']],
  ])('%s', (en, want) => {
    expect(got(en)).toEqual(want);
    for (const m of matchSentence(en, ix)) expect(validMatch(en, m)).toBe(true);
  });
  it('목적어로 볼 수 없는 것은 잇지 않는다', () => {
    expect(got('They set off down the road.')).toEqual([]); // 관사 없는 낱말 하나
    expect(got('She set the very old heavy box down.')).toEqual([]); // 낱말 4개
    expect(got('He set the cup, down by the sink.')).toEqual([]); // 쉼표
    expect(got('She set the down pillow aside.')).toEqual([]); // 목적어 안에 down
    expect(got('He set the cup of tea down.')).toEqual([]); // 전치사구가 낀 긴 목적어(설계상 놓침)
  });
  it('카드: 강조는 목적어까지, 첫 빈칸은 뒤의 낱말', () => {
    const en = 'Dana set the folder down.';
    const s: Sentence = { id: 's', en, link: 'none', work: '', savedAt: 'x' };
    const card = cardFromMatch(s, matchSentence(en, ix)[0], { id: 'c', at: 'x' })!;
    const levels = blankLevels(card, s).map((r) => en.slice(r.start, r.end));
    expect(card.answer).toBe('set the folder down');
    expect(levels[0]).toBe('down');
  });
  it('np 패턴은 자동 후보가 될 수 없고, 처음·끝·빈칸 자리에 둘 수 없다', () => {
    const bad = (p: object) => validateLexicon([{ id: 'x', revision: 1, display: 'a', senses: [{ id: 's', ko: '뜻' }], patterns: [p as never] }]).length;
    expect(bad({ t: ['set', { slot: 'np' }, 'down'], mask: [2], sense: 's' })).toBe(1);
    expect(bad({ t: [{ slot: 'np' }, 'set', 'down'], mask: [2], sense: 's', auto: false })).toBe(1);
    expect(bad({ t: ['set', { slot: 'np' }, 'down'], mask: [1], sense: 's', auto: false })).toBeGreaterThanOrEqual(1);
    expect(bad({ t: ['set', { slot: 'np' }, 'down'], mask: [2], sense: 's', auto: false })).toBe(0);
  });
});

describe('낱말 추천(앱 연결)', () => {
  const W: WordEntry[] = [
    { id: 'w.hesitate', revision: 1, lemma: 'hesitate', pos: 'verb', level: 'B2', forms: ['hesitate', 'hesitated'], senses: [{ id: 'main', ko: '망설이다' }], auto: false },
    { id: 'w.quiet', revision: 1, lemma: 'quiet', pos: 'adj', level: 'B1', forms: ['quiet'], senses: [{ id: 'main', ko: '조용한' }], auto: false },
    { id: 'w.door', revision: 1, lemma: 'door', pos: 'noun', level: 'A2', forms: ['door'], senses: [{ id: 'main', ko: '문' }], auto: false },
    { id: 'w.pull', revision: 1, lemma: 'pull', pos: 'verb', level: 'B1', forms: ['pull', 'pulled'], senses: [{ id: 'main', ko: '당기다' }], auto: false },
    { id: 'w.subtle', revision: 1, lemma: 'subtle', pos: 'adj', level: 'C1', forms: ['subtle'], senses: [{ id: 'main', ko: '미묘한' }], auto: false },
  ];
  const wx = buildWordIndex(W);
  const ans = (text: string) => [{ ...extractAnswer(text), recency: 0, msgId: 'm0' }];
  const text = 'She hesitated by the old door. The street was quiet that night. He looked away from the door. A subtle smell of rain hung there. He pulled up outside the quiet house. They hesitated again near it.';
  it('수준이 같거나 한 단계 위인 낱말만, 한 단계 위를 먼저, 문장당 하나·낱말당 한 번·최대 세 개', () => {
    const picks = chooseWords(ans(text), index, wx, { level: 'B1' });
    expect(picks.map((p) => p.match.lemma)).toEqual(['hesitate', 'quiet', 'pull']);
    expect(picks.every((p) => !p.match.auto)).toBe(true);
    // A2 학습자에게는 A2·B1 만
    expect(chooseWords(ans(text), index, wx, { level: 'A2' }).map((p) => p.match.level).every((l) => l === 'A2' || l === 'B1')).toBe(true);
    // B2 학습자에게는 B2·C1 만(B1 은 너무 쉽다)
    expect(chooseWords(ans(text), index, wx, { level: 'B2' }).map((p) => p.match.lemma)).toEqual(['subtle', 'hesitate']);
  });
  it('표현이 잡힌 문장, 다른 후보가 차지한 문장, 이미 담은 문장, 이미 카드가 있는 낱말은 쓰지 않는다', () => {
    const all = chooseWords(ans(text), index, wx, { level: 'A2', max: 9 });
    expect(all.some((p) => p.en.includes('looked away'))).toBe(false);
    expect(chooseWords(ans(text), index, wx, { level: 'B1', takenSentences: new Set(['The street was quiet that night.']) }).map((p) => p.en)).not.toContain('The street was quiet that night.');
    expect(chooseWords(ans(text), index, wx, { level: 'B1', saved: ['She hesitated by the old door.'] }).map((p) => p.en)).not.toContain('She hesitated by the old door.');
    expect(chooseWords(ans(text), index, wx, { level: 'B1', known: new Set(['w.hesitate']) }).map((p) => p.match.lemma)).not.toContain('hesitate');
  });
  it('구동사일 수 있는 동사는 빼지 않고 뒤 낱말을 알려 준다', () => {
    const m = matchWords('He pulled up outside the quiet house.', wx).find((x) => x.lemma === 'pull')!;
    expect([m.particle, m.answer, m.auto]).toEqual(['up', 'pulled', false]);
    const lm = wordAsMatch(m);
    expect(lm).toMatchObject({ word: true, particle: 'up', auto: false, display: 'pull' });
    expect(lm.mask).toEqual({ start: lm.start, end: lm.end });
  });
  it('낱말 카드는 낱말 하나가 정답이고 빈칸 단계가 하나다', () => {
    const en = 'She hesitated by the old door.';
    const s: Sentence = { id: 's', en, link: 'none', work: '', savedAt: 'x' };
    const m = matchWords(en, wx)[0];
    const card = cardFromWord(s, m, { id: 'c', at: 'x', meaningKo: ' 머뭇거리다 ' })!;
    expect(card).toMatchObject({ answer: 'hesitated', meaningKo: '머뭇거리다', exprId: 'w.hesitate', source: 'dict', estLevel: 'B2' });
    expect(card.short).toBeUndefined();
    expect(blankLevels(card, s)).toHaveLength(1);
    expect([...knownWordIds([card])]).toEqual(['w.hesitate']);
    // 표현 후보와 같은 경로(cardFromMatch)로 만들어도 같은 카드가 나온다
    expect(cardFromMatch(s, wordAsMatch(m), { id: 'c', at: 'x', meaningKo: '머뭇거리다' })).toMatchObject({ answer: 'hesitated', exprId: 'w.hesitate', short: undefined });
    expect(cardFromWord({ ...s, en: 'x' + en }, m, { id: 'c', at: 'x' })).toBeNull();
  });
});

describe('verbOnlyForms: 명사로도 쓰이는 형태의 구동사 주의', () => {
  const mk = (verbOnlyForms?: string[]): WordEntry[] => [
    { id: 'w.place', revision: 1, lemma: 'place', pos: 'verb', level: 'B1', forms: ['place', 'places', 'placed', 'placing'], senses: [{ id: 'main', ko: '놓다 / 장소' }], auto: false, verbOnlyForms },
  ];
  const note = (en: string, v?: string[]) => matchWords(en, buildWordIndex(mk(v))).find((m) => m.lemma === 'place')?.particle;
  it('적지 않으면 이전처럼 모든 형태에 붙는다', () => {
    expect(note('Somebody turned the place over.')).toBe('over');
  });
  it('적으면 명사 자리(관사·소유격 뒤)의 겸용 형태에는 붙지 않는다', () => {
    const v = ['placed', 'placing'];
    expect(note('Somebody turned the place over.', v)).toBeUndefined();
    expect(note("They searched Dana's place over the weekend.", v)).toBeUndefined();
    expect(note('He kept his places back then.', v)).toBeUndefined();
    // that 은 관계대명사일 수 있으므로 명사 자리로 보지 않는다
    expect(note('It was the vase that places back on the shelf.', v)).toBe('back');
  });
  it('동사로만 쓰이는 형태와, 명사 자리가 아닌 겸용 형태에는 붙는다. 낱말 자체는 빠지지 않는다', () => {
    const v = ['placed', 'placing'];
    expect(note('She placed down the cup.', v)).toBe('down');
    expect(note('Just place down the cup.', v)).toBe('down');
    expect(matchWords('Somebody turned the place over.', buildWordIndex(mk(v)))).toHaveLength(1);
  });
  it('형식 검사: 동사 항목에만, forms 안의 형태만', () => {
    expect(validateWords(mk(['placed']))).toEqual([]);
    expect(validateWords(mk(['replaced'])).join()).toContain('verbOnlyForms');
    expect(validateWords([{ ...mk(['placed'])[0], pos: 'noun' }]).join()).toContain('verbOnlyForms');
  });
});

describe('긴 문장을 짧게 보여 줄 때 학습 표현이 잘리지 않는다', () => {
  it('as though: 접속사 though 앞에서 끊지 않고 표현 전체를 보여 준다', () => {
    // 가상 문장(실제 대화가 아니다). 긴 문장 + 쉼표 뒤의 as though 꼴만 같다.
    const en = 'The baker noticed the change at once, because the oven door stopped rattling and then swung a little wider, as though to let all of the warm air out into the shop.';
    const s: Sentence = { id: 's', en, link: 'none', work: '', savedAt: 'x' };
    const at = en.indexOf('as though');
    // 표현 전체가 정답 범위이고 첫 빈칸은 though 하나다(사전 카드의 모양)
    const card = { id: 'c', sentenceId: 's', start: at, end: at + 9, answer: 'as though', meaningKo: '마치 ~인 듯이', short: { start: at + 3, end: at + 9 }, source: 'dict', active: true, known: false, createdAt: 'x', srs: { stage: -1 } } as unknown as Parameters<typeof buildQuestion>[0];
    const q = buildQuestion(card, s);
    expect(q.target).toBe('though');
    expect(q.clause).toBeDefined();
    const shown = q.clause!.before + q.target + q.clause!.after;
    expect(shown.startsWith('as though to let')).toBe(true);
    expect(en.slice(q.range.start - q.clause!.before.length, q.range.start)).toBe('as ');
  });
});

describe('문단 전체 해석: 정확한 문장 번역이 없을 때만', () => {
  // 가상 문장. 영어 두 문장을 한국어 한 문장으로 합쳐 옮긴 문단과, 한 문장씩 맞는 문단.
  const merged = 'The shop was closed for the day. Mina stared at the sign for a moment.\n<GigaTrans>가게가 문을 닫아서 미나는 잠시 간판을 바라보았다.</GigaTrans>';
  const exact = 'He looked away for a moment.\n<GigaTrans>그는 잠시 시선을 돌렸다.</GigaTrans>';
  it('합쳐 옮긴 문단의 문장에는 그 문단의 한국어를 통째로 붙인다', () => {
    const a = extractAnswer(merged);
    const para = paraMap(a.groups);
    expect(para.get('Mina stared at the sign for a moment.')).toBe('가게가 문을 닫아서 미나는 잠시 간판을 바라보았다.');
    const scan = scanAll([{ ...a, recency: 0, msgId: 'm0' }], rpIndex(), { level: 'B1' });
    const hit = [...scan.picks, ...scan.confirm].find((p) => p.en.startsWith('Mina stared'))!;
    expect(hit.ko).toBeUndefined();
    expect(hit.koPara).toBe('가게가 문을 닫아서 미나는 잠시 간판을 바라보았다.');
  });
  it('정확한 문장 번역이 있으면 문단 해석은 붙이지 않는다', () => {
    const a = extractAnswer(exact);
    expect(paraMap(a.groups).size).toBe(0);
    const scan = scanAll([{ ...a, recency: 0, msgId: 'm0' }], rpIndex(), { level: 'B1' });
    const hit = [...scan.picks, ...scan.confirm][0];
    expect(hit.ko).toBe('그는 잠시 시선을 돌렸다.');
    expect(hit.koPara).toBeUndefined();
  });
  it('너무 긴 문단은 붙이지 않는다', () => {
    const long = '가'.repeat(PARA_MAX + 1);
    expect(paraMap([{ kind: 'merged', en: ['A b c.'], ko: [long] }]).size).toBe(0);
    expect(paraMap([{ kind: 'merged', en: ['A b c.', 'D e f.'], ko: ['짧은 번역.', '둘째.'] }]).get('D e f.')).toBe('짧은 번역. 둘째.');
    expect(paraMap([{ kind: 'check', en: ['A b c.'], ko: ['확인이 필요한 것.'] }]).size).toBe(0);
  });
});

