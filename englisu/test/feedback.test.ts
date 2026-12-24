import { describe, expect, it } from 'vitest';
import { ALTERNATE_LINE, CHOICE_LINE, compareLine, dueLabel, maybeInflection, nearSpelling, praiseLine, REVEAL_LINE, reviewLine, wrongLine, type SolveCtx } from '../src/core/feedback';
import { gradeCard } from '../src/core/srs';
import type { Card, ReviewLog } from '../src/core/types';

const c = (over: Partial<SolveCtx> = {}): SolveCtx => ({ typed: 1, help: [], afterChoice: false, retry: false, ...over });
const log = (date: string, over: Partial<ReviewLog> = {}): ReviewLog => ({ cardId: 'a', at: date + 'T10:00:00Z', date, mode: 'recall', first: 'correct', hint: false, stage: 1, fresh: false, ...over });

describe('정답 문구', () => {
  it('도움 없이: 한 번에 · 두 번째에 스스로 · 세 번 이상', () => {
    expect(praiseLine(c())).toBe('한 번에 맞혔어요!');
    expect(praiseLine(c({ typed: 2 }))).toBe('두 번째에 스스로 맞혔어요!');
    expect(praiseLine(c({ typed: 3 }))).toBe('3번 만에 떠올렸어요! 끝까지 해냈네요.');
  });
  it("도움을 받았으면 '스스로'를 붙이지 않는다", () => {
    expect(praiseLine(c({ help: ['hint'] }))).toBe('힌트를 잘 활용했어요!');
    expect(praiseLine(c({ help: ['hint'], typed: 2 }))).toBe('힌트를 잘 활용했어요! · 2번째 시도');
    expect(praiseLine(c({ help: ['choice'], typed: 2 }))).not.toContain('스스로');
  });
  it('보기 다음 직접 입력 · 묶음 끝 재도전은 따로 말한다(재도전은 한 번에 맞혀도 한 번에를 앞세우지 않는다)', () => {
    expect(praiseLine(c({ afterChoice: true }))).toBe('보고 나서 직접 써냈어요!');
    expect(praiseLine(c({ retry: true }))).toBe('다시 만난 표현, 이번엔 맞혔어요!');
    // 재도전도 힌트·시도 횟수에 따라 다르게 말한다
    expect(praiseLine(c({ retry: true, help: ['hint'], typed: 3 }))).toBe('다시 만난 표현, 힌트를 보고 3번 만에 떠올렸어요.');
    expect(praiseLine(c({ retry: true, help: ['hint'] }))).toBe('다시 만난 표현, 힌트를 보고 떠올렸어요.');
    expect(praiseLine(c({ retry: true, typed: 2 }))).toBe('다시 만난 표현, 2번 만에 맞혔어요!');
    expect([CHOICE_LINE, REVEAL_LINE, ALTERNATE_LINE]).toEqual(['보기에서 찾았어요! 이번엔 직접 써 볼까요?', '오늘은 이 표현을 익혀 둬요.', '이 표현도 자연스러워요! 이 장면에서 쓴 표현도 볼까요?']);
  });
});

describe('지난번과의 비교', () => {
  it('같은 카드의 직전 유효 기록이 있고 나아졌을 때만 한 줄', () => {
    expect(compareLine([log('2026-06-08', { hint: true })], 'a', '2026-06-10', c())).toBe('지난번엔 힌트를 봤는데 오늘은 혼자 떠올렸어요.');
    expect(compareLine([log('2026-06-08', { first: 'wrong' })], 'a', '2026-06-10', c())).toBe('지난번엔 틀렸는데 오늘은 한 번에 맞혔어요.');
    expect(compareLine([log('2026-06-08')], 'a', '2026-06-10', c())).toBeUndefined();
  });
  it('기록이 없거나, 건너뛴 기록뿐이거나, 오늘 기록이거나, 다른 카드면 쓰지 않는다', () => {
    expect(compareLine([], 'a', '2026-06-10', c())).toBeUndefined();
    expect(compareLine([log('2026-06-08', { first: 'skipped' })], 'a', '2026-06-10', c())).toBeUndefined();
    expect(compareLine([log('2026-06-10', { hint: true })], 'a', '2026-06-10', c())).toBeUndefined();
    expect(compareLine([log('2026-06-08', { hint: true, cardId: 'b' })], 'a', '2026-06-10', c())).toBeUndefined();
  });
  it('이번에 도움을 받았거나 재도전이면 쓰지 않는다', () => {
    const prev = [log('2026-06-08', { hint: true })];
    expect(compareLine(prev, 'a', '2026-06-10', c({ help: ['hint'] }))).toBeUndefined();
    expect(compareLine(prev, 'a', '2026-06-10', c({ retry: true }))).toBeUndefined();
  });
});

describe('오답 문구', () => {
  const base = { matched: 0, total: 1, wrongs: 1 };
  it('등록된 도움말과 부분 정답 판정은 그대로 쓴다', () => {
    expect(wrongLine({ ...base, tip: '등록된 설명', input: 'x', target: 'y' })).toBe('등록된 설명');
    expect(wrongLine({ ...base, total: 3, matched: 2, partial: '세 단어 중 두 단어가 맞았어요.', input: 'a b c', target: 'a b d' })).toBe('세 단어 중 두 단어가 맞았어요. 표시한 곳을 다시 봐요.');
  });
  it('같은 낱말의 다른 형태일 수 있을 때', () => {
    expect(wrongLine({ ...base, input: 'hesitate', target: 'hesitated' })).toBe('문장에 맞게 단어의 형태를 바꿔 볼까요?');
    expect(maybeInflection('carries', 'carry')).toBe(true);
    expect(maybeInflection('making', 'makes')).toBe(true);
    expect(maybeInflection('still', 'silent')).toBe(false);
  });
  it('철자 안내는 긴 낱말에서 근거가 있을 때만', () => {
    expect(wrongLine({ ...base, input: 'recieve', target: 'receive' })).toBe('거의 다 왔어요. 철자를 한 번 살펴볼까요?');
    expect(nearSpelling('shouldr', 'shoulder')).toBe(true);
    expect(nearSpelling('whispper', 'whisper')).toBe(true);
    // 짧은 낱말은 다른 낱말일 수 있다
    expect(nearSpelling('than', 'then')).toBe(false);
    expect(nearSpelling('form', 'from')).toBe(false);
    // 사전에 있는 다른 낱말이면 철자 실수로 단정하지 않는다
    expect(wrongLine({ ...base, input: 'through', target: 'thorough', isWord: () => true })).toBe('아쉬워요! 한 번 더 생각해 볼까요?');
  });
  it('일반 첫 오답과, 거듭 틀렸을 때', () => {
    expect(wrongLine({ ...base, input: 'quiet', target: 'silent' })).toBe('아쉬워요! 한 번 더 생각해 볼까요?');
    expect(wrongLine({ ...base, wrongs: 2, input: 'quiet', target: 'silent' })).toBe('헷갈릴 수 있어요. 작은 힌트를 볼까요?');
  });
});

describe('복습 예고는 실제 채점과 같은 계산을 쓴다', () => {
  const card = (stage: number, lastGradedOn?: string): Card => ({ id: 'a', sentenceId: 's', start: 0, end: 1, answer: 'x', meaningKo: '뜻', source: 'manual', active: true, known: false, createdAt: 'x', srs: { stage, lastGradedOn } }) as unknown as Card;
  const input = (first: ReviewLog['first'], hint = false) => ({ first, hint, mode: 'recall' as const, today: '2026-06-10', at: 'x' });
  const line = (cd: Card, first: ReviewLog['first'], hint = false) => {
    const out = gradeCard(cd, input(first, hint));
    return reviewLine({ again: out.requeue, today: '2026-06-10', due: out.card.srs.due });
  };
  it('새 카드는 맞혀도 내일, 도움을 받았으면 묶음 끝에 한 번 더', () => {
    expect(line(card(-1), 'correct')).toBe('다음 복습은 내일');
    expect(line(card(-1), 'correct', true)).toBe('이번 묶음 마지막에 한 번 더 · 다음 복습은 내일');
  });
  it('복습 카드는 도움 없는 첫 정답이면 3 · 7 · 14 · 30일로 늘어난다', () => {
    expect(line(card(0), 'correct')).toBe('다음 복습은 3일 뒤');
    expect(line(card(1), 'correct')).toBe('다음 복습은 7일 뒤');
    expect(line(card(3), 'correct')).toBe('다음 복습은 30일 뒤');
    expect(line(card(2), 'wrong')).toBe('이번 묶음 마지막에 한 번 더 · 다음 복습은 내일');
  });
  it('날짜 표기', () => {
    expect(dueLabel('2026-06-10', '2026-06-11')).toBe('내일');
    expect(dueLabel('2026-06-10', '2026-06-10')).toBe('오늘');
    expect(dueLabel('2026-06-10', undefined)).toBeUndefined();
  });
});
