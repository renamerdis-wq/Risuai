/**
 * 직접 입력 채점(v0.4). 명시적으로 제출했을 때만 부른다.
 * 정규화한 뒤 단어 단위로 순서를 맞춰 비교하고, 고칠 구간만 알려준다.
 * 등록된 설명이 없으면 뜻이나 문법 판단을 지어내지 않는다.
 */
import { lemma } from './cards';
import { normalizeAnswer } from './text';

export interface Feedback {
  /** 이 설명이 해당하는 빈칸의 정답 */
  target: string;
  answer: string;
  tipKo: string;
}

export interface Slot {
  /** 입력에서의 위치(공백 기준 토큰 번호). 빠진 단어면 -1 */
  input: number;
  /** 정답에서의 위치. 불필요하게 넣은 단어면 -1 */
  target: number;
  ok: boolean;
}

export type Verdict =
  | { kind: 'empty' }
  | { kind: 'correct' }
  /** 정답의 앞부분만 입력함: 기록하지 않고 안내만 한다 */
  | { kind: 'incomplete'; messageKo: string }
  /** 등록된 자연스러운 다른 표현: 인정하고 원문을 알려준다 */
  | { kind: 'alternate'; messageKo: string }
  | { kind: 'wrong'; messageKo: string; matched: number; total: number; select?: [number, number]; tip?: boolean };

const NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
export const countKo = (n: number) => `${NUM[n] || n} 단어`;
const tokens = (s: string) => normalizeAnswer(s).split(' ').filter(Boolean);

/** 최소 편집으로 입력과 정답의 단어를 맞춘다(같은 위치의 일치를 우선). */
export function alignWords(input: string[], target: string[]): Slot[] {
  const n = input.length;
  const m = target.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j - 1] + (input[i - 1] === target[j - 1] ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);
  const out: Slot[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (input[i - 1] === target[j - 1] ? 0 : 1)) {
      out.push({ input: i - 1, target: j - 1, ok: input[i - 1] === target[j - 1] });
      i--;
      j--;
    } else if (j > 0 && d[i][j] === d[i][j - 1] + 1) {
      out.push({ input: -1, target: j - 1, ok: false });
      j--;
    } else {
      out.push({ input: i - 1, target: -1, ok: false });
      i--;
    }
  }
  return out.reverse();
}

/** 입력 문자열에서 n번째 토큰의 글자 범위(커서 선택용) */
export function tokenSpan(raw: string, index: number): [number, number] | undefined {
  let k = -1;
  for (const m of raw.matchAll(/\S+/g)) if (++k === index) return [m.index!, m.index! + m[0].length];
  return undefined;
}

export interface GradeOptions {
  /** 지금 빈칸에 대해 등록된 자연스러운 다른 답 */
  alternates?: string[];
  /** 예상 오답과 설명. 빈칸의 정답과 입력이 정확히 일치할 때만 쓴다 */
  feedback?: Feedback[];
}

export function grade(raw: string, target: string, opt: GradeOptions = {}): Verdict {
  const inTok = tokens(raw);
  const tgTok = tokens(target);
  if (!inTok.length) return { kind: 'empty' };
  const a = inTok.join(' ');
  const t = tgTok.join(' ');
  if (a === t) return { kind: 'correct' };
  if ((opt.alternates || []).some((x) => normalizeAnswer(x) === a)) return { kind: 'alternate', messageKo: `이렇게도 말할 수 있어요. 원문은 ${target}였어요.` };
  const tip = (opt.feedback || []).find((f) => normalizeAnswer(f.target) === t && normalizeAnswer(f.answer) === a);
  const slots = alignWords(inTok, tgTok);
  const matched = slots.filter((s) => s.ok).length;
  const bad = slots.filter((s) => !s.ok);
  // 고칠 곳: 입력에 있는 첫 번째 어긋난 토큰(없으면 빠진 단어가 들어갈 자리 = 끝)
  const firstBadInput = bad.find((s) => s.input >= 0);
  const select = firstBadInput ? tokenSpan(raw, firstBadInput.input) : ([raw.length, raw.length] as [number, number]);
  if (tip) return { kind: 'wrong', messageKo: tip.tipKo, matched, total: tgTok.length, select, tip: true };
  // 앞부분만 맞게 입력함
  if (inTok.length < tgTok.length && inTok.every((w, i) => w === tgTok[i])) {
    const rest = tgTok.length - inTok.length;
    return { kind: 'incomplete', messageKo: `${inTok[inTok.length - 1]} 뒤에 ${countKo(rest)}가 더 필요해요.` };
  }
  let messageKo: string;
  if (tgTok.length > 1 && matched > 0) messageKo = `${countKo(tgTok.length)} 중 ${countKo(matched)}가 맞았어요.${bad.some((s) => s.input < 0) && !firstBadInput ? ' 빠진 단어가 있어요.' : ''}`;
  else if (inTok.length === tgTok.length && bad.length === 1 && firstBadInput && sameWord(inTok[firstBadInput.input], tgTok[firstBadInput.target])) messageKo = `거의 맞았어요. ${inTok[firstBadInput.input]}의 형태를 이 장면에 맞춰 볼까요?`;
  else messageKo = '원문과 달라요.';
  return { kind: 'wrong', messageKo, matched, total: tgTok.length, select };
}

function sameWord(a: string, b: string): boolean {
  const la = lemma(a);
  const lb = lemma(b);
  return la === lb || la + 'e' === lb || la === lb + 'e';
}

/** 도움 단계: 단어 수 → 각 단어의 첫 글자와 길이 → 정답 보기. 이미 보여준 정보는 건너뛴다. */
/**
 * (L38) 단계별 힌트: 첫 글자 → 앞 절반(홀수는 올림) 순으로 보여 줄 글자 모양들. 여러 단어면 단어마다 같은 규칙이다.
 * 마지막 글자는 늘 가리고, 새로 보여 줄 글자가 없는 단계는 건너뛴다:
 * wake → ['w___', 'wa__'] · sit → ['s__', 'si_'] · up → ['u_'] · 한 글자 → [](처음부터 정답 보기)
 */
export function hintStages(target: string): string[] {
  const words = target.trim().split(/\s+/).filter(Boolean);
  const mask = (shown: (w: string) => number) => words.map((w) => { const n = Math.max(0, Math.min(w.length - 1, shown(w))); return w.slice(0, n) + '_'.repeat(w.length - n); }).join('  ');
  const blank = mask(() => 0);
  const out: string[] = [];
  for (const m of [mask(() => 1), mask((w) => Math.ceil(w.length / 2))]) if (m !== blank && m !== out[out.length - 1]) out.push(m);
  return out;
}

export function hintText(target: string, step: number): string {
  const words = target.trim().split(/\s+/);
  if (step <= 1) return countKo(words.length);
  return words.map((w) => w[0] + '_'.repeat(Math.max(0, w.length - 1))).join('  ');
}
