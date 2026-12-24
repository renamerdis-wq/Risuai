import { describe, expect, it } from 'vitest';
import { buildRequest, cacheKey, validateResponse } from '../src/core/analysis';
import { blankLevels, currentBlank, needsBlankPick, nextBlankLevel, pickCoreWord } from '../src/core/blank';
import { alternatesFor, buildQuestion, makeCardFromCandidate, makeManualCard } from '../src/core/cards';
import { grade, hintText } from '../src/core/grade';
import { gradeCard } from '../src/core/srs';
import { MemoryKV, Store, USAGE_KEY, exportBackup } from '../src/core/store';
import type { Card, Sentence } from '../src/core/types';
import { begin, checkBudget, classifyError, costOf, diagnosticText, emptyUsage, estimate, finish, prune, recordLocal, summarize, type UsageState } from '../src/core/usage';
import { validVariant, variantFor, type VariantSet } from '../src/core/variants';
import variants from '../src/data/variants.json';
import { fixedClock } from './helpers';

const sent = (en: string, ko = '뜻'): Sentence => ({ id: 's', en, ko, koSource: 'existing', link: 'confirmed', work: 'A', savedAt: '2026-12-23T01:00:00.000Z' });
const card = (s: Sentence, quote: string, extra: Partial<Card> = {}): Card => {
  const at = s.en.indexOf(quote);
  return { ...makeManualCard({ sentence: s, start: at, end: at + quote.length, meaningKo: '뜻' }), ...extra };
};
const text = (s: Sentence, r: { start: number; end: number }) => s.en.slice(r.start, r.end);

describe('v0.4 빈칸 범위', () => {
  const S = sent('He let out a sigh and put the phone down.');
  it('보기 없는 긴 표현도 첫 자동 빈칸은 1~2단어다', () => {
    const long = sent('She could not help but wonder what had gone wrong that night.');
    const c = card(long, 'could not help but wonder what had gone wrong');
    const q = buildQuestion(c, long);
    expect(q.target.split(' ').length).toBeLessThanOrEqual(2);
    expect(long.en).toContain(q.target);
    expect(q.before + q.target + q.after).toBe(long.en);
  });
  it('단계: 한 단어 → 짧은 구 → 전체. 단어 하나짜리 카드는 그대로', () => {
    const c = card(S, 'let out a sigh');
    expect(blankLevels(c, S).map((r) => text(S, r))).toEqual(['let', 'let out a sigh']);
    const five = card(S, 'put the phone down', { fullRestore: true });
    expect(blankLevels(five, S).map((r) => text(S, r))).toEqual(['put', 'put the phone down']);
    const long = card(S, 'let out a sigh and put the phone down', { fullRestore: true });
    expect(blankLevels(long, S).map((r) => text(S, r))).toEqual(['let', 'let out a sigh', 'let out a sigh and put the phone down']);
    const one = card(S, 'sigh');
    expect(blankLevels(one, S).map((r) => text(S, r))).toEqual(['sigh']);
  });
  it('검증된 짧은 대상 구간을 먼저 쓴다. 긴 표현의 전체 복원은 사용자가 켰을 때만', () => {
    const at = S.en.indexOf('let out');
    const c = card(S, 'let out a sigh and put the phone down', { short: { start: at, end: at + 7 } });
    const texts = blankLevels(c, S).map((r) => text(S, r));
    expect(texts[0]).toBe('let out');
    expect(texts).not.toContain('let out a sigh and put the phone down');
    expect(blankLevels({ ...c, fullRestore: true }, S).map((r) => text(S, r))).toContain('let out a sigh and put the phone down');
  });
  it('Then it hit her 에서 hit 을 가리면 her 는 화면에 남는다', () => {
    const H = sent('Then it hit her.');
    const at = H.en.indexOf('hit');
    const c = card(H, 'it hit her', { short: { start: at, end: at + 3 } });
    const q = buildQuestion(c, H);
    expect(q.target).toBe('hit');
    expect(q.after).toBe(' her.');
  });
  it('직접 지정한 범위를 존중하고 원래 정답·ID·복습일은 그대로다', () => {
    const c = card(S, 'let out a sigh');
    const at = S.en.indexOf('sigh');
    const picked = { ...c, blank: { start: at, end: at + 4 } };
    expect(buildQuestion(picked, S).target).toBe('sigh');
    expect(picked.answer).toBe('let out a sigh');
    expect(picked.id).toBe(c.id);
    expect(picked.srs).toEqual(c.srs);
  });
  it('한글이 섞인 구간은 가리지 않고, 고르기 어려우면 직접 고르기를 권한다', () => {
    const M = sent('Press the 확인 button and go on.');
    const c = card(M, 'Press the 확인 button');
    expect(/[\uAC00-\uD7A3]/.test(buildQuestion(c, M).target)).toBe(false);
    const F = sent('He was up to it.');
    const f = card(F, 'up to it');
    expect(pickCoreWord(F.en, { start: f.start, end: f.end })).toBeUndefined();
    expect(needsBlankPick(f, F)).toBe(true);
  });
  it('무도움 첫 제출 성공이면 다음 복습에 한 단계 넓히고, 오답이면 좁히고, 도움이면 유지한다', () => {
    expect(nextBlankLevel(0, 3, 'clean')).toBe(1);
    expect(nextBlankLevel(2, 3, 'clean')).toBe(2);
    expect(nextBlankLevel(1, 3, 'wrong')).toBe(0);
    expect(nextBlankLevel(1, 3, 'helped')).toBe(1);
    const c = card(S, 'let out a sigh');
    const g = (cd: Card, first: any, hint: boolean) => gradeCard(cd, { first, hint, mode: 'recall', today: '2026-12-24', at: '2026-12-24T10:00:00.000Z', blankLevel: currentBlank(cd, S).level, blankLevels: 2 }).card;
    expect(g(c, 'correct', false).blankLevel).toBe(1);
    expect(g(c, 'correct', true).blankLevel).toBe(0);
    expect(g({ ...c, blankLevel: 1 }, 'wrong', false).blankLevel).toBe(0);
    // 같은 날 다시 풀어도 단계는 한 번만 바뀐다
    const once = g(c, 'correct', false);
    expect(g(once, 'correct', false).blankLevel).toBe(1);
  });
  it('이전 형식의 카드(새 필드 없음)도 그대로 출제된다', () => {
    const old = card(S, 'let out a sigh');
    delete (old as any).blankLevel;
    delete (old as any).short;
    const q = buildQuestion(old, S);
    expect(q.mode).toBe('recall');
    expect(q.before + q.target + q.after).toBe(S.en);
  });
  it('대체 답은 표현 전체를 가렸을 때만 쓴다', () => {
    const c = card(S, 'let out a sigh', { alternates: ['gave a sigh'] });
    expect(alternatesFor(c, { start: c.start, end: c.start + 3 })).toEqual([]);
    expect(alternatesFor(c, { start: c.start, end: c.end })).toEqual(['gave a sigh']);
  });
});

describe('v0.4 채점', () => {
  it('went a third gone: 네 단어 중 세 단어가 맞았고 went 만 선택한다', () => {
    const raw = 'went a third gone';
    const v = grade(raw, 'was a third gone');
    expect(v.kind).toBe('wrong');
    if (v.kind !== 'wrong') return;
    expect(v.messageKo).toBe('네 단어 중 세 단어가 맞았어요.');
    expect(raw.slice(v.select![0], v.select![1])).toBe('went');
    expect(grade('was a third gone', 'was a third gone').kind).toBe('correct');
  });
  it('등록된 설명은 빈칸과 답이 정확히 일치할 때만 보여준다', () => {
    const fb = [{ target: 'was', answer: 'went', tipKo: '상태를 나타내요. 과거형 be동사를 써 볼까요?' }];
    const v = grade('went', 'was', { feedback: fb });
    expect(v.kind === 'wrong' && v.messageKo).toBe(fb[0].tipKo);
    const other = grade('goes', 'was', { feedback: fb });
    expect(other.kind === 'wrong' && other.messageKo).toBe('원문과 달라요.');
    // 다른 빈칸에 대한 설명은 쓰지 않는다
    const v2 = grade('went', 'was a third gone', { feedback: fb });
    expect(v2.kind === 'wrong' && v2.messageKo).not.toBe(fb[0].tipKo);
  });
  it('덜 쓴 답은 안내만 한다: let 뒤에 한 단어가 더 필요해요', () => {
    const v = grade('let', 'let out');
    expect(v).toEqual({ kind: 'incomplete', messageKo: 'let 뒤에 한 단어가 더 필요해요.' });
  });
  it('누락·삽입·중복', () => {
    const miss = grade('was third gone', 'was a third gone');
    expect(miss.kind === 'wrong' && [miss.matched, miss.total]).toEqual([3, 4]);
    const ins = 'was a a third gone';
    const v = grade(ins, 'was a third gone');
    expect(v.kind === 'wrong' && v.matched).toBe(4);
    if (v.kind === 'wrong') expect(ins.slice(v.select![0], v.select![1])).toBe('a');
    const dup = grade('the the', 'the cat');
    expect(dup.kind === 'wrong' && dup.matched).toBe(1);
  });
  it('공백뿐인 답은 채점하지 않고, 대소문자·공백·곡선 따옴표 차이는 정답', () => {
    expect(grade('   ', 'let out').kind).toBe('empty');
    expect(grade('  LET   out ', 'let out').kind).toBe('correct');
    expect(grade('don\u2019t', "don't").kind).toBe('correct');
  });
  it('등록된 자연스러운 대안은 인정하고 원문을 알려준다. 등록되지 않은 답에는 문법 판단을 지어내지 않는다', () => {
    const v = grade('gave a sigh', 'let out a sigh', { alternates: ['gave a sigh'] });
    expect(v).toEqual({ kind: 'alternate', messageKo: '이렇게도 말할 수 있어요. 원문은 let out a sigh였어요.' });
    const u = grade('heaved a sigh', 'let out a sigh');
    expect(u.kind === 'wrong' && u.messageKo).toMatch(/맞았어요/);
  });
  it('힌트: 각 단어의 첫 글자와 길이', () => {
    expect(hintText('let out', 1)).toBe('두 단어');
    expect(hintText('let out', 2)).toBe('l__  o__');
  });
});

describe('v0.4 분석 응답의 선택 필드', () => {
  const en = 'He let out a sigh and put the phone down.';
  const base = { sentenceId: 'n', quote: 'let out a sigh', meaningKo: '한숨을 내쉬다' };
  const parse = (extra: object) => validateResponse('recommend', JSON.stringify([{ ...base, ...extra }]), [{ n: 'n', en }])[0];
  it('유효한 짧은 대상·오답 설명·예문을 받는다', () => {
    const c = parse({ shortTarget: 'let out', feedback: [{ target: 'let out', answer: 'lets out', tipKo: '이 장면은 과거예요.' }], example: { en: 'She let out a laugh.', ko: '그녀는 웃음을 터뜨렸다.' } });
    expect(c.short).toEqual({ text: 'let out', rel: 0 });
    expect(c.feedback).toHaveLength(1);
    expect(c.example?.en).toBe('She let out a laugh.');
    const cardMade = makeCardFromCandidate(sent(en), c, undefined)!;
    expect(en.slice(cardMade.short!.start, cardMade.short!.end)).toBe('let out');
  });
  it('충돌하거나 형식이 틀린 부가 필드는 버리고 카드는 유지한다', () => {
    const c = parse({ shortTarget: 'breathe', feedback: [{ target: 'phone', answer: 'x', tipKo: 't' }, { target: 'let out a sigh', answer: 'let out a sigh', tipKo: 't' }, 'junk'], example: { en: 5 } });
    expect(c.quote).toBe('let out a sigh');
    expect(c.short).toBeUndefined();
    expect(c.feedback).toBeUndefined();
    expect(c.example).toBeUndefined();
    // 단어 경계에 맞지 않거나 세 단어 이상인 짧은 대상
    expect(parse({ shortTarget: 'et out' }).short).toBeUndefined();
    expect(parse({ shortTarget: 'let out a' }).short).toBeUndefined();
  });
  it('절약 모드는 부가 필드를 요청하지 않고, 캐시도 따로 둔다', () => {
    const full = buildRequest('recommend', [{ n: 'c1', en }], 'A2', false).map((m) => m.content).join('\n');
    const lean = buildRequest('recommend', [{ n: 'c1', en }], 'A2', false, true).map((m) => m.content).join('\n');
    expect(full).toContain('shortTarget');
    expect(lean).not.toContain('shortTarget');
    expect(lean.length).toBeLessThan(full.length);
    expect(cacheKey('recommend', en, 'A2', 'm')).not.toBe(cacheKey('recommend', en, 'A2', 'm', true));
  });
});

describe('v0.4 사용량과 비용', () => {
  const D = '2026-12-24';
  const msgs = [{ role: 'system' as const, content: 'x'.repeat(400) }, { role: 'user' as const, content: 'y'.repeat(800) }];
  const base = (id: string, date = D) => ({ id, at: date + 'T10:00:00.000Z', date, feature: 'recommend' as const, mode: 'sub' as const });
  const priced = (): UsageState => ({ ...emptyUsage(), prices: { sub: { currency: 'USD', inPerM: 1, outPerM: 4, asOf: D, charsPerToken: 4 } } });

  it('가상 단가 계산: 입력 $1 · 출력 $4, 1,200 입력과 300~600 출력은 $0.0024~$0.0036 (한 건씩 반올림하지 않는다)', () => {
    expect(costOf(1200, 300, { inPerM: 1, outPerM: 4 })).toBeCloseTo(0.0024, 10);
    expect(costOf(1200, 600, { inPerM: 1, outPerM: 4 })).toBeCloseTo(0.0036, 10);
  });
  it('단가가 없으면 금액은 확인 불가이고 0 으로 처리하지 않는다', () => {
    const u = emptyUsage();
    const est = estimate(u, 'recommend', 'sub', msgs, 8);
    expect(est.inChars).toBe(1200);
    expect(est.inTokens).toBeUndefined();
    expect(est.cost).toBeUndefined();
    expect(est.costUnknown).toBe('단가 미설정');
    begin(u, { ...base('r1'), sentences: 8, inChars: 1200 });
    const e = finish(u, 'r1', { status: 'ok', ms: 900, outChars: 500 })!;
    expect(e.costKind).toBe('unknown');
    expect(e.cost).toBeUndefined();
    expect(e.tokenBasis).toBe('none');
    const s = summarize(u.entries);
    expect(s.unknownCost).toBe(1);
    expect(s.cost).toEqual({});
  });
  it('출력 예상은 지난 요청의 실제 기록이 있을 때만 제시한다', () => {
    const u = priced();
    expect(estimate(u, 'recommend', 'sub', msgs, 8).outTokens).toBeUndefined();
    for (const [i, out] of [1200, 2400].entries()) {
      begin(u, { ...base('p' + i), sentences: 8, inChars: 1200 });
      finish(u, 'p' + i, { status: 'ok', outChars: out });
    }
    const est = estimate(u, 'recommend', 'sub', msgs, 8);
    expect(est.inTokens).toBe(300);
    expect(est.outTokens).toEqual([300, 600]);
    expect(est.cost![0]).toBeCloseTo(costOf(300, 300, { inPerM: 1, outPerM: 4 }), 10);
    expect(est.basedOn).toBe(2);
  });
  it('토큰만 보고된 경우: 토큰은 보고됨, 금액은 단가가 있으면 예상·없으면 확인 불가', () => {
    const u = emptyUsage();
    begin(u, { ...base('r1'), sentences: 3, inChars: 1000 });
    const e = finish(u, 'r1', { status: 'ok', reported: { inTokens: 1200, outTokens: 300 } })!;
    expect(e.tokenBasis).toBe('reported');
    expect(e.costKind).toBe('unknown');
    const p = priced();
    begin(p, { ...base('r2'), sentences: 3, inChars: 1000 });
    const e2 = finish(p, 'r2', { status: 'ok', reported: { inTokens: 1200, outTokens: 300 } })!;
    expect(e2.costKind).toBe('estimated');
    expect(e2.cost).toBeCloseTo(0.0024, 10);
    const e3 = finish(p, 'r2', { status: 'ok', reported: { inTokens: 1200, outTokens: 300, cost: 0.01, currency: 'USD' } })!;
    expect(e3.costKind).toBe('reported');
  });
  it('보내기 전 취소·차단·캐시 재사용은 외부 호출 0회다', () => {
    const u = emptyUsage();
    recordLocal(u, { ...base('a'), sentences: 8 }, 'cancelled_before');
    recordLocal(u, { ...base('b'), sentences: 8 }, 'blocked');
    recordLocal(u, { ...base('c'), sentences: 8 }, 'cache');
    const s = summarize(u.entries);
    expect([s.calls, s.cache, s.cancelled]).toEqual([0, 1, 2]);
  });
  it('더블 탭·같은 요청 ID 는 한 건이고, 취소 뒤 늦은 응답은 같은 건을 갱신한다', () => {
    const u = priced();
    begin(u, { ...base('r1'), sentences: 8, inChars: 1200 });
    begin(u, { ...base('r1'), sentences: 8, inChars: 1200 });
    expect(u.entries).toHaveLength(1);
    finish(u, 'r1', { status: 'cancelled', ms: 500 });
    expect(u.entries[0].status).toBe('cancelled');
    expect(summarize(u.entries).unresolved).toBe(1);
    finish(u, 'r1', { status: 'ok', ms: 4000, outChars: 1200 });
    expect(u.entries).toHaveLength(1);
    expect(u.entries[0].status).toBe('cancelled'); // 과금 가능성 표시는 유지
    expect(u.entries[0].outTokens).toBe(300);
    expect(u.entries[0].cost).toBeGreaterThan(0);
  });
  it('동시 요청: 서로 다른 ID 는 따로 세고 예산에 진행 중인 건도 넣는다', () => {
    const u = priced();
    u.budget = { mode: 'block', dayCalls: 2 };
    begin(u, { ...base('r1'), sentences: 8, inChars: 1200 });
    begin(u, { ...base('r2'), sentences: 8, inChars: 1200 });
    const est = estimate(u, 'recommend', 'sub', msgs, 8);
    expect(checkBudget(u, 'sub', est, D).block).toBeTruthy();
  });
  it('월 경계: 지난달 요청은 이번 달 한도에 세지 않는다', () => {
    const u = priced();
    u.budget = { mode: 'block', monthCalls: 1 };
    begin(u, { ...base('old', '2026-11-30'), sentences: 8, inChars: 1200 });
    finish(u, 'old', { status: 'ok', outChars: 400 });
    const est = estimate(u, 'recommend', 'sub', msgs, 8);
    expect(checkBudget(u, 'sub', est, '2026-12-01').block).toBeUndefined();
    expect(checkBudget(u, 'sub', est, '2026-11-30').block).toBeTruthy();
  });
  it('과거 기록은 당시 단가를 유지한다', () => {
    const u = priced();
    begin(u, { ...base('r1'), sentences: 8, inChars: 4800 });
    const before = finish(u, 'r1', { status: 'ok', outChars: 1200 })!.cost!;
    u.prices.sub = { currency: 'USD', inPerM: 100, outPerM: 400, asOf: D, charsPerToken: 4 };
    expect(u.entries[0].cost).toBe(before);
    expect(u.entries[0].price).toEqual({ inPerM: 1, outPerM: 4, charsPerToken: 4, asOf: D });
  });
  it('차단 모드: 금액을 계산할 수 없거나 한도를 넘으면 보내기 전에 멈추고, 알림 모드는 경고만 한다', () => {
    const u = emptyUsage();
    u.budget = { mode: 'block', monthAmount: 1 };
    const est = estimate(u, 'recommend', 'sub', msgs, 8);
    expect(checkBudget(u, 'sub', est, D).block).toMatch(/계산할 수 없어/);
    u.budget.mode = 'alert';
    const c = checkBudget(u, 'sub', est, D);
    expect(c.block).toBeUndefined();
    expect(c.warnings.length).toBe(1);
    // 미확인 전송 건이 있으면 차단 모드에서는 해소 전까지 보류
    const p = priced();
    p.budget = { mode: 'block', dayCalls: 10 };
    begin(p, { ...base('r1'), sentences: 8, inChars: 1200 });
    finish(p, 'r1', { status: 'timeout' });
    expect(checkBudget(p, 'sub', estimate(p, 'recommend', 'sub', msgs, 8), D).block).toMatch(/확인하지 못한/);
    p.entries[0].resolved = true;
    expect(checkBudget(p, 'sub', estimate(p, 'recommend', 'sub', msgs, 8), D).block).toBeUndefined();
  });
  it('명세는 30일, 그 뒤는 월별 집계로 접고 디버그 기록은 50건·24시간', () => {
    const u = priced();
    begin(u, { ...base('old', '2026-10-01'), sentences: 8, inChars: 1200 });
    finish(u, 'old', { status: 'ok', outChars: 400 });
    begin(u, { ...base('new'), sentences: 8, inChars: 1200 });
    u.debug = true;
    for (let i = 0; i < 60; i++) u.debugLog.push({ at: D + 'T09:00:00.000Z', requestId: 'r' + i, feature: 'recommend', stage: 'call', code: 'UNKNOWN' });
    u.debugLog.unshift({ at: '2026-12-01T00:00:00.000Z', requestId: 'x', feature: 'recommend', stage: 'call', code: 'UNKNOWN' });
    prune(u, D, D + 'T10:00:00.000Z');
    expect(u.entries.map((e) => e.id)).toEqual(['new']);
    expect(u.months).toHaveLength(1);
    expect(u.months[0]).toMatchObject({ month: '2026-10', calls: 1, ok: 1 });
    expect(u.debugLog).toHaveLength(50);
    expect(u.debugLog.some((d) => d.requestId === 'x')).toBe(false);
  });
});

describe('v0.4 오류 진단과 개인정보', () => {
  const FAKE_KEY = 'sk-test-FAKE-0000';
  const LINE = 'The lighthouse keeper whispered her secret.';
  it('오류를 분류하되 원인과 과금 여부를 단정하지 않는다', () => {
    expect(classifyError('call', 'Plugin calls are blocked by the caller.')).toBe('CALL_BLOCKED');
    expect(classifyError('call', `401 ${FAKE_KEY}`)).toBe('CALL_FAILED');
    expect(classifyError('call')).toBe('UNKNOWN');
    expect(classifyError('validate', 'x')).toBe('INVALID_RESULT');
    expect(classifyError('save')).toBe('SAVE_FAILED');
  });
  it('오류 원문에 가짜 키와 가상 대사가 있어도 기록·진단 복사·백업에 남지 않는다', async () => {
    const kv = new MemoryKV();
    const store = new Store({ device: kv, save: new MemoryKV() }, fixedClock('2026-12-24T10:00:00.000Z'));
    await store.init();
    await store.chooseStorage('device');
    const raw = `HTTP 401 Authorization: Bearer ${FAKE_KEY} while sending "${LINE}"`;
    const b = { id: 'r1', at: store.now(), date: store.today(), feature: 'recommend' as const, mode: 'sub' as const };
    begin(store.usage, { ...b, sentences: 1, inChars: LINE.length });
    const code = classifyError('call', raw);
    finish(store.usage, 'r1', { status: 'fail', code, ms: 10 });
    const rec = { at: store.now(), requestId: 'r1', feature: 'recommend', stage: 'call' as const, code, ms: 10, sentences: 1 };
    store.usage.debug = true;
    store.usage.debugLog.push(rec);
    await store.commitUsage();
    const saved = (await kv.get(USAGE_KEY))!;
    const copied = diagnosticText({ pluginVersion: '0.6.0', host: 'web', record: rec, entry: store.usage.entries[0] });
    const backup = exportBackup(store.data, store.now());
    for (const out of [saved, copied, backup]) {
      expect(out).not.toContain(FAKE_KEY);
      expect(out).not.toContain('lighthouse');
      expect(out).not.toContain('Bearer');
    }
    expect(copied).toContain('code: CALL_FAILED');
    expect(backup).not.toContain('"usage"');
  });
  it('사용량은 기기에만 두고, 기기 저장이 안 되면 이번 실행 동안만 유지한다', async () => {
    const broken = new MemoryKV();
    broken.set = async () => {
      throw new Error('quota');
    };
    const store = new Store({ device: broken, save: new MemoryKV() }, fixedClock('2026-12-24T10:00:00.000Z'));
    await store.init();
    expect(await store.commitUsage()).toBe(false);
    expect(store.usageSessionOnly).toBe(true);
  });
});

describe('P1 내 대사로 써보기', () => {
  const sets = variants as VariantSet[];
  it('예문 묶음은 모두 유효하다(빈칸이 예문에 한 번만 나온다)', () => {
    for (const s of sets) for (const v of s.items) expect(validVariant(v), v.en).toBe(true);
  });
  it('her → me: 대응 예문이 있는 카드만 연습하고, 없으면 일반 학습으로 마친다', () => {
    const H = sent('Then it hit her.');
    const at = H.en.indexOf('hit');
    const c = card(H, 'it hit her', { short: { start: at, end: at + 3 } });
    const v = variantFor(c, sets)!;
    expect(v.en).toBe('Then it hit me, too.');
    expect(grade('me', v.blank).kind).toBe('correct');
    expect(variantFor(card(sent('The owl blinked twice.'), 'blinked twice'), sets)).toBeUndefined();
  });
  it('연습은 원문 카드와 복습 통계를 바꾸지 않는다', () => {
    const H = sent('Then it hit her.');
    const c = card(H, 'it hit her');
    const before = JSON.stringify(c);
    const v = variantFor(c, sets)!;
    grade('me', v.blank);
    grade('her', v.blank);
    expect(JSON.stringify(c)).toBe(before);
  });
});

describe('번역문에서 표현의 뜻 찾기', () => {
  it('뜻풀이의 줄기가 번역문에 그대로 나올 때만 그 어절을 돌려준다', async () => {
    const { locateMeaning } = await import('../src/ui/screens/quiz');
    const at = (ko: string, m: string) => { const r = locateMeaning(ko, m); return r ? ko.slice(r[0], r[1]) : undefined; };
    expect(at('아저씨는 한 번에 차를 밀어 넣었다.', '한 번에, 단번에')).toBe('한 번에');
    expect(at('그는 한숨을 내쉬고 전화기를 내려놓았다.', '한숨을 내쉬다')).toBe('한숨을 내쉬고');
    expect(at('우리는 시간이 다 떨어졌다.', '~이 다 떨어지다')).toBe(undefined);
    expect(at('그녀는 문득 깨달았다.', '(갑자기) 깨닫다')).toBeUndefined(); // 불규칙 활용은 짐작하지 않는다
    expect(at('전혀 다른 문장이다.', '한숨을 내쉬다')).toBeUndefined();
  });
});
