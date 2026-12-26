import { describe, expect, it } from 'vitest';
import { CASES, detectiveOf, emptyDetective, foundClues, hasWord, keepWord, mergeDetective, pickProp, pickWord, posOf, readDetective, replay, solvedCount } from '../src/core/detective';
import { evaluate, syncBook } from '../src/core/book';
import { dayPlan } from '../src/core/plan';
import { emptyData } from '../src/core/store';
import { isRpSentence } from '../src/core/rewards';

const T = '2026-12-25';
const solve = (d: any, c: any, day = T) => {
  for (let i = 0; i < 3; i++) pickWord(d, c, i, c.clues[i].at);
  return pickProp(d, c, c.answer, day);
};

describe('잉수 탐정단', () => {
  it('시즌 1 여섯 편 + 시즌 2 여섯 편, 단서는 세 개씩이고 정답 낱말이 그 자리에 있다', () => {
    expect(CASES.length).toBe(12);
    expect(CASES.map((c) => c.id)).toEqual(['s1-01', 's1-02', 's1-03', 's1-04', 's1-05', 's1-06', 's2-01', 's2-02', 's2-03', 's2-04', 's2-05', 's2-06']);
    // 목록 그림은 사건마다 다르고, 그 사건의 보기와 겹치지 않는다
    expect(new Set(CASES.map((c) => c.icon)).size).toBe(12);
    for (const c of CASES) expect(c.options.map((o) => o.prop)).not.toContain(c.icon);
    for (const c of CASES) {
      expect(c.clues.length).toBe(3);
      expect(c.options.length).toBe(3);
      expect(c.answer).toBeGreaterThanOrEqual(0);
      expect(c.answer).toBeLessThan(3);
      for (const k of c.clues) {
        expect(k.en.split(' ')[k.at].replace(/[.,!?]/g, '')).toBe(k.word);
        expect(k.en.indexOf(k.word)).toBeGreaterThanOrEqual(0);
        expect(k.pos && k.meaning && k.hint && k.ko && k.usage).toBeTruthy();
      }
    }
    expect(new Set(CASES.flatMap((c) => c.clues.map((k) => k.id))).size).toBe(36);
  });
  it('틀린 낱말은 넘어가지 않고, 맞히면 한 칸씩만 나아간다(같은 답을 두 번 눌러도 한 번)', () => {
    const d = emptyDetective();
    const c = CASES[0];
    expect(pickWord(d, c, 0, (c.clues[0].at + 1) % 3)).toBe(false);
    expect(posOf(d, c.id)).toBe(0);
    expect(pickWord(d, c, 0, c.clues[0].at)).toBe(true);
    expect(pickWord(d, c, 0, c.clues[0].at)).toBe(false);
    expect(posOf(d, c.id)).toBe(1);
    expect(foundClues(d, c).length).toBe(1);
    expect(pickProp(d, c, c.answer, T).ok).toBe(false); // 단서를 다 모으기 전에는 수색할 수 없다
  });
  it('처음 해결은 한 번뿐: 다시 수사해도 첫 해결 날과 배지는 그대로', () => {
    const data = emptyData();
    const d = detectiveOf(data);
    const c = CASES[0];
    expect(pickProp(d, c, (c.answer + 1) % 3, T).ok).toBe(false);
    expect(solve(d, c)).toEqual({ ok: true, first: true });
    const got = syncBook(data, null, T);
    expect(got.map((u) => u.id)).toContain('T01');
    replay(d, c);
    expect(posOf(d, c.id)).toBe(0);
    expect(foundClues(d, c).length).toBe(3);
    expect(solve(d, c, '2026-12-30')).toEqual({ ok: true, first: false });
    expect(d.solved[c.id]).toBe(T);
    expect(syncBook(data, null, '2026-12-30').some((u) => u.id === 'T01')).toBe(false);
    expect(solvedCount(d)).toBe(1);
  });
  it('사건을 푸는 것만으로는 학습 기록 · 카드 · 도토리 · 하루 계획이 바뀌지 않는다', () => {
    const data = emptyData();
    const before = JSON.stringify([data.cards, data.sentences, data.reviews, data.acorns, dayPlan(data, T)]);
    for (const c of CASES) solve(detectiveOf(data), c);
    expect(JSON.stringify([data.cards, data.sentences, data.reviews, data.acorns, dayPlan(data, T)])).toBe(before);
    expect(solvedCount(data.detective)).toBe(12);
  });
  it('직접 고른 낱말만 단어장에 담고, 같은 낱말 · 같은 뜻은 다시 담지 않는다. 담은 카드는 새 표현이고 RP 업적에 세지 않는다', () => {
    const data = emptyData();
    const k = CASES[2].clues[1]; // rose
    expect(hasWord(data, k)).toBe(false);
    expect(keepWord(data, k, T + 'T01:00:00.000Z')).toBe('added');
    expect(keepWord(data, k, T + 'T01:00:00.000Z')).toBe('dup');
    expect(data.cards.length).toBe(1);
    const card = data.cards[0];
    const s = data.sentences[0];
    expect(s.en.slice(card.start, card.end)).toBe('rose');
    expect([card.answer, card.meaningKo, card.srs.stage, s.work]).toEqual(['rose', '피어올랐다', -1, '잉수 탐정단']);
    expect(isRpSentence(s)).toBe(false);
    expect(dayPlan(data, T).freshLeft).toBe(1);
    // 다른 길로 이미 같은 낱말 · 같은 뜻이 있으면 담지 않는다
    const other = emptyData();
    other.cards.push({ ...card, id: 'mine', sentenceId: 'x' });
    expect(keepWord(other, k, T)).toBe('dup');
    expect(evaluate(data, null).find((p) => p.a.id === 'R03')!.n).toBe(0);
  });
  it('시즌 1을 다 푼 기록은 그대로 6 / 12로 이어지고, 시즌 2를 풀어도 배지는 다시 주지 않는다', () => {
    const data = emptyData();
    // 1.33 때의 저장 모양(여섯 편 해결, 배지 받음)
    data.detective = readDetective({ solved: Object.fromEntries(CASES.slice(0, 6).map((c) => [c.id, '2026-12-20'])), pos: Object.fromEntries(CASES.slice(0, 6).map((c) => [c.id, 4])) });
    data.book = { got: { T01: '2026-12-20' }, n: { shop: 0, opens: {}, rpOpens: 0 } };
    expect(solvedCount(data.detective)).toBe(6);
    const acorns = data.acorns.total;
    expect(solve(data.detective!, CASES[6], '2026-12-26')).toEqual({ ok: true, first: true });
    expect(syncBook(data, null, '2026-12-26').some((u) => u.id === 'T01')).toBe(false);
    expect([solvedCount(data.detective), data.book.got.T01, data.acorns.total]).toEqual([7, '2026-12-20', acorns]);
    // 복원으로 같은 기록이 다시 들어와도 그대로다
    mergeDetective(data, { solved: { 's1-01': '2026-12-21', 's2-01': '2026-12-27' }, pos: {} });
    expect([data.detective!.solved['s1-01'], data.detective!.solved['s2-01'], solvedCount(data.detective)]).toEqual(['2026-12-20', '2026-12-26', 7]);
  });
  it('저장 자료 읽기와 기기 사이 합치기: 모르는 사건과 잘못된 값은 버리고, 해결은 합집합(먼저 푼 날), 자리는 더 나아간 쪽', () => {
    expect(readDetective(undefined)).toBeUndefined();
    const r = readDetective({ solved: { 's1-01': '2026-12-20', nope: '2026-12-20', 's1-02': 'bad' }, pos: { 's1-01': 4, 's1-02': 9, 's1-03': 4 } })!;
    expect(r.solved).toEqual({ 's1-01': '2026-12-20' });
    expect(r.pos).toEqual({ 's1-01': 4, 's1-03': 3 });
    const a = emptyData();
    a.detective = { solved: { 's1-01': '2026-12-22' }, pos: { 's1-01': 4, 's1-02': 1 } };
    mergeDetective(a, { solved: { 's1-01': '2026-12-20', 's1-04': '2026-12-24' }, pos: { 's1-02': 2, 's1-04': 4 } });
    expect(a.detective!.solved).toEqual({ 's1-01': '2026-12-20', 's1-04': '2026-12-24' });
    expect(a.detective!.pos).toEqual({ 's1-01': 4, 's1-02': 2, 's1-04': 4 });
  });
});

it('9편을 푼 기록을 복원해 새 3편을 마쳐도 기존 해결일이 유지된다', () => {
  const old = emptyDetective();
  for (const c of CASES.slice(0,9)) solve(old,c);
  const d = readDetective(JSON.parse(JSON.stringify(old)))!;
  expect(solvedCount(d)).toBe(9);
  for (const c of CASES.slice(9)) expect(solve(d,c,'2026-12-26').first).toBe(true);
  expect(solvedCount(d)).toBe(12);
  for (const c of CASES.slice(0,9)) expect(d.solved[c.id]).toBe(T);
});
