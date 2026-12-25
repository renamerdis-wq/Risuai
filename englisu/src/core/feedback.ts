/**
 * 풀이 뒤의 한마디와 복습 예고(순수 계산). 기획: docs/LEARNING-UX.md 1장.
 * - 채점 결과(정답·허용 답·미완성·등록된 도움말·부분 정답)는 core/grade.ts 의 것을 그대로 쓴다. 여기서는 말만 고른다.
 * - '스스로'는 힌트·보기·정답 공개·다른 표현 같은 도움을 쓰지 않았을 때만 붙인다.
 * - 과거 기록에 없는 것(시도 횟수 등)은 짐작하지 않는다.
 */
import { addDays } from './dates';
import type { LocalDate, ReviewLog } from './types';

export interface SolveCtx {
  /** 직접 써서 낸 횟수(빈 답·덜 쓴 답은 세지 않는다). 보기 선택은 따로 센다 */
  typed: number;
  /** 이번 풀이에서 쓴 도움 */
  help: string[];
  /** 보기로 먼저 맞힌 뒤 직접 써서 맞혔는지 */
  afterChoice: boolean;
  /** 이번 묶음 끝에 다시 나온 재도전인지 */
  retry: boolean;
}

/** 직접 써서 맞혔을 때의 한마디 */
export function praiseLine(c: SolveCtx): string {
  // 재도전은 횟수를 새로 세지만 '한 번에'를 앞세우지 않는다.
  if (c.retry) {
    // 다시 만난 표현도 어떻게 맞혔는지에 따라 다르게 말한다.
    if (c.help.length || c.afterChoice) return c.typed > 1 ? `다시 만난 표현, 힌트를 보고 ${c.typed}번 만에 떠올렸어요.` : '다시 만난 표현, 힌트를 보고 떠올렸어요.';
    if (c.typed > 1) return `다시 만난 표현, ${c.typed}번 만에 맞혔어요!`;
    return '다시 만난 표현, 이번엔 맞혔어요!';
  }
  if (c.afterChoice) return '보고 나서 직접 써냈어요!';
  if (c.help.length) return c.typed > 1 ? `힌트를 잘 활용했어요! · ${c.typed}번째 시도` : '힌트를 잘 활용했어요!';
  if (c.typed <= 1) return '한 번에 맞혔어요!';
  if (c.typed === 2) return '두 번째에 스스로 맞혔어요!';
  return `${c.typed}번 만에 떠올렸어요! 끝까지 해냈네요.`;
}
export const CHOICE_LINE = '보기에서 찾았어요! 이번엔 직접 써 볼까요?';
export const REVEAL_LINE = '오늘은 이 표현을 익혀 둬요.';
export const ALTERNATE_LINE = '이 표현도 자연스러워요! 이 장면에서 쓴 표현도 볼까요?';

/**
 * 지난번과의 비교 한 줄. 같은 카드의 직전 유효 기록(건너뛴 것 제외, 오늘 이전)이 있고, 나아진 것이 분명할 때만 쓴다.
 * 재도전이나 도움을 받은 풀이에는 쓰지 않는다.
 */
export function compareLine(reviews: ReviewLog[], cardId: string, today: LocalDate, c: SolveCtx): string | undefined {
  if (c.retry || c.help.length || c.afterChoice) return undefined;
  let prev: ReviewLog | undefined;
  for (const r of reviews) if (r.cardId === cardId && r.first !== 'skipped' && r.date < today) prev = r;
  if (!prev) return undefined;
  if (prev.first === 'revealed') return c.typed <= 1 ? '지난번엔 정답을 확인했는데 오늘은 혼자 떠올렸어요.' : undefined;
  if (prev.hint) return '지난번엔 힌트를 봤는데 오늘은 혼자 떠올렸어요.';
  if (prev.first === 'wrong' && c.typed <= 1) return '지난번엔 틀렸는데 오늘은 한 번에 맞혔어요.';
  return undefined;
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/**
 * 철자가 아주 가까운지: 긴 낱말(다섯 글자 이상)에서 한 글자가 빠지거나 더 들어갔거나, 이웃한 두 글자가 뒤바뀌었을 때만 참.
 * 한 글자가 다른 글자로 바뀐 것은 여섯 글자 이상일 때만 본다. 짧은 낱말은 다른 낱말일 수 있어 단정하지 않는다.
 */
export function nearSpelling(input: string, target: string): boolean {
  const a = letters(input);
  const b = letters(target);
  if (a === b || b.length < 5 || !a) return false;
  if (a.length === b.length) {
    const diff: number[] = [];
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
    if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]]) return true;
    return diff.length === 1 && b.length >= 6;
  }
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  if (l.length - s.length !== 1) return false;
  let i = 0;
  while (i < s.length && s[i] === l[i]) i++;
  return s.slice(i) === l.slice(i + 1);
}

const stem = (w: string) => {
  const s = letters(w);
  for (const [suf, rep] of [['ies', 'y'], ['ing', ''], ['ed', ''], ['es', ''], ['s', ''], ['d', '']] as const) if (s.length - suf.length >= 3 && s.endsWith(suf)) return s.slice(0, -suf.length) + rep;
  return s;
};
/** 같은 낱말의 다른 형태일 가능성: 흔한 어미(-s, -es, -ed, -ing, -ies)를 떼면 같아질 때. 가능성일 뿐이므로 말도 그렇게 한다. */
export function maybeInflection(input: string, target: string): boolean {
  const a = letters(input);
  const b = letters(target);
  if (!a || a === b || a.length < 3 || b.length < 3) return false;
  const sa = stem(a);
  const sb = stem(b);
  const e = (x: string) => x.replace(/e$/, '');
  return sa === sb || e(sa) === e(sb) || sa === b || sb === a || e(sa) === e(b) || e(sb) === e(a);
}

export interface WrongInfo {
  /** 등록된 도움말(카드에 저장된 설명)이 있으면 그대로 쓴다 */
  tip?: string;
  matched: number;
  total: number;
  /** grade.ts 가 만든 부분 정답 문장(예: '네 단어 중 두 단어가 맞았어요.') */
  partial?: string;
  input: string;
  target: string;
  /** 이번 풀이에서 틀린 횟수(이번 것 포함) */
  wrongs: number;
  /** 사전에 있는 다른 낱말인지(그렇다면 철자 실수로 단정하지 않는다) */
  isWord?: (w: string) => boolean;
}

/** 틀렸을 때의 한마디. 철자·형태 안내는 근거가 있을 때만 쓰고, 정답 처리로 이어지지 않는다. */
export function wrongLine(w: WrongInfo): string {
  if (w.tip) return w.tip;
  // 표시가 없을 때는 '표시한 곳'을 말하지 않는다.
  if (w.total > 1 && w.matched > 0 && w.partial) return `${w.partial} 다시 살펴볼까요?`;
  const one = w.total === 1 && w.input.trim().split(/\s+/).length === 1;
  if (one && maybeInflection(w.input, w.target)) return '문장에 맞게 단어의 형태를 바꿔 볼까요?';
  if (one && nearSpelling(w.input, w.target) && !w.isWord?.(letters(w.input))) return '거의 다 왔어요. 철자를 한 번 살펴볼까요?';
  if (w.wrongs >= 2) return '헷갈릴 수 있어요. 작은 힌트를 볼까요?';
  return '아쉬워요! 한 번 더 생각해 볼까요?';
}

/** 다음 복습일을 말로: 내일 · 3일 뒤 · … */
export function dueLabel(today: LocalDate, due: LocalDate | undefined): string | undefined {
  if (!due) return undefined;
  if (due <= today) return '오늘';
  for (let n = 1; n <= 60; n++) if (addDays(today, n) === due) return n === 1 ? '내일' : `${n}일 뒤`;
  return due;
}

/** 복습 예고 한 줄. 예: '이번 묶음 마지막에 한 번 더 · 다음 복습은 내일' */
export function reviewLine(o: { again: boolean; today: LocalDate; due?: LocalDate }): string {
  const when = dueLabel(o.today, o.due);
  return [o.again ? '이번 묶음 마지막에 한 번 더' : '', when ? `다음 복습은 ${when}` : ''].filter(Boolean).join(' · ');
}
