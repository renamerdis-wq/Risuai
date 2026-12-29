import { describe, expect, it } from 'vitest';
import { makeManualCard } from '../src/core/cards';
import { applyDiagnostic, emptyLevelState } from '../src/core/level';
import { gradeCard } from '../src/core/srs';
import { cardFamiliar, familiarPct, makeBaseline, measure, recordBaseline, vocabCounts, wordStates, type WordState } from '../src/core/stats';
import { deleteImpact, deleteSentences, emptyData, exportBackup, inspectBackup, MemoryKV, mergeBackup, resumableSession, startSession, Store, todayCounts } from '../src/core/store';
import type { Card, ReviewLog, Sentence, StatBaseline } from '../src/core/types';
import { fixedClock } from './helpers';

const sent = (id: string, en: string, extra: Partial<Sentence> = {}): Sentence => ({ id, en, link: 'none', work: '작품 A', savedAt: '2026-12-01T01:00:00.000Z', ...extra });
const S1 = sent('s1', 'He let out a sigh and put the phone down.');

function study(card: Card, plan: [string, 'correct' | 'wrong', boolean?][]): { card: Card; logs: ReviewLog[] } {
  const logs: ReviewLog[] = [];
  let c = card;
  for (const [date, first, hint] of plan) {
    const r = gradeCard(c, { first, hint: !!hint, mode: 'recall', today: date, at: date + 'T09:00:00.000Z' });
    c = r.card;
    if (r.log) logs.push(r.log);
  }
  return { card: c, logs };
}
const wordCard = (id: string, s: Sentence, word: string): Card => ({ ...makeManualCard({ sentence: s, start: s.en.indexOf(word), end: s.en.indexOf(word) + word.length, meaningKo: '뜻' }), id });

describe('익숙한 어휘 통계', () => {
  it('등장 100회 중 익숙함 60·학습 중 15·미측정 25 → 60%, 같은 기준에서만 +5%p', () => {
    const base: StatBaseline = { id: 'b1', work: 'A', name: '발췌문 1', createdAt: '', ruleVersion: 'stats-1', counts: { sigh: 60, phone: 15, the: 25 }, excluded: [], sentenceIds: [], records: [{ date: '2026-12-01', familiar: 55, learning: 20, unmeasured: 25, total: 100 }] };
    const states = new Map<string, WordState>([['sigh', 'familiar'], ['phone', 'learning']]);
    const rec = measure(base, states, '2026-12-23');
    expect(rec).toMatchObject({ familiar: 60, learning: 15, unmeasured: 25, total: 100 });
    expect(familiarPct(rec)).toBe(60);
    expect(recordBaseline(base, rec).deltaPp).toBe(5);
    expect(recordBaseline({ ...base, records: [] }, rec).deltaPp).toBeNull(); // 다른 기준(이전 기록 없음)
    expect(recordBaseline({ ...base, ruleVersion: 'stats-0' }, rec).deltaPp).toBeNull(); // 규칙 버전이 다르면 비교하지 않는다
  });
  it('총 0회면 측정할 원문이 없다', () => {
    expect(familiarPct({ date: 'x', familiar: 0, learning: 0, unmeasured: 0, total: 0 })).toBeNull();
  });
  it('소문자화·곡선 따옴표 통일, 숫자·문장부호·지정한 인물명 제외, 같은 단어 세 번은 세 번', () => {
    const b = makeBaseline('A', 'x', [sent('a', 'Mina didn\u2019t see the cat. The cat saw 3 birds; the CAT ran.')], ['Mina']);
    expect(b.counts).toEqual({ "didn't": 1, see: 1, the: 3, cat: 3, saw: 1, birds: 1, ran: 1 });
  });
  it('숙달: 서로 다른 두 날짜에 힌트 없이 맞히고 그중 한 번은 첫 학습 7일 뒤 복습', () => {
    const base = wordCard('c1', S1, 'sigh');
    const early = study(base, [['2026-12-01', 'correct'], ['2026-12-02', 'correct'], ['2026-12-05', 'correct']]);
    expect(cardFamiliar(early.card, early.logs)).toBe(false); // 7일이 안 지남
    const ok = study(base, [['2026-12-01', 'correct'], ['2026-12-02', 'correct'], ['2026-12-05', 'correct'], ['2026-12-12', 'correct']]);
    expect(cardFamiliar(ok.card, ok.logs)).toBe(true);
    const hinted = study(base, [['2026-12-01', 'correct'], ['2026-12-02', 'correct', true], ['2026-12-09', 'correct', true]]);
    expect(cardFamiliar(hinted.card, hinted.logs)).toBe(false);
  });
  it('이후 오답이면 학습 중으로 돌아가고 다시 두 날짜의 정답을 요구한다', () => {
    const base = wordCard('c1', S1, 'sigh');
    const plan: [string, 'correct' | 'wrong'][] = [['2026-12-01', 'correct'], ['2026-12-02', 'correct'], ['2026-12-12', 'correct'], ['2026-12-20', 'wrong']];
    const lapsed = study(base, plan);
    expect(cardFamiliar(lapsed.card, lapsed.logs)).toBe(false);
    const one = study(base, [...plan, ['2026-12-21', 'correct']]);
    expect(cardFamiliar(one.card, one.logs)).toBe(false);
    const two = study(base, [...plan, ['2026-12-21', 'correct'], ['2026-12-24', 'correct']]);
    expect(cardFamiliar(two.card, two.logs)).toBe(true);
  });
  it('구동사를 맞혀도 구성 단어는 미측정, 숙달은 풀이 기록으로만 정한다(이미 알아요 표시로 생기지도 사라지지도 않는다)', () => {
    const phrase = makeManualCard({ sentence: S1, start: 3, end: 17, meaningKo: '한숨을 내쉬다' });
    const p = study(phrase, [['2026-12-01', 'correct'], ['2026-12-02', 'correct'], ['2026-12-12', 'correct']]);
    expect(wordStates([p.card], p.logs).size).toBe(0);
    const w = study(wordCard('c2', S1, 'phone'), [['2026-12-01', 'correct'], ['2026-12-02', 'correct'], ['2026-12-12', 'correct']]);
    expect(wordStates([w.card], w.logs).get('phone')).toBe('familiar');
    // 기록으로 얻은 숙달은 '이미 알아요'로 표시해도 그대로다
    expect(wordStates([{ ...w.card, known: true }], w.logs).get('phone')).toBe('familiar');
    // 기록 없이 표시만 한 카드는 통계에 들어가지 않는다
    expect(wordStates([{ ...wordCard('c3', S1, 'phone'), known: true }], []).size).toBe(0);
    // 한 번만 푼 카드는 표시해도 학습 중일 뿐이다
    const once = study(wordCard('c4', S1, 'phone'), [['2026-12-01', 'correct']]);
    expect(wordStates([{ ...once.card, known: true }], once.logs).get('phone')).toBe('learning');
    expect(vocabCounts([p.card, w.card], [...p.logs, ...w.logs])).toEqual({ learnedWords: 1, masteredWords: 1, expressions: 2, single: 1, multi: 1 });
  });
});

describe('저장소', () => {
  const adapters = () => ({ device: new MemoryKV(), save: new MemoryKV() });

  it('저장 범위를 정하기 전에는 임시로만 동작한다', async () => {
    const a = adapters();
    const st = new Store(a);
    await st.init();
    st.data.sentences.push(S1);
    expect(await st.commit('core')).toBe(true);
    expect(a.device.map.size + a.save.map.size).toBe(0);
    const again = new Store(a);
    await again.init();
    expect(again.choice).toBe('temp');
    expect(again.data.sentences).toHaveLength(0);
  });
  it('외부 AI 없이 한 장을 저장하고 재시작 후 다음 날 복습할 수 있다', async () => {
    const a = adapters();
    const clock = fixedClock('2026-12-23T10:00:00');
    const st = new Store(a, clock);
    await st.init();
    st.data.sentences.push(S1);
    const card = makeManualCard({ sentence: S1, start: 3, end: 17, meaningKo: '한숨을 내쉬다' }, clock);
    const r = gradeCard(card, { first: 'correct', hint: false, mode: 'recall', today: st.today(), at: st.now() });
    st.data.cards.push(r.card);
    st.data.reviews.push(r.log!);
    expect(await st.chooseStorage('device')).toBe(true);
    expect(a.save.map.size).toBe(0);

    clock.set('2026-12-24T08:00:00');
    const next = new Store(a, clock);
    await next.init();
    expect(next.choice).toBe('device');
    expect(todayCounts(next.data, next.today())).toMatchObject({ due: 1, fresh: 0 });
    const session = startSession(next.data, next.today());
    expect(session.queue).toEqual([card.id]);
  });
  it('세이브 저장을 고르면 다른 기기에서도 이어진다', async () => {
    const a = adapters();
    const st = new Store(a);
    await st.init();
    st.data.sentences.push(S1);
    await st.chooseStorage('save');
    const other = new Store({ device: new MemoryKV(), save: a.save });
    await other.init();
    expect(other.choice).toBe('save');
    expect(other.data.sentences).toHaveLength(1);
  });
  it('저장 공간이 부족하면 선택을 유지하고 실패를 알린다', async () => {
    const a = adapters();
    const st = new Store(a);
    await st.init();
    await st.chooseStorage('device');
    a.device.failWrites = true;
    st.data.sentences.push(S1);
    expect(await st.commit('core')).toBe(false);
    expect(st.unsaved).toBe(true);
    expect(st.data.sentences).toHaveLength(1);
  });
  it('중단 후 재개: 같은 날에는 이어 풀고, 날짜가 바뀌면 묶음을 버린다', () => {
    const d = emptyData();
    d.sentences.push(S1);
    d.cards.push(makeManualCard({ sentence: S1, start: 3, end: 17, meaningKo: '뜻' }));
    d.session = startSession(d, '2026-12-23');
    expect(resumableSession(d, '2026-12-23')?.queue).toHaveLength(1);
    expect(resumableSession(d, '2026-12-24')).toBeUndefined();
  });
  it('하루 목표까지만 새 카드를 넣고, 요청하면 목표를 넘겨 더 넣는다', () => {
    const d = emptyData();
    const ss = Array.from({ length: 5 }, (_, i) => sent(`s${i}`, `Tom opened door number ${i} slowly.`));
    d.sentences.push(...ss);
    d.cards.push(...ss.map((s, i) => ({ ...makeManualCard({ sentence: s, start: 4, end: 10, meaningKo: '열었다' }), id: `c${i}`, createdAt: `2026-12-0${i + 1}` })));
    // (L25) 복습이 없으면 모자란 만큼 새 카드로 채운다: 다섯 장을 모두 담는다. 복습만 하는 설정은 채우지 않는다.
    expect(startSession(d, '2026-12-23').queue).toHaveLength(5);
    d.settings.dailyNew = 0;
    expect(startSession(d, '2026-12-23').queue).toHaveLength(0);
    expect(startSession(d, '2026-12-23', { extra: 2 }).queue).toHaveLength(2);
  });
  it('문장을 지우면 연결된 카드·기록·통계 기준도 함께 지운다', () => {
    const d = emptyData();
    d.sentences.push(S1, sent('s2', 'We ran out of time.'));
    const c = makeManualCard({ sentence: S1, start: 3, end: 17, meaningKo: '뜻' });
    const r = gradeCard(c, { first: 'correct', hint: false, mode: 'recall', today: '2026-12-23', at: 'x' });
    d.cards.push(r.card);
    d.reviews.push(r.log!);
    d.baselines.push(makeBaseline('작품 A', 'x', [S1], []));
    expect(deleteImpact(d, ['s1'])).toEqual({ cards: 1, reviews: 1, baselines: 1 });
    deleteSentences(d, ['s1']);
    expect([d.sentences.length, d.cards.length, d.reviews.length, d.baselines.length]).toEqual([1, 0, 0, 0]);
  });
  it('전체 삭제는 잉글리수 키만 지운다', async () => {
    const a = adapters();
    await a.save.set('other-plugin:key', 'keep');
    const st = new Store(a);
    await st.init();
    st.data.sentences.push(S1);
    await st.chooseStorage('save');
    await st.wipe();
    expect([...a.save.map.keys()]).toEqual(['other-plugin:key']);
    expect(a.device.map.size).toBe(0);
    expect(st.data.sentences).toHaveLength(0);
  });
});

describe('백업과 복원', () => {
  const filled = () => {
    const d = emptyData();
    d.sentences.push(S1);
    const c = makeManualCard({ sentence: S1, start: 3, end: 17, meaningKo: '한숨을 내쉬다' });
    const r = gradeCard(c, { first: 'correct', hint: false, mode: 'recall', today: '2026-12-23', at: 'x' });
    d.cards.push(r.card);
    d.reviews.push(r.log!);
    d.settings.providerLabel = 'secret-provider';
    return d;
  };
  it('내보낸 백업을 빈 기기에 복원한다 (인증 정보·제공자 이름 제외)', () => {
    const text = exportBackup(filled(), '2026-12-23T00:00:00Z');
    expect(text).not.toContain('secret-provider');
    const target = emptyData();
    const r = inspectBackup(text, target);
    expect(r).toMatchObject({ ok: true, counts: { sentences: 1, cards: 1, reviews: 1 }, duplicates: { sentences: 0, cards: 0 } });
    expect(mergeBackup(target, r.file!)).toMatchObject({ sentences: 1, cards: 1, reviews: 1 });
  });
  it('중복 건수를 보여주고 두 번 복원해도 늘지 않는다', () => {
    const d = filled();
    const text = exportBackup(d, 'x');
    const r = inspectBackup(text, d);
    expect(r.duplicates).toEqual({ sentences: 1, cards: 1 });
    expect(mergeBackup(d, r.file!)).toMatchObject({ sentences: 0, cards: 0, reviews: 0 });
    expect([d.sentences.length, d.cards.length, d.reviews.length]).toEqual([1, 1, 1]);
  });
  it('손상된 파일은 기존 자료를 바꾸지 않고 거절한다', () => {
    const d = filled();
    const before = JSON.stringify(d);
    const good = JSON.parse(exportBackup(d, 'x'));
    const broken = [
      '{not json',
      JSON.stringify({ app: 'other', data: {} }),
      JSON.stringify({ ...good, formatVersion: 99 }),
      JSON.stringify({ ...good, data: { ...good.data, cards: [{ ...good.data.cards[0], answer: 'tampered' }] } }),
      JSON.stringify({ ...good, data: { ...good.data, sentences: [{ id: 1 }] } }),
    ];
    for (const b of broken) expect(inspectBackup(b, d).ok).toBe(false);
    expect(JSON.stringify(d)).toBe(before);
  });
  it('이전 형식에 진단 결과가 없어도 카드는 유지하고, 진단·숙달 수치를 만들지 않는다', () => {
    const good = JSON.parse(exportBackup(filled(), 'x'));
    const old = { app: 'englisu', formatVersion: 0, data: { sentences: good.data.sentences.map(({ link: _l, ...s }: any) => s), cards: good.data.cards, reviews: good.data.reviews } };
    const target = emptyData();
    const r = inspectBackup(JSON.stringify(old), target);
    expect(r).toMatchObject({ ok: true, formatVersion: 0, hasLevel: false });
    mergeBackup(target, r.file!);
    expect(target.cards).toHaveLength(1);
    expect(target.level).toEqual(emptyLevelState());
    expect(target.diagHistory).toEqual([]);
    expect(vocabCounts(target.cards, target.reviews).masteredWords).toBe(0);
    expect(applyDiagnostic(target.level, { bankVersion: 'x', startedAt: 'x', responses: [], done: true, held: [] }, 'x')).toEqual(emptyLevelState());
  });
});
