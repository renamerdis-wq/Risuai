import { CONFIG } from './config';
import { newId, shuffle, type Clock, type Rng, systemClock } from './dates';
import type { ExpressionCandidate } from './analysis';
import { currentBlank } from './blank';
import type { Card, ChoiceSpec, Sentence } from './types';
import { findAll, hashString, isSingleWord, normalizeAnswer, tokenize, wordCount } from './text';

export interface ManualCardInput {
  sentence: Sentence;
  start: number;
  end: number;
  meaningKo: string;
  hintKo?: string;
}

/** 원문 일부를 골라 뜻을 직접 적어 만드는 빈칸 카드. 모델이 없어도 된다. */
export function makeManualCard(input: ManualCardInput, clock: Clock = systemClock): Card {
  const { sentence, start, end } = input;
  const answer = sentence.en.slice(start, end);
  if (!sentence.en || start < 0 || end > sentence.en.length || start >= end || !answer.trim()) {
    throw new Error('정답 범위가 원문 안에 없어요.');
  }
  if (!input.meaningKo.trim()) throw new Error('뜻을 적어 주세요.');
  return {
    id: newId('c', clock),
    sentenceId: sentence.id,
    start,
    end,
    answer,
    meaningKo: input.meaningKo.trim(),
    hintKo: input.hintKo?.trim() || undefined,
    source: sentence.sample ? 'sample' : 'manual',
    active: true,
    known: false,
    createdAt: clock().toISOString(),
    srs: { stage: -1 },
  };
}

/** 검증된 AI 후보를 카드로 만든다. 위치가 정해지지 않은 후보는 만들지 않는다. */
/** (L41 개정) 학습용 번역이 어느 원문 · 표현 · 뜻에 맞춘 것인지의 지문 */
export const studyKey = (en: string, answer: string, meaningKo: string): string => hashString(['study', en, answer, meaningKo].join('\u0001'));
/** 지금의 원문 · 표현 · 뜻에 맞는 학습용 번역만 돌려준다(바뀌었으면 쓰지 않는다) */
export function studyKoFor(card: Pick<Card, 'studyKo' | 'answer' | 'meaningKo'>, sentence: Pick<Sentence, 'en'>): { ko: string; start?: number; end?: number } | undefined {
  const s = card.studyKo;
  if (!s || !s.ko || s.for !== studyKey(sentence.en, card.answer, card.meaningKo)) return undefined;
  const ok = s.start !== undefined && s.end !== undefined && s.start >= 0 && s.start < s.end && s.end <= s.ko.length;
  return ok ? { ko: s.ko, start: s.start, end: s.end } : { ko: s.ko };
}

export function makeCardFromCandidate(sentence: Sentence, cand: ExpressionCandidate, start: number | undefined, clock: Clock = systemClock): Card | null {
  const at = start ?? cand.start;
  if (at === undefined || sentence.en.slice(at, at + cand.quote.length) !== cand.quote) return null;
  let choice: ChoiceSpec | undefined;
  if (cand.choice) {
    const rel = cand.quote.indexOf(cand.choice.target);
    if (rel !== -1) {
      const s = at + rel;
      choice = { start: s, end: s + cand.choice.target.length, correct: cand.choice.target, options: [cand.choice.target, ...cand.choice.distractors] };
    }
  }
  return {
    id: newId('c', clock),
    sentenceId: sentence.id,
    start: at,
    end: at + cand.quote.length,
    answer: cand.quote,
    meaningKo: cand.meaningKo,
    hintKo: cand.hintKo,
    usageKo: cand.usageKo,
    register: cand.register,
    choice,
    alternates: cand.alternates,
    short: cand.short ? { start: at + cand.short.rel, end: at + cand.short.rel + cand.short.text.length } : undefined,
    feedback: cand.feedback,
    example: cand.example,
    noteKo: cand.noteKo,
    studyKo: cand.studyKo ? { ...cand.studyKo, for: studyKey(sentence.en, cand.quote, cand.meaningKo) } : undefined,
    source: 'ai',
    analysisVersion: CONFIG.promptVersion,
    estLevel: cand.estLevel,
    active: true,
    known: false,
    createdAt: clock().toISOString(),
    srs: { stage: -1 },
  };
}

export type CardKind = 'vocab' | 'expression';
export const cardKind = (c: Card): CardKind => (isSingleWord(c.answer) ? 'vocab' : 'expression');

/** 보기형 문항이 지금도 유효한지(중복 보기·범위 검사) */
export function choiceValid(card: Card, sentence: Sentence): boolean {
  const ch = card.choice;
  if (!ch) return false;
  if (sentence.en.slice(ch.start, ch.end) !== ch.correct) return false;
  if (ch.start < card.start || ch.end > card.end) return false;
  const norm = ch.options.map(normalizeAnswer);
  return norm.length >= 3 && new Set(norm).size === norm.length && norm.includes(normalizeAnswer(ch.correct));
}

export interface Question {
  /** v0.4: 새 카드와 복습 모두 직접 입력이 기본이다. 보기는 요청했을 때만 펼친다. */
  mode: 'recall';
  before: string;
  after: string;
  target: string;
  /** 이번에 가린 구간(원문 속 위치)과 빈칸 단계 */
  range: { start: number; end: number };
  level: number;
  levels: number;
  /** '보기로 풀기'에 쓸 보기. 지금 빈칸과 정답이 일치하는 유효한 보기가 있을 때만 */
  options?: string[];
  /** 긴 문장에서 먼저 보여줄 짧은 절(원래 문구 그대로) */
  clause?: { before: string; after: string };
}

/**
 * 문제를 만든다. 빈칸은 원문에서 해당 범위만 가려 만든다.
 * 빈칸의 정답은 반드시 원문에 있는 연속 구간이고, 보기·힌트·대체 답은 지금 구간과 일치할 때만 쓴다.
 */
export function buildQuestion(card: Card, sentence: Sentence, _fresh = false, rng: Rng = Math.random): Question {
  const { range, level, levels } = currentBlank(card, sentence);
  const { start, end } = range;
  const target = sentence.en.slice(start, end);
  const q: Question = { mode: 'recall', before: sentence.en.slice(0, start), after: sentence.en.slice(end), target, range, level, levels };
  if (choiceValid(card, sentence) && card.choice!.start === start && card.choice!.end === end) q.options = shuffle(card.choice!.options, rng);
  if (wordCount(sentence.en) > CONFIG.longSentenceWords) {
    // 절은 빈칸이 아니라 학습 표현 전체를 기준으로 고른다. 빈칸만 보면 표현 한가운데(as | though)에서 잘릴 수 있다.
    const c = focusClause(sentence.en, Math.min(start, card.start), Math.max(end, card.end));
    if (c) q.clause = { before: sentence.en.slice(c[0], start), after: sentence.en.slice(end, c[1]) };
  }
  return q;
}

/** 지금 빈칸에 쓸 수 있는 대체 답: 표현 전체를 가렸을 때만 표현 전체의 대체 표현을 쓴다. */
export function alternatesFor(card: Card, range: { start: number; end: number }): string[] {
  return range.start === card.start && range.end === card.end ? card.alternates || [] : [];
}

/** 정답 범위를 포함하는 절의 경계. 문구는 바꾸지 않고 자르기만 한다. */
export function focusClause(en: string, start: number, end: number): [number, number] | null {
  const breaks: number[] = [0];
  const re = /[,;:\u2014]\s+|\s+(?=(?:and|but|because|while|when|although|though|which|who|that|so)\s)/g;
  for (const m of en.matchAll(re)) {
    const at = m.index! + (/^[,;:\u2014]/.test(m[0]) ? m[0].length : 1);
    // 지켜야 할 범위 안쪽에서는 끊지 않는다.
    if (at > start && at < end) continue;
    breaks.push(at);
  }
  breaks.push(en.length);
  let lo = 0;
  let hi = en.length;
  for (const b of breaks) {
    if (b <= start && b > lo) lo = b;
    if (b >= end && b < hi) hi = b;
  }
  // 너무 짧으면 앞뒤 절을 하나씩 더 붙인다.
  const sorted = [...new Set(breaks)].sort((a, b) => a - b);
  while (wordCount(en.slice(lo, hi)) < 6 && (lo > 0 || hi < en.length)) {
    const li = sorted.indexOf(lo);
    const hi2 = sorted[sorted.indexOf(hi) + 1];
    if (hi2 !== undefined) hi = hi2;
    else if (li > 0) lo = sorted[li - 1];
    else break;
  }
  if (lo === 0 && hi === en.length) return null;
  return [lo, hi];
}

/* ---------- 힌트 ---------- */

/** 힌트를 누를 때마다 '두 단어 → l… o… → 정답 보기' 순서로 공개한다. */
export function hintStep(target: string, step: number): { text: string; reveal: boolean } {
  const words = target.trim().split(/\s+/);
  const NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  if (step <= 1) return { text: `${NUM[words.length] || words.length} 단어`, reveal: false };
  if (step === 2) return { text: words.map((w) => w[0] + '…').join(' '), reveal: false };
  return { text: target, reveal: true };
}

/* ---------- 채점 ---------- */

export type GradeVerdict =
  | { kind: 'incomplete' }
  | { kind: 'correct' }
  | { kind: 'alternate'; messageKo: string }
  | { kind: 'form'; messageKo: string }
  | { kind: 'wrong'; messageKo: string };

const IRREGULAR: Record<string, string[]> = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'], have: ['has', 'had', 'having'], do: ['does', 'did', 'done', 'doing'],
  go: ['goes', 'went', 'gone', 'going'], get: ['gets', 'got', 'gotten', 'getting'], give: ['gives', 'gave', 'given', 'giving'],
  take: ['takes', 'took', 'taken', 'taking'], make: ['makes', 'made', 'making'], come: ['comes', 'came', 'coming'],
  see: ['sees', 'saw', 'seen', 'seeing'], say: ['says', 'said', 'saying'], let: ['lets', 'letting'], put: ['puts', 'putting'],
  run: ['runs', 'ran', 'running'], hold: ['holds', 'held', 'holding'], keep: ['keeps', 'kept', 'keeping'], leave: ['leaves', 'left', 'leaving'],
  feel: ['feels', 'felt', 'feeling'], find: ['finds', 'found', 'finding'], tell: ['tells', 'told', 'telling'], know: ['knows', 'knew', 'known', 'knowing'],
  think: ['thinks', 'thought', 'thinking'], bring: ['brings', 'brought', 'bringing'], break: ['breaks', 'broke', 'broken', 'breaking'],
  fall: ['falls', 'fell', 'fallen', 'falling'], look: ['looks', 'looked', 'looking'], turn: ['turns', 'turned', 'turning'],
  set: ['sets', 'setting'], sit: ['sits', 'sat', 'sitting'], stand: ['stands', 'stood', 'standing'], speak: ['speaks', 'spoke', 'spoken', 'speaking'],
  catch: ['catches', 'caught', 'catching'], draw: ['draws', 'drew', 'drawn', 'drawing'], throw: ['throws', 'threw', 'thrown', 'throwing'],
  pick: ['picks', 'picked', 'picking'], pull: ['pulls', 'pulled', 'pulling'], lose: ['loses', 'lost', 'losing'], meet: ['meets', 'met', 'meeting'],
};
const LEMMA = new Map<string, string>();
for (const [base, forms] of Object.entries(IRREGULAR)) {
  LEMMA.set(base, base);
  for (const f of forms) LEMMA.set(f, base);
}

/** 활용형을 대략 하나의 기본형으로 모은다. 같은 낱말의 형태 차이를 알아보는 데만 쓴다. */
export function lemma(w: string): string {
  const x = w.toLowerCase();
  const irr = LEMMA.get(x);
  if (irr) return irr;
  if (x.length > 4 && x.endsWith('ies')) return x.slice(0, -3) + 'y';
  if (x.length > 4 && x.endsWith('ing')) return x.slice(0, -3).replace(/(.)\1$/, '$1');
  if (x.length > 3 && x.endsWith('ed')) return x.slice(0, -2).replace(/(.)\1$/, '$1');
  if (x.length > 3 && x.endsWith('es') && /(s|x|z|ch|sh)es$/.test(x)) return x.slice(0, -2);
  if (x.length > 2 && x.endsWith('s') && !x.endsWith('ss')) return x.slice(0, -1);
  return x;
}

const sameLemma = (a: string, b: string) => {
  const la = lemma(a);
  const lb = lemma(b);
  return la === lb || la + 'e' === lb || la === lb + 'e';
};

/**
 * 입력 답안을 채점한다. 원문 일치 여부만 본다.
 * - 입력 중(정답의 앞부분)이면 채점하지 않는다.
 * - 같은 낱말의 형태만 다르면 형태를 맞춰 보라고 안내한다.
 * - 확인된 다른 표현이면 '이렇게도 말할 수 있어요'라고 안내한다.
 * - 그 밖에는 "원문과 달라요"라고만 한다. 뜻이나 문법 오류를 추측하지 않는다.
 */
export function gradeTyped(input: string, target: string, alternates: string[] = [], force = false): GradeVerdict {
  const a = normalizeAnswer(input);
  const t = normalizeAnswer(target);
  if (!a) return { kind: 'incomplete' };
  if (a === t) return { kind: 'correct' };
  if (!force && t.startsWith(a)) return { kind: 'incomplete' };
  const n = t.split(' ').length;
  const NUM = ['', '한', '두', '세', '네', '다섯', '여섯'];
  const count = `${NUM[n] || n} 단어`;
  if (alternates.some((x) => normalizeAnswer(x) === a)) {
    return { kind: 'alternate', messageKo: `이렇게도 말할 수 있어요. 이 장면에 나온 ${count}를 떠올려 볼까요?` };
  }
  const aw = a.split(' ');
  const tw = t.split(' ');
  if (aw.length === tw.length) {
    const diff = aw.map((w, i) => (w === tw[i] ? -1 : i)).filter((i) => i !== -1);
    if (diff.length === 1 && sameLemma(aw[diff[0]], tw[diff[0]])) {
      return { kind: 'form', messageKo: `거의 맞았어요. ${aw[diff[0]]}의 형태를 이 장면의 시제와 주어에 맞춰 볼까요?` };
    }
  }
  return { kind: 'wrong', messageKo: '원문과 달라요.' };
}

export function gradeChoice(picked: string, target: string): boolean {
  return normalizeAnswer(picked) === normalizeAnswer(target);
}

/** 같은 문장·같은 범위의 카드가 이미 있는지 */
export function findDuplicateCard(cards: Card[], sentenceId: string, start: number, end: number): Card | undefined {
  return cards.find((c) => c.sentenceId === sentenceId && c.start === start && c.end === end);
}

/** 원문에서 고른 단어 범위를 낱말 경계에 맞춘다. */
export function snapToWords(en: string, a: number, b: number): [number, number] {
  const words = tokenize(en).filter((t) => t.word);
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const first = words.find((w) => w.end > lo);
  const last = [...words].reverse().find((w) => w.start < hi);
  if (!first || !last || first.start > last.start) return [lo, hi];
  return [first.start, last.end];
}

export function occurrences(en: string, quote: string): number[] {
  return findAll(en, quote);
}
