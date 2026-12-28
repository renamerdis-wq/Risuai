import { describe, expect, it } from 'vitest';
import raw from '../src/data/examples.json';
import rules from '../src/data/exampleAlts.json';
import { buildQuestion, makeManualCard, alternatesFor } from '../src/core/cards';
import { exampleAltFor, exampleStart, type Example, type ExampleAlt } from '../src/core/examples';
import { grade } from '../src/core/grade';
import { gradeCard } from '../src/core/srs';
import type { Card, Sentence } from '../src/core/types';

/** L30 · 같은 문장에 다른 답을 썼을 때(내장 예문 15건) */
const all = raw as Example[];
const R = rules as ExampleAlt[];
const cardOf = (id: string): { card: Card; sentence: Sentence } => {
  const e = all.find((x) => x.id === id)!;
  const sentence = { id: 's-' + id, en: e.en, ko: e.ko, link: 'confirmed', savedAt: '2026-06-01T00:00:00.000Z', src: 'example' } as Sentence;
  const at = exampleStart(e);
  const card = makeManualCard({ sentence, start: at, end: at + e.answer.length, meaningKo: e.meaningKo });
  card.exampleId = e.id;
  return { card, sentence };
};
/** 앱의 퀴즈와 같은 채점(직접 적은 대안이 먼저, 그다음 예문 규칙) */
const judge = (card: Card, sentence: Sentence, range: { start: number; end: number }, input: string) => {
  const target = sentence.en.slice(range.start, range.end);
  const ex = exampleAltFor(card, sentence, range, target);
  const mine = alternatesFor(card, range);
  return grade(input, target, { alternates: ex?.kind === 'alternate' ? [...mine, ex.input] : mine, feedback: ex?.kind === 'contrast' ? [{ target, answer: ex.input, tipKo: '이번엔 이 뜻까지 살려 볼까요?' }] : undefined });
};

describe('L30 문장별 다른 답', () => {
  it('규칙 15건(인정 12 · 뜻 차이 3)이 모두 지금의 예문 자료와 원문 · 정답 · 위치가 같다', () => {
    expect(R).toHaveLength(15);
    expect(R.filter((r) => r.kind === 'alternate')).toHaveLength(12);
    expect(R.filter((r) => r.kind === 'contrast')).toHaveLength(3);
    for (const r of R) {
      const e = all.find((x) => x.id === r.id)!;
      expect([e.en, e.answer, e.start], r.id).toEqual([r.en, r.answer, r.start]);
      expect(r.en.slice(r.start, r.start + r.firstTarget.length), r.id).toBe(r.firstTarget);
    }
  });
  it('앱이 실제로 만드는 첫 빈칸에서: 원문은 정답, 인정 대안은 alternate, 뜻이 다른 답은 설명 뒤 오답, 미등록 답은 "원문과 달라요."', () => {
    for (const r of R) {
      const { card, sentence } = cardOf(r.id);
      const q = buildQuestion(card, sentence);
      expect(q.target, r.id + ' 첫 빈칸').toBe(r.firstTarget);
      expect(judge(card, sentence, q.range, r.firstTarget).kind, r.id).toBe('correct');
      const v = judge(card, sentence, q.range, r.firstInput);
      if (r.kind === 'alternate') expect(v.kind, r.id).toBe('alternate');
      else {
        expect(v.kind, r.id).toBe('wrong');
        expect((v as any).tip && (v as any).messageKo.startsWith('이번엔 이 뜻까지 살려 볼까요?'), r.id).toBe(true);
      }
      const other = judge(card, sentence, q.range, 'zzzz');
      expect(other.kind === 'wrong' && (other as any).messageKo === '원문과 달라요.' && !(other as any).tip, r.id).toBe(true);
    }
  });
  it('C1-037 · C1-039: 첫 낱말 빈칸과 전치사까지의 전체 빈칸을 따로 본다. 보이는 전치사를 겹쳐 쓰거나 빠뜨리면 인정하지 않는다', () => {
    for (const [id, part, full] of [['l29-c1-037', 'irrespective', 'irrespective of'], ['l29-c1-039', 'depends', 'depends on']] as const) {
      const { card, sentence } = cardOf(id);
      const first = buildQuestion(card, sentence).range;
      const whole = { start: card.start, end: card.end };
      expect(first.end).toBeLessThan(whole.end);
      expect(judge(card, sentence, first, part).kind).toBe('alternate');
      expect(judge(card, sentence, first, full).kind).toBe('wrong'); // 첫 낱말 빈칸에 전치사까지 쓰면
      expect(judge(card, sentence, whole, full).kind).toBe('alternate');
      expect(judge(card, sentence, whole, part).kind).not.toBe('alternate'); // 전체 빈칸에 전치사를 빠뜨리면
    }
  });
  it('내장 예문에서 담은 그대로의 카드에만 쓴다: 고친 카드, 예전 문장, 예문 표시가 없는 카드에는 적용하지 않는다', () => {
    const { card, sentence } = cardOf('l29-c1-050');
    const q = buildQuestion(card, sentence);
    expect(judge(card, sentence, q.range, 'brink').kind).toBe('alternate');
    // 예문 표시가 없는 카드(채팅 · 붙여넣기에서 같은 문장을 담았을 때)
    expect(judge({ ...card, exampleId: undefined }, sentence, q.range, 'brink').kind).toBe('wrong');
    // 수정 전의 문장(예전 버전에서 담은 카드)
    const old = { ...sentence, en: sentence.en.replace('repair', 'rebuild') };
    expect(judge(card, old, q.range, 'brink').kind).toBe('wrong');
    // 사용자가 정답 범위를 고친 카드
    expect(judge({ ...card, end: card.end + 3, answer: sentence.en.slice(card.start, card.end + 3) }, sentence, q.range, 'brink').kind).toBe('wrong');
  });
  it('내가 직접 적어 둔 대안은 그대로 인정하고, 뜻 차이 설명보다 먼저다', () => {
    const { card, sentence } = cardOf('l29-c2-037'); // evasive ↔ vague(뜻 차이)
    const q = buildQuestion(card, sentence);
    expect(judge(card, sentence, q.range, 'vague').kind).toBe('wrong');
    card.alternates = ['vague', 'slippery'];
    const whole = { start: card.start, end: card.end };
    expect(judge(card, sentence, whole, 'vague').kind).toBe('alternate');
    expect(judge(card, sentence, whole, 'slippery').kind).toBe('alternate');
  });
  it('복습 카드에서 도움 없이 첫 시도에 쓴 인정 답: 단계와 그 간격을 유지하고(승급 없음) 당일 다시 내지 않는다. 원문 정답은 기존대로 승급한다', () => {
    const { card } = cardOf('l29-c1-050');
    const at = { mode: 'recall', today: '2026-06-10', at: '2026-06-10T01:00:00.000Z' } as const;
    const run = (stage: number, g: any) => gradeCard({ ...card, srs: { stage, due: '2026-06-10', learnedOn: '2026-05-01', lastGradedOn: '2026-05-20' } }, { ...at, ...g });
    const alt = run(4, { first: 'alternate', hint: true, help: ['alternate'] });
    expect([alt.card.srs.stage, alt.card.srs.due, alt.requeue, alt.log?.first]).toEqual([4, '2026-07-10', false, 'alternate']);
    // 중간 단계에서도 승급하지 않는다
    const mid = run(2, { first: 'alternate', hint: true, help: ['alternate'] });
    const midClean = run(2, { first: 'correct', hint: false, help: [] });
    expect(mid.card.srs.stage).toBe(2);
    expect(midClean.card.srs.stage).toBe(3);
    expect(mid.card.srs.due! < midClean.card.srs.due!).toBe(true);
    // 힌트를 본 뒤의 인정 답, 오답 뒤의 인정 답은 기존 처리(0단계 · 내일 · 묶음 끝에 다시)
    const hinted = run(4, { first: 'alternate', hint: true, help: ['hint', 'alternate'] });
    expect([hinted.card.srs.stage, hinted.card.srs.due, hinted.requeue]).toEqual([0, '2026-06-11', true]);
    const afterWrong = run(4, { first: 'wrong', hint: true, help: ['alternate'] });
    expect([afterWrong.card.srs.stage, afterWrong.requeue, afterWrong.log?.first]).toEqual([0, true, 'wrong']);
  });
  it('새 카드의 인정 답: 첫 복습 일정으로 등록하고 다시 풀기를 강제하지 않는다. 오답 · 힌트가 있었으면 기존대로 다시 낸다', () => {
    const { card } = cardOf('l29-c1-050');
    const at = { mode: 'recall', today: '2026-06-10', at: '2026-06-10T01:00:00.000Z' } as const;
    const alt = gradeCard({ ...card, srs: { stage: -1 } }, { ...at, first: 'alternate', hint: true, help: ['alternate'] } as any);
    const clean = gradeCard({ ...card, srs: { stage: -1 } }, { ...at, first: 'correct', hint: false, help: [] } as any);
    expect([alt.card.srs.stage, alt.card.srs.due, alt.requeue]).toEqual([clean.card.srs.stage, clean.card.srs.due, false]);
    const wrong = gradeCard({ ...card, srs: { stage: -1 } }, { ...at, first: 'wrong', hint: true, help: ['alternate'] } as any);
    expect(wrong.requeue).toBe(true);
  });
});
